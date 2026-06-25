/**
 * Minimal JSON-RPC 2.0 helpers used by the A2A transport.
 * https://www.jsonrpc.org/specification
 */

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number | null;
  method: string;
  params?: unknown;
}

export interface JsonRpcSuccess<T = unknown> {
  jsonrpc: "2.0";
  id: string | number | null;
  result: T;
}

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcError {
  jsonrpc: "2.0";
  id: string | number | null;
  error: JsonRpcErrorObject;
}

export type JsonRpcResponse<T = unknown> = JsonRpcSuccess<T> | JsonRpcError;

// Standard JSON-RPC error codes.
export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
export const METHOD_NOT_FOUND = -32601;
export const INVALID_PARAMS = -32602;
export const INTERNAL_ERROR = -32603;

// A2A-specific error codes (per spec, in the -32000 range).
export const TASK_NOT_FOUND = -32001;
export const TASK_NOT_CANCELABLE = -32002;
export const PUSH_NOTIFICATION_NOT_SUPPORTED = -32003;
export const UNSUPPORTED_OPERATION = -32004;

/** Thrown by method handlers to produce a structured JSON-RPC error. */
export class RpcError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

export function success<T>(
  id: string | number | null,
  result: T,
): JsonRpcSuccess<T> {
  return { jsonrpc: "2.0", id, result };
}

export function failure(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcError {
  return { jsonrpc: "2.0", id, error: { code, message, data } };
}

/** Validate that an arbitrary parsed object is a well-formed JSON-RPC request. */
export function assertValidRequest(value: unknown): JsonRpcRequest {
  if (typeof value !== "object" || value === null) {
    throw new RpcError(INVALID_REQUEST, "Request must be a JSON object");
  }
  const obj = value as Record<string, unknown>;
  if (obj.jsonrpc !== "2.0") {
    throw new RpcError(INVALID_REQUEST, 'jsonrpc must be "2.0"');
  }
  if (typeof obj.method !== "string") {
    throw new RpcError(INVALID_REQUEST, "method must be a string");
  }
  return obj as unknown as JsonRpcRequest;
}
