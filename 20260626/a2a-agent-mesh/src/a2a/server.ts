import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { EventBus } from "./eventBus.js";
import { RequestContext, type AgentExecutor } from "./executor.js";
import { TaskStore } from "./taskStore.js";
import {
  assertValidRequest,
  failure,
  INTERNAL_ERROR,
  INVALID_PARAMS,
  METHOD_NOT_FOUND,
  PARSE_ERROR,
  RpcError,
  success,
  TASK_NOT_CANCELABLE,
  TASK_NOT_FOUND,
  UNSUPPORTED_OPERATION,
  type JsonRpcRequest,
} from "./jsonrpc.js";
import {
  TERMINAL_STATES,
  type AgentCard,
  type A2AEvent,
  type Message,
  type MessageSendParams,
  type Task,
  type TaskQueryParams,
  type TaskIdParams,
} from "./types.js";

/** Path that serves the discovery document, per the A2A well-known convention. */
export const AGENT_CARD_PATH = "/.well-known/agent-card.json";

export interface A2AServerOptions {
  card: AgentCard;
  executor: AgentExecutor;
}

/**
 * An HTTP server that exposes a single A2A agent: it serves the Agent Card for
 * discovery and routes JSON-RPC 2.0 requests to the supplied executor.
 */
export class A2AServer {
  private readonly card: AgentCard;
  private readonly executor: AgentExecutor;
  private readonly store = new TaskStore();
  private http?: Server;

  constructor(opts: A2AServerOptions) {
    this.card = opts.card;
    this.executor = opts.executor;
  }

  /**
   * Start listening. Pass port 0 for an ephemeral port; the resolved port is
   * returned and the Agent Card's `url` is rewritten to the bound address so
   * discovery always reports a reachable endpoint.
   */
  listen(port: number, host = "127.0.0.1"): Promise<number> {
    this.http = createServer((req, res) => void this.handle(req, res));
    return new Promise((resolve) => {
      this.http!.listen(port, host, () => {
        const addr = this.http!.address();
        const actual = typeof addr === "object" && addr ? addr.port : port;
        this.card.url = `http://${host}:${actual}`;
        resolve(actual);
      });
    });
  }

  /** The (possibly rewritten) Agent Card this server serves. */
  agentCard(): AgentCard {
    return this.card;
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.http?.close(() => resolve()));
  }

  // -- HTTP entrypoint -------------------------------------------------------

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      if (req.method === "GET" && req.url === AGENT_CARD_PATH) {
        return sendJson(res, 200, this.card);
      }
      if (req.method !== "POST") {
        return sendJson(res, 405, { error: "Method Not Allowed" });
      }
      const raw = await readBody(req);
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return sendJson(res, 200, failure(null, PARSE_ERROR, "Invalid JSON"));
      }
      const request = assertValidRequest(parsed);
      await this.dispatch(request, res);
    } catch (err) {
      if (err instanceof RpcError) {
        return sendJson(res, 200, failure(null, err.code, err.message, err.data));
      }
      const message = err instanceof Error ? err.message : String(err);
      return sendJson(res, 200, failure(null, INTERNAL_ERROR, message));
    }
  }

  // -- JSON-RPC dispatch -----------------------------------------------------

  private async dispatch(req: JsonRpcRequest, res: ServerResponse): Promise<void> {
    switch (req.method) {
      case "message/send":
        return this.onMessageSend(req, res);
      case "message/stream":
        return this.onMessageStream(req, res);
      case "tasks/get":
        return this.onTasksGet(req, res);
      case "tasks/cancel":
        return this.onTasksCancel(req, res);
      default:
        return sendJson(
          res,
          200,
          failure(req.id, METHOD_NOT_FOUND, `Unknown method: ${req.method}`),
        );
    }
  }

  // -- Methods ---------------------------------------------------------------

  private async onMessageSend(req: JsonRpcRequest, res: ServerResponse): Promise<void> {
    const { task, ctx, bus } = this.beginWork(req.params as MessageSendParams);
    // Run the executor and drain the bus into the task store until terminal.
    const run = this.executor.execute(ctx).catch((err) => {
      ctx.complete("failed", err instanceof Error ? err.message : String(err));
    });
    run.finally(() => bus.close());

    let finalState = task.status.state;
    for await (const event of bus) {
      this.applyEvent(event);
      if (event.kind === "status-update") finalState = event.status.state;
      if (event.kind === "status-update" && event.final) break;
    }
    await run;

    if (!TERMINAL_STATES.has(finalState)) {
      // Executor ended without a terminal event — treat as completed snapshot.
      this.store.setStatus(task.id, "completed");
    }
    sendJson(res, 200, success(req.id, this.store.snapshot(task.id)));
  }

  private async onMessageStream(req: JsonRpcRequest, res: ServerResponse): Promise<void> {
    if (!this.card.capabilities.streaming) {
      return sendJson(
        res,
        200,
        failure(req.id, UNSUPPORTED_OPERATION, "Streaming not supported"),
      );
    }
    const { task, ctx, bus } = this.beginWork(req.params as MessageSendParams);

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    // First SSE frame is the initial Task snapshot.
    writeSse(res, success(req.id, this.store.snapshot(task.id)));

    const run = this.executor.execute(ctx).catch((err) => {
      ctx.complete("failed", err instanceof Error ? err.message : String(err));
    });
    run.finally(() => bus.close());

    for await (const event of bus) {
      this.applyEvent(event);
      writeSse(res, success(req.id, event));
      if (event.kind === "status-update" && event.final) break;
    }
    await run;
    res.end();
  }

  private onTasksGet(req: JsonRpcRequest, res: ServerResponse): void {
    const params = req.params as TaskQueryParams;
    if (!params?.id) throw new RpcError(INVALID_PARAMS, "Missing task id");
    if (!this.store.get(params.id)) {
      return sendJson(res, 200, failure(req.id, TASK_NOT_FOUND, "Task not found"));
    }
    sendJson(res, 200, success(req.id, this.store.snapshot(params.id, params.historyLength)));
  }

  private async onTasksCancel(req: JsonRpcRequest, res: ServerResponse): Promise<void> {
    const params = req.params as TaskIdParams;
    if (!params?.id) throw new RpcError(INVALID_PARAMS, "Missing task id");
    const task = this.store.get(params.id);
    if (!task) {
      return sendJson(res, 200, failure(req.id, TASK_NOT_FOUND, "Task not found"));
    }
    if (TERMINAL_STATES.has(task.status.state)) {
      return sendJson(res, 200, failure(req.id, TASK_NOT_CANCELABLE, "Task already finished"));
    }
    await this.executor.cancel?.(params.id);
    this.store.setStatus(params.id, "canceled");
    sendJson(res, 200, success(req.id, this.store.snapshot(params.id)));
  }

  // -- Shared helpers --------------------------------------------------------

  private beginWork(params: MessageSendParams): {
    task: Task;
    ctx: RequestContext;
    bus: EventBus;
  } {
    if (!params?.message) throw new RpcError(INVALID_PARAMS, "Missing message");
    const message = normalizeMessage(params.message);
    const contextId = message.contextId ?? randomUUID();

    let task: Task;
    if (message.taskId && this.store.get(message.taskId)) {
      // Continuing an existing task (e.g. answering an input-required prompt).
      task = this.store.get(message.taskId)!;
      this.store.appendMessage(task.id, message);
    } else {
      task = this.store.create(contextId, message);
    }
    const bus = new EventBus();
    const ctx = new RequestContext(task, message, bus);
    return { task, ctx, bus };
  }

  /** Fold a streamed event back into the authoritative task store. */
  private applyEvent(event: A2AEvent): void {
    if (event.kind === "status-update") {
      this.store.setStatus(event.taskId, event.status.state, event.status.message);
    } else if (event.kind === "artifact-update") {
      this.store.addArtifact(event.taskId, event.artifact);
    }
  }
}

// ---------------------------------------------------------------------------
// HTTP / SSE plumbing
// ---------------------------------------------------------------------------

function normalizeMessage(message: Message): Message {
  return { ...message, messageId: message.messageId ?? randomUUID() };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function writeSse(res: ServerResponse, body: unknown): void {
  res.write(`data: ${JSON.stringify(body)}\n\n`);
}
