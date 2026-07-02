/**
 * A2AServer — hosts an Agent Card and a JSON-RPC 2.0 endpoint over Node's
 * built-in `http` module (no framework, no dependencies).
 *
 * Routes:
 *   GET  /.well-known/agent-card.json  -> the Agent Card
 *   POST /                             -> JSON-RPC: message/send, message/stream,
 *                                         tasks/get, tasks/cancel
 *
 * `message/stream` responds with `text/event-stream` (SSE), one JSON-RPC
 * response per protocol event.
 */

import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  AGENT_CARD_PATH,
  ErrorCodes,
  TERMINAL_STATES,
} from "./types.ts";
import type {
  AgentCard,
  JsonRpcRequest,
  JsonRpcResponse,
  MessageSendParams,
  StreamEvent,
  Task,
  TaskIdParams,
} from "./types.ts";
import type { AgentExecutor } from "./executor.ts";
import { TaskStore } from "./taskStore.ts";
import { nowIso } from "./util.ts";

export interface A2AServerOptions {
  card: AgentCard;
  executor: AgentExecutor;
}

export class A2AServer {
  readonly card: AgentCard;
  private executor: AgentExecutor;
  private store = new TaskStore();
  private server: http.Server;

  constructor(opts: A2AServerOptions) {
    this.card = opts.card;
    this.executor = opts.executor;
    this.server = http.createServer((req, res) => {
      this.handle(req, res).catch((err) => {
        this.fail(res, 500, String(err?.stack ?? err));
      });
    });
  }

  /** Start listening. Returns the resolved base URL (with concrete port). */
  listen(port = 0, host = "127.0.0.1"): Promise<string> {
    return new Promise((resolve) => {
      this.server.listen(port, host, () => {
        const addr = this.server.address() as AddressInfo;
        const url = `http://${host}:${addr.port}`;
        // Keep the advertised card URL in sync with the real bound port.
        this.card.url = url;
        resolve(url);
      });
    });
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) =>
      this.server.close((e) => (e ? reject(e) : resolve())),
    );
  }

  // -------------------------------------------------------------------------

  private async handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    if (req.method === "GET" && req.url === AGENT_CARD_PATH) {
      return this.json(res, 200, this.card);
    }
    if (req.method === "POST" && (req.url === "/" || req.url === "")) {
      const body = await readBody(req);
      let rpc: JsonRpcRequest;
      try {
        rpc = JSON.parse(body);
      } catch {
        return this.rpcError(res, null, ErrorCodes.ParseError, "Invalid JSON");
      }
      return this.dispatch(res, rpc);
    }
    return this.fail(res, 404, "Not found");
  }

  private async dispatch(
    res: http.ServerResponse,
    rpc: JsonRpcRequest,
  ): Promise<void> {
    if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      return this.rpcError(
        res,
        rpc?.id ?? null,
        ErrorCodes.InvalidRequest,
        "Malformed JSON-RPC request",
      );
    }

    switch (rpc.method) {
      case "message/send":
        return this.onMessageSend(res, rpc);
      case "message/stream":
        return this.onMessageStream(res, rpc);
      case "tasks/get":
        return this.onTasksGet(res, rpc);
      case "tasks/cancel":
        return this.onTasksCancel(res, rpc);
      default:
        return this.rpcError(
          res,
          rpc.id,
          ErrorCodes.MethodNotFound,
          `Unknown method: ${rpc.method}`,
        );
    }
  }

  // --- message/send (blocking) --------------------------------------------

  private async onMessageSend(
    res: http.ServerResponse,
    rpc: JsonRpcRequest,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams | undefined;
    if (!params?.message) {
      return this.rpcError(
        res,
        rpc.id,
        ErrorCodes.InvalidParams,
        "params.message is required",
      );
    }
    const task = this.store.create(params.message);
    // Drain the executor, folding every event into the stored task.
    for await (const event of this.executor.execute(params.message, task)) {
      this.store.apply(event);
    }
    const finalTask = this.store.get(task.id) as Task;
    return this.rpcResult(res, rpc.id, finalTask);
  }

  // --- message/stream (SSE) -----------------------------------------------

  private async onMessageStream(
    res: http.ServerResponse,
    rpc: JsonRpcRequest,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams | undefined;
    if (!params?.message) {
      return this.rpcError(
        res,
        rpc.id,
        ErrorCodes.InvalidParams,
        "params.message is required",
      );
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    const task = this.store.create(params.message);
    // First event is always the task snapshot in `submitted` state.
    this.writeSse(res, rpc.id, task);

    for await (const event of this.executor.execute(params.message, task)) {
      this.store.apply(event);
      this.writeSse(res, rpc.id, event);
    }
    res.end();
  }

  // --- tasks/get -----------------------------------------------------------

  private onTasksGet(res: http.ServerResponse, rpc: JsonRpcRequest): void {
    const params = rpc.params as TaskIdParams | undefined;
    const task = params?.id ? this.store.get(params.id) : undefined;
    if (!task) {
      return this.rpcError(
        res,
        rpc.id,
        ErrorCodes.TaskNotFound,
        `Task not found: ${params?.id}`,
      );
    }
    return this.rpcResult(res, rpc.id, task);
  }

  // --- tasks/cancel --------------------------------------------------------

  private onTasksCancel(res: http.ServerResponse, rpc: JsonRpcRequest): void {
    const params = rpc.params as TaskIdParams | undefined;
    const task = params?.id ? this.store.get(params.id) : undefined;
    if (!task) {
      return this.rpcError(
        res,
        rpc.id,
        ErrorCodes.TaskNotFound,
        `Task not found: ${params?.id}`,
      );
    }
    if (TERMINAL_STATES.has(task.status.state)) {
      return this.rpcError(
        res,
        rpc.id,
        ErrorCodes.TaskNotCancelable,
        `Task ${task.id} is already ${task.status.state}`,
      );
    }
    task.status = { state: "canceled", timestamp: nowIso() };
    return this.rpcResult(res, rpc.id, task);
  }

  // --- transport helpers ---------------------------------------------------

  private writeSse(
    res: http.ServerResponse,
    id: JsonRpcRequest["id"],
    event: StreamEvent,
  ): void {
    const payload: JsonRpcResponse = { jsonrpc: "2.0", id, result: event };
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  private rpcResult(
    res: http.ServerResponse,
    id: JsonRpcRequest["id"],
    result: unknown,
  ): void {
    this.json(res, 200, { jsonrpc: "2.0", id, result } as JsonRpcResponse);
  }

  private rpcError(
    res: http.ServerResponse,
    id: JsonRpcRequest["id"],
    code: number,
    message: string,
  ): void {
    this.json(res, 200, {
      jsonrpc: "2.0",
      id,
      error: { code, message },
    } as JsonRpcResponse);
  }

  private json(res: http.ServerResponse, code: number, body: unknown): void {
    const text = JSON.stringify(body);
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(text),
    });
    res.end(text);
  }

  private fail(res: http.ServerResponse, code: number, message: string): void {
    res.writeHead(code, { "Content-Type": "text/plain" });
    res.end(message);
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}
