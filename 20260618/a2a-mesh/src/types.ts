/**
 * A2A (Agent2Agent) protocol type definitions.
 *
 * Modeled on the open Agent2Agent specification, which layers an agent
 * interoperability protocol on top of well-understood web standards:
 * HTTP for transport, JSON-RPC 2.0 for the message envelope, and
 * Server-Sent Events for streaming.
 *
 * Only the subset of the spec exercised by this demo mesh is declared here,
 * but field names follow the spec so the wire format stays compatible.
 */

// ---------------------------------------------------------------------------
// Agent Card — the machine-readable "business card" served at the well-known
// discovery path /.well-known/agent.json (RFC 8615).
// ---------------------------------------------------------------------------

/** A single capability the agent advertises. */
export interface AgentSkill {
  /** Stable identifier used for routing. */
  id: string;
  /** Human-readable name. */
  name: string;
  /** What the skill does. */
  description: string;
  /** Free-form tags peers can match against when routing work. */
  tags: string[];
  /** Optional example inputs. */
  examples?: string[];
}

export interface AgentCapabilities {
  /** Whether the agent supports `message/stream` over SSE. */
  streaming: boolean;
  /** Whether the agent supports push-notification config. */
  pushNotifications: boolean;
}

export interface AgentCard {
  /** Protocol revision this card targets. */
  protocolVersion: string;
  name: string;
  description: string;
  /** Base URL where the JSON-RPC endpoint is reachable. */
  url: string;
  version: string;
  capabilities: AgentCapabilities;
  /** Input modalities the agent accepts (e.g. "text", "data"). */
  defaultInputModes: string[];
  /** Output modalities the agent can produce. */
  defaultOutputModes: string[];
  skills: AgentSkill[];
}

// ---------------------------------------------------------------------------
// Message / Part — the content exchanged between a client and an agent.
// ---------------------------------------------------------------------------

export interface TextPart {
  kind: "text";
  text: string;
}

export interface DataPart {
  kind: "data";
  data: Record<string, unknown>;
}

export type Part = TextPart | DataPart;

export type MessageRole = "user" | "agent";

export interface Message {
  kind: "message";
  role: MessageRole;
  parts: Part[];
  messageId: string;
  /** Set when the message belongs to an existing task. */
  taskId?: string;
  /** Set when the message belongs to an existing context. */
  contextId?: string;
}

// ---------------------------------------------------------------------------
// Task — the unit of asynchronous work tracked by an agent.
// ---------------------------------------------------------------------------

export type TaskState =
  | "submitted"
  | "working"
  | "input-required"
  | "completed"
  | "canceled"
  | "failed"
  | "rejected"
  | "unknown";

export interface TaskStatus {
  state: TaskState;
  /** Optional agent message describing the current status. */
  message?: Message;
  /** ISO-8601 timestamp. */
  timestamp: string;
}

export interface Artifact {
  artifactId: string;
  name?: string;
  parts: Part[];
}

export interface Task {
  kind: "task";
  id: string;
  contextId: string;
  status: TaskStatus;
  /** Ordered conversation history for the task. */
  history: Message[];
  artifacts: Artifact[];
}

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 envelopes.
// ---------------------------------------------------------------------------

export interface JsonRpcRequest<P = unknown> {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params: P;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse<R = unknown> {
  jsonrpc: "2.0";
  id: string | number;
  result?: R;
  error?: JsonRpcError;
}

/** Params for `message/send` and `message/stream`. */
export interface MessageSendParams {
  message: Message;
}

/** Params for `tasks/get` and `tasks/cancel`. */
export interface TaskIdParams {
  id: string;
}

/** Standard JSON-RPC / A2A error codes used by this implementation. */
export const ErrorCodes = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  TaskNotFound: -32001,
  TaskNotCancelable: -32002,
} as const;
