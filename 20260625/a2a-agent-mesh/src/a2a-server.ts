/**
 * A2A server framework.
 *
 * Wraps a single `AgentExecutor` into a compliant A2A HTTP endpoint:
 *   - GET  /.well-known/agent-card.json  -> the Agent Card
 *   - POST /                             -> JSON-RPC 2.0 dispatch
 *
 * Supported methods: message/send, message/stream (SSE), tasks/get,
 * tasks/cancel. Task state is kept in an in-memory store, which is all a
 * reference implementation needs.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";

import { newId, nowIso } from "./ids.ts";
import {
  ErrorCodes,
  isTerminal,
} from "./types.ts";
import type {
  AgentCard,
  Artifact,
  JsonRpcId,
  JsonRpcRequest,
  JsonRpcResponse,
  Message,
  MessageSendParams,
  Task,
  TaskQueryParams,
  TaskState,
  TaskStatusUpdateEvent,
  TaskArtifactUpdateEvent,
} from "./types.ts";

/** Context handed to an executor for a single incoming message. */
export interface ExecutionContext {
  message: Message;
  taskId: string;
  contextId: string;
}

/** Events an executor yields as it makes progress. */
export type YieldEvent =
  | { kind: "status"; state: TaskState; text?: string }
  | { kind: "artifact"; artifact: Artifact };

/** The user-supplied agent logic. */
export type AgentExecutor = (
  ctx: ExecutionContext,
) => AsyncGenerator<YieldEvent, void, unknown>;

const WELL_KNOWN_PATH = "/.well-known/agent-card.json";

function textMessage(text: string, contextId: string, taskId: string): Message {
  return {
    kind: "message",
    role: "agent",
    parts: [{ kind: "text", text }],
    messageId: newId("msg"),
    contextId,
    taskId,
  };
}

export class A2AServer {
  private readonly tasks = new Map<string, Task>();
  private server?: http.Server;
  private readonly card: AgentCard;
  private readonly executor: AgentExecutor;

  constructor(card: AgentCard, executor: AgentExecutor) {
    this.card = card;
    this.executor = executor;
  }

  /** Start listening. Returns the actually-bound port (handy for port 0). */
  listen(port: number): Promise<number> {
    this.server = http.createServer((req, res) => {
      this.handle(req, res).catch((err) => {
        if (!res.headersSent) {
          res.writeHead(500, { "content-type": "application/json" });
        }
        res.end(JSON.stringify({ error: String(err) }));
      });
    });
    return new Promise((resolve) => {
      this.server!.listen(port, () => {
        const bound = (this.server!.address() as AddressInfo).port;
        // Patch a placeholder ":0" port in the advertised card so the Agent
        // Card we serve points at the port we actually bound to.
        this.card.url = this.card.url.replace(/:0(\/|$)/, `:${bound}$1`);
        resolve(bound);
      });
    });
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => resolve());
    });
  }

  private async handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    const url = req.url ?? "/";

    if (req.method === "GET" && url === WELL_KNOWN_PATH) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(this.card, null, 2));
      return;
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      let rpc: JsonRpcRequest;
      try {
        rpc = JSON.parse(body) as JsonRpcRequest;
      } catch {
        return sendRpcError(res, null, ErrorCodes.ParseError, "Invalid JSON");
      }
      return this.dispatch(rpc, res);
    }

    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  }

  private async dispatch(
    rpc: JsonRpcRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      return sendRpcError(res, rpc.id ?? null, ErrorCodes.InvalidRequest, "Malformed request");
    }

    switch (rpc.method) {
      case "message/send":
        return this.onMessageSend(rpc, res);
      case "message/stream":
        return this.onMessageStream(rpc, res);
      case "tasks/get":
        return this.onTasksGet(rpc, res);
      case "tasks/cancel":
        return this.onTasksCancel(rpc, res);
      default:
        return sendRpcError(
          res,
          rpc.id,
          ErrorCodes.MethodNotFound,
          `Unknown method: ${rpc.method}`,
        );
    }
  }

  /** Build a fresh task (or resume an existing context) for an incoming message. */
  private prepareTask(message: Message): Task {
    const contextId = message.contextId ?? newId("ctx");
    const taskId = message.taskId ?? newId("task");
    const userTurn: Message = { ...message, contextId, taskId };
    const task: Task = {
      kind: "task",
      id: taskId,
      contextId,
      status: { state: "submitted", timestamp: nowIso() },
      history: [userTurn],
      artifacts: [],
    };
    this.tasks.set(taskId, task);
    return task;
  }

  /** Apply one executor event to a stored task. */
  private applyEvent(task: Task, ev: YieldEvent): void {
    if (ev.kind === "status") {
      task.status = {
        state: ev.state,
        timestamp: nowIso(),
        message: ev.text
          ? textMessage(ev.text, task.contextId, task.id)
          : undefined,
      };
      if (task.status.message) task.history!.push(task.status.message);
    } else {
      task.artifacts!.push(ev.artifact);
    }
  }

  private async onMessageSend(
    rpc: JsonRpcRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams | undefined;
    if (!params?.message) {
      return sendRpcError(res, rpc.id, ErrorCodes.InvalidParams, "message required");
    }
    const task = this.prepareTask(params.message);
    task.status = { state: "working", timestamp: nowIso() };

    try {
      const ctx: ExecutionContext = {
        message: task.history![0],
        taskId: task.id,
        contextId: task.contextId,
      };
      let sawTerminal = false;
      for await (const ev of this.executor(ctx)) {
        this.applyEvent(task, ev);
        if (ev.kind === "status" && isTerminal(ev.state)) sawTerminal = true;
      }
      if (!sawTerminal) {
        this.applyEvent(task, { kind: "status", state: "completed" });
      }
    } catch (err) {
      this.applyEvent(task, {
        kind: "status",
        state: "failed",
        text: `executor error: ${String(err)}`,
      });
    }

    sendRpcResult(res, rpc.id, this.tasks.get(task.id)!);
  }

  private async onMessageStream(
    rpc: JsonRpcRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams | undefined;
    if (!params?.message) {
      return sendRpcError(res, rpc.id, ErrorCodes.InvalidParams, "message required");
    }
    if (!this.card.capabilities.streaming) {
      return sendRpcError(res, rpc.id, ErrorCodes.InvalidRequest, "streaming not supported");
    }

    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });

    const task = this.prepareTask(params.message);
    // First SSE frame is the initial Task snapshot.
    writeSse(res, rpc.id, task);

    const emitStatus = (final: boolean): void => {
      const event: TaskStatusUpdateEvent = {
        kind: "status-update",
        taskId: task.id,
        contextId: task.contextId,
        status: task.status,
        final,
      };
      writeSse(res, rpc.id, event);
    };

    task.status = { state: "working", timestamp: nowIso() };
    emitStatus(false);

    try {
      const ctx: ExecutionContext = {
        message: task.history![0],
        taskId: task.id,
        contextId: task.contextId,
      };
      let sawTerminal = false;
      for await (const ev of this.executor(ctx)) {
        this.applyEvent(task, ev);
        if (ev.kind === "artifact") {
          const artEvent: TaskArtifactUpdateEvent = {
            kind: "artifact-update",
            taskId: task.id,
            contextId: task.contextId,
            artifact: ev.artifact,
            lastChunk: true,
          };
          writeSse(res, rpc.id, artEvent);
        } else {
          const final = isTerminal(ev.state);
          if (final) sawTerminal = true;
          emitStatus(final);
        }
      }
      if (!sawTerminal) {
        this.applyEvent(task, { kind: "status", state: "completed" });
        emitStatus(true);
      }
    } catch (err) {
      this.applyEvent(task, {
        kind: "status",
        state: "failed",
        text: `executor error: ${String(err)}`,
      });
      emitStatus(true);
    }
    res.end();
  }

  private onTasksGet(rpc: JsonRpcRequest, res: http.ServerResponse): void {
    const params = rpc.params as TaskQueryParams | undefined;
    const task = params ? this.tasks.get(params.id) : undefined;
    if (!task) {
      return sendRpcError(res, rpc.id, ErrorCodes.TaskNotFound, "Task not found");
    }
    sendRpcResult(res, rpc.id, task);
  }

  private onTasksCancel(rpc: JsonRpcRequest, res: http.ServerResponse): void {
    const params = rpc.params as TaskQueryParams | undefined;
    const task = params ? this.tasks.get(params.id) : undefined;
    if (!task) {
      return sendRpcError(res, rpc.id, ErrorCodes.TaskNotFound, "Task not found");
    }
    if (isTerminal(task.status.state)) {
      return sendRpcError(
        res,
        rpc.id,
        ErrorCodes.TaskNotCancelable,
        `Task already ${task.status.state}`,
      );
    }
    task.status = { state: "canceled", timestamp: nowIso() };
    sendRpcResult(res, rpc.id, task);
  }
}

/* --------------------------- HTTP helpers --------------------------- */

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendRpcResult<R>(
  res: http.ServerResponse,
  id: JsonRpcId,
  result: R,
): void {
  const body: JsonRpcResponse<R> = { jsonrpc: "2.0", id, result };
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function sendRpcError(
  res: http.ServerResponse,
  id: JsonRpcId,
  code: number,
  message: string,
): void {
  const body: JsonRpcResponse = { jsonrpc: "2.0", id, error: { code, message } };
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function writeSse(res: http.ServerResponse, id: JsonRpcId, result: unknown): void {
  const payload: JsonRpcResponse = { jsonrpc: "2.0", id, result };
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}
