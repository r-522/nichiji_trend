import http from "node:http";
import type { AddressInfo } from "node:net";
import type { AgentCard, Message, MessageSendParams, Task, TaskIdParams, TaskQueryParams } from "./types.ts";
import { TaskState, TERMINAL_STATES } from "./types.ts";
import type { AgentExecutor, RequestContext } from "./executor.ts";
import { TaskUpdater } from "./executor.ts";
import { InMemoryTaskStore } from "./taskStore.ts";
import { newId, now } from "./ids.ts";
import {
  failure,
  isJsonRpcRequest,
  RpcError,
  RpcException,
  success,
  type JsonRpcResponse,
} from "./jsonrpc.ts";

const AGENT_CARD_PATH = "/.well-known/agent-card.json";

/**
 * A minimal, dependency-free A2A server. Serves the Agent Card at the
 * well-known path and handles the core JSON-RPC methods:
 *   message/send, tasks/get, tasks/cancel
 * over HTTP POST at the agent's base URL.
 */
export class A2AServer {
  private readonly store = new InMemoryTaskStore();
  private server?: http.Server;
  private readonly card: AgentCard;
  private readonly executor: AgentExecutor;

  constructor(card: AgentCard, executor: AgentExecutor) {
    this.card = card;
    this.executor = executor;
  }

  /** Start listening. Port 0 lets the OS pick a free port (useful for tests). */
  async start(port = 0): Promise<number> {
    this.server = http.createServer((req, res) => this.handle(req, res));
    await new Promise<void>((resolve) => this.server!.listen(port, resolve));
    const actual = (this.server!.address() as AddressInfo).port;
    // Reflect the real bound URL back into the served card.
    this.card.url = `http://127.0.0.1:${actual}/`;
    return actual;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) =>
      this.server!.close((err) => (err ? reject(err) : resolve())),
    );
    this.server = undefined;
  }

  get agentCard(): AgentCard {
    return this.card;
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    if (req.method === "GET" && req.url === AGENT_CARD_PATH) {
      return this.sendJson(res, 200, this.card);
    }
    if (req.method !== "POST") {
      return this.sendJson(res, 405, { error: "method not allowed" });
    }

    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        return this.sendJson(res, 200, failure(null, RpcError.ParseError, "Invalid JSON"));
      }
      this.dispatch(parsed)
        .then((response) => this.sendJson(res, 200, response))
        .catch((err) =>
          this.sendJson(res, 200, failure(null, RpcError.InternalError, String(err))),
        );
    });
  }

  private async dispatch(parsed: unknown): Promise<JsonRpcResponse> {
    if (!isJsonRpcRequest(parsed)) {
      return failure(null, RpcError.InvalidRequest, "Not a valid JSON-RPC 2.0 request");
    }
    const { id, method, params } = parsed;
    try {
      switch (method) {
        case "message/send":
          return success(id, await this.onMessageSend(params as MessageSendParams));
        case "tasks/get":
          return success(id, this.onTaskGet(params as TaskQueryParams));
        case "tasks/cancel":
          return success(id, this.onTaskCancel(params as TaskIdParams));
        default:
          return failure(id, RpcError.MethodNotFound, `Unknown method: ${method}`);
      }
    } catch (err) {
      if (err instanceof RpcException) return failure(id, err.code, err.message, err.data);
      return failure(id, RpcError.InternalError, String(err));
    }
  }

  private async onMessageSend(params: MessageSendParams): Promise<Task> {
    const incoming = params?.message;
    if (!incoming || !Array.isArray(incoming.parts)) {
      throw new RpcException(RpcError.InvalidParams, "params.message.parts is required");
    }

    // Continue an existing task or open a new one.
    const existing = incoming.taskId ? this.store.get(incoming.taskId) : undefined;
    if (incoming.taskId && !existing) {
      throw new RpcException(RpcError.TaskNotFound, `Task not found: ${incoming.taskId}`);
    }
    if (existing && TERMINAL_STATES.has(existing.status.state)) {
      throw new RpcException(
        RpcError.InvalidRequest,
        `Task ${existing.id} is in terminal state '${existing.status.state}'`,
      );
    }

    const task: Task =
      existing ??
      ({
        id: newId("task"),
        contextId: incoming.contextId ?? newId("ctx"),
        kind: "task",
        status: { state: TaskState.Submitted, timestamp: now() },
        artifacts: [],
        history: [],
      } satisfies Task);

    const userMessage: Message = { ...incoming, kind: "message" };
    userMessage.taskId = task.id;
    userMessage.contextId = task.contextId;
    (task.history ??= []).push(userMessage);

    const updater = new TaskUpdater(task);
    updater.setState(TaskState.Working);
    this.store.save(task);

    const ctx: RequestContext = { message: userMessage, task, updater };
    try {
      await this.executor.execute(ctx);
      if (!TERMINAL_STATES.has(task.status.state)) updater.complete();
    } catch (err) {
      updater.fail(`Executor error: ${String(err)}`);
    }
    this.store.save(task);
    return task;
  }

  private onTaskGet(params: TaskQueryParams): Task {
    const task = this.store.get(params?.id);
    if (!task) throw new RpcException(RpcError.TaskNotFound, `Task not found: ${params?.id}`);
    if (typeof params.historyLength === "number" && task.history) {
      return { ...task, history: task.history.slice(-params.historyLength) };
    }
    return task;
  }

  private onTaskCancel(params: TaskIdParams): Task {
    const task = this.store.get(params?.id);
    if (!task) throw new RpcException(RpcError.TaskNotFound, `Task not found: ${params?.id}`);
    if (TERMINAL_STATES.has(task.status.state)) {
      throw new RpcException(
        RpcError.TaskNotCancelable,
        `Task ${task.id} already in terminal state '${task.status.state}'`,
      );
    }
    new TaskUpdater(task).setState(TaskState.Canceled, "Canceled by client request");
    this.store.save(task);
    return task;
  }

  private sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
    });
    res.end(body);
  }
}

export { AGENT_CARD_PATH };
