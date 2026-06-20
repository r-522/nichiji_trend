/**
 * A2AServer — a minimal, dependency-free Agent2Agent server framework.
 *
 * Responsibilities:
 *   - Serve the Agent Card at GET /.well-known/agent-card.json
 *   - Handle JSON-RPC 2.0 POST / requests for:
 *       message/send    (blocking)
 *       message/stream  (Server-Sent Events)
 *       tasks/get
 *       tasks/cancel
 *   - Maintain an in-memory task store with full state-transition history.
 *
 * Built only on Node's standard `http` / `crypto` modules.
 */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import {
  A2A_ERRORS,
  type AgentCard,
  type Artifact,
  type JsonRpcRequest,
  type JsonRpcResponse,
  type Message,
  type MessageSendParams,
  type Part,
  type StreamEvent,
  type Task,
  type TaskQueryParams,
  type TaskState,
  type TaskStatus,
} from "./types.ts";

/**
 * The context passed to an agent executor. The executor reacts to an
 * incoming user message and drives the task to a terminal state by
 * emitting status updates and artifacts.
 */
export interface ExecutionContext {
  task: Task;
  userMessage: Message;
  /** Push a status transition (also recorded in history). */
  updateStatus(state: TaskState, text?: string): void;
  /** Emit an output artifact for the task. */
  addArtifact(parts: Part[], name?: string): Artifact;
  /** Convenience: produce a single text artifact. */
  reply(text: string, name?: string): Artifact;
  /** True once tasks/cancel was requested for this task. */
  isCancelled(): boolean;
}

/** An agent's business logic. May be async and may emit intermediate updates. */
export type AgentExecutor = (ctx: ExecutionContext) => Promise<void> | void;

interface StoredTask {
  task: Task;
  cancelled: boolean;
  /** Live SSE subscribers for this task. */
  subscribers: Set<(event: StreamEvent) => void>;
}

export class A2AServer {
  private readonly tasks = new Map<string, StoredTask>();
  private readonly card: AgentCard;
  private readonly executor: AgentExecutor;

  constructor(card: AgentCard, executor: AgentExecutor) {
    this.card = card;
    this.executor = executor;
  }

  // -- public lifecycle ----------------------------------------------------

  listen(port: number): Promise<void> {
    const httpServer = createServer((req, res) => this.handle(req, res));
    this.httpServer = httpServer;
    return new Promise((resolve) => httpServer.listen(port, resolve));
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.httpServer) return resolve();
      this.httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  }

  private httpServer?: ReturnType<typeof createServer>;

  // -- request routing -----------------------------------------------------

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      if (req.method === "GET" && req.url === "/.well-known/agent-card.json") {
        return this.json(res, 200, this.card);
      }
      if (req.method === "POST" && (req.url === "/" || req.url === "")) {
        return await this.handleRpc(req, res);
      }
      this.json(res, 404, { error: "not found" });
    } catch (err) {
      this.json(res, 500, { error: String(err) });
    }
  }

  private async handleRpc(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const raw = await readBody(req);
    let rpc: JsonRpcRequest;
    try {
      rpc = JSON.parse(raw) as JsonRpcRequest;
    } catch {
      return this.rpcError(res, null, A2A_ERRORS.PARSE_ERROR);
    }
    if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      return this.rpcError(res, rpc.id ?? null, A2A_ERRORS.INVALID_REQUEST);
    }

    switch (rpc.method) {
      case "message/send":
        return await this.onMessageSend(res, rpc);
      case "message/stream":
        return await this.onMessageStream(res, rpc);
      case "tasks/get":
        return this.onTasksGet(res, rpc);
      case "tasks/cancel":
        return this.onTasksCancel(res, rpc);
      default:
        return this.rpcError(res, rpc.id, A2A_ERRORS.METHOD_NOT_FOUND);
    }
  }

  // -- method: message/send (blocking) -------------------------------------

  private async onMessageSend(res: ServerResponse, rpc: JsonRpcRequest): Promise<void> {
    const params = rpc.params as MessageSendParams;
    if (!params?.message?.parts) {
      return this.rpcError(res, rpc.id, A2A_ERRORS.INVALID_PARAMS);
    }
    const stored = this.createTask(params.message);
    await this.runExecutor(stored, params.message);
    this.rpcResult(res, rpc.id, stored.task);
  }

  // -- method: message/stream (SSE) ----------------------------------------

  private async onMessageStream(res: ServerResponse, rpc: JsonRpcRequest): Promise<void> {
    const params = rpc.params as MessageSendParams;
    if (!params?.message?.parts) {
      return this.rpcError(res, rpc.id, A2A_ERRORS.INVALID_PARAMS);
    }
    if (!this.card.capabilities.streaming) {
      return this.rpcError(res, rpc.id, {
        code: -32004,
        message: "Streaming not supported by this agent",
      });
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    const stored = this.createTask(params.message);
    const send = (event: StreamEvent) => {
      const envelope: JsonRpcResponse<StreamEvent> = {
        jsonrpc: "2.0",
        id: rpc.id,
        result: event,
      };
      res.write(`data: ${JSON.stringify(envelope)}\n\n`);
    };
    stored.subscribers.add(send);

    // Initial Task snapshot, then run; updates flow through the subscriber.
    send(stored.task);
    await this.runExecutor(stored, params.message);
    stored.subscribers.delete(send);
    res.end();
  }

  // -- method: tasks/get ---------------------------------------------------

  private onTasksGet(res: ServerResponse, rpc: JsonRpcRequest): void {
    const { id } = (rpc.params ?? {}) as TaskQueryParams;
    const stored = this.tasks.get(id);
    if (!stored) return this.rpcError(res, rpc.id, A2A_ERRORS.TASK_NOT_FOUND);
    this.rpcResult(res, rpc.id, stored.task);
  }

  // -- method: tasks/cancel ------------------------------------------------

  private onTasksCancel(res: ServerResponse, rpc: JsonRpcRequest): void {
    const { id } = (rpc.params ?? {}) as TaskQueryParams;
    const stored = this.tasks.get(id);
    if (!stored) return this.rpcError(res, rpc.id, A2A_ERRORS.TASK_NOT_FOUND);
    if (isTerminal(stored.task.status.state)) {
      return this.rpcError(res, rpc.id, A2A_ERRORS.TASK_NOT_CANCELABLE);
    }
    stored.cancelled = true;
    this.transition(stored, "canceled");
    this.rpcResult(res, rpc.id, stored.task);
  }

  // -- task lifecycle helpers ----------------------------------------------

  private createTask(userMessage: Message): StoredTask {
    const id = randomUUID();
    const contextId = userMessage.contextId ?? randomUUID();
    userMessage.taskId = id;
    userMessage.contextId = contextId;
    const task: Task = {
      kind: "task",
      id,
      contextId,
      status: { state: "submitted", timestamp: new Date().toISOString() },
      history: [userMessage],
      artifacts: [],
    };
    const stored: StoredTask = { task, cancelled: false, subscribers: new Set() };
    this.tasks.set(id, stored);
    return stored;
  }

  private async runExecutor(stored: StoredTask, userMessage: Message): Promise<void> {
    const ctx: ExecutionContext = {
      task: stored.task,
      userMessage,
      updateStatus: (state, text) => this.transition(stored, state, text),
      addArtifact: (parts, name) => this.addArtifact(stored, parts, name),
      reply: (text, name) =>
        this.addArtifact(stored, [{ kind: "text", text }], name),
      isCancelled: () => stored.cancelled,
    };
    this.transition(stored, "working");
    try {
      await this.executor(ctx);
      // Default to completed if the executor did not set a terminal state.
      if (!isTerminal(stored.task.status.state)) {
        this.transition(stored, "completed");
      }
    } catch (err) {
      this.transition(stored, "failed", `Executor error: ${String(err)}`);
    }
  }

  private transition(stored: StoredTask, state: TaskState, text?: string): void {
    const status: TaskStatus = {
      state,
      timestamp: new Date().toISOString(),
    };
    if (text) {
      const msg: Message = {
        kind: "message",
        role: "agent",
        parts: [{ kind: "text", text }],
        messageId: randomUUID(),
        taskId: stored.task.id,
        contextId: stored.task.contextId,
      };
      status.message = msg;
      stored.task.history.push(msg);
    }
    stored.task.status = status;
    this.broadcast(stored, {
      kind: "status-update",
      taskId: stored.task.id,
      contextId: stored.task.contextId,
      status,
      final: isTerminal(state),
    });
  }

  private addArtifact(stored: StoredTask, parts: Part[], name?: string): Artifact {
    const artifact: Artifact = { artifactId: randomUUID(), name, parts };
    stored.task.artifacts.push(artifact);
    this.broadcast(stored, {
      kind: "artifact-update",
      taskId: stored.task.id,
      contextId: stored.task.contextId,
      artifact,
    });
    return artifact;
  }

  private broadcast(stored: StoredTask, event: StreamEvent): void {
    for (const sub of stored.subscribers) sub(event);
  }

  // -- low-level HTTP helpers ----------------------------------------------

  private json(res: ServerResponse, status: number, body: unknown): void {
    const payload = JSON.stringify(body, null, 2);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(payload);
  }

  private rpcResult(res: ServerResponse, id: JsonRpcRequest["id"], result: unknown): void {
    this.json(res, 200, { jsonrpc: "2.0", id, result } satisfies JsonRpcResponse);
  }

  private rpcError(
    res: ServerResponse,
    id: JsonRpcRequest["id"],
    error: { code: number; message: string; data?: unknown },
  ): void {
    this.json(res, 200, { jsonrpc: "2.0", id, error } satisfies JsonRpcResponse);
  }
}

export function isTerminal(state: TaskState): boolean {
  return (
    state === "completed" ||
    state === "canceled" ||
    state === "failed" ||
    state === "rejected"
  );
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}
