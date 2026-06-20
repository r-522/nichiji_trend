/**
 * A2A (Agent2Agent) Protocol — core type definitions.
 *
 * Modeled on the Agent2Agent Protocol v1.0 specification
 * (https://a2a-protocol.org/latest/specification/). All payloads are
 * JSON-RPC 2.0 messages exchanged over HTTP, with optional SSE streaming.
 */

// ---------------------------------------------------------------------------
// Agent Card — the metadata document served at /.well-known/agent-card.json
// ---------------------------------------------------------------------------

export interface AgentSkill {
  /** Stable identifier for the skill. */
  id: string;
  /** Human-readable name. */
  name: string;
  /** What the skill does. */
  description: string;
  /** Free-form tags used for discovery. */
  tags: string[];
  /** Example prompts that exercise the skill. */
  examples?: string[];
}

export interface AgentCapabilities {
  /** Supports `message/stream` (SSE). */
  streaming: boolean;
  /** Supports webhook push notifications. */
  pushNotifications: boolean;
  /** Exposes full task state-transition history. */
  stateTransitionHistory: boolean;
}

export interface AgentCard {
  /** Protocol version this card conforms to. */
  protocolVersion: string;
  name: string;
  description: string;
  /** Base URL where the JSON-RPC endpoint is hosted. */
  url: string;
  /** Agent (implementation) version. */
  version: string;
  capabilities: AgentCapabilities;
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: AgentSkill[];
}

// ---------------------------------------------------------------------------
// Message / Part data model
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

export type Role = "user" | "agent";

export interface Message {
  kind: "message";
  role: Role;
  parts: Part[];
  messageId: string;
  /** Optional task this message belongs to. */
  taskId?: string;
  /** Conversation/context grouping id. */
  contextId?: string;
}

// ---------------------------------------------------------------------------
// Task data model
// ---------------------------------------------------------------------------

export type TaskState =
  | "submitted"
  | "working"
  | "input-required"
  | "completed"
  | "canceled"
  | "failed"
  | "rejected"
  | "auth-required"
  | "unknown";

export interface TaskStatus {
  state: TaskState;
  /** Optional agent message describing the current status. */
  message?: Message;
  /** ISO-8601 timestamp of the transition. */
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
  history: Message[];
  artifacts: Artifact[];
}

// ---------------------------------------------------------------------------
// Streaming events (SSE payloads for message/stream)
// ---------------------------------------------------------------------------

export interface TaskStatusUpdateEvent {
  kind: "status-update";
  taskId: string;
  contextId: string;
  status: TaskStatus;
  /** True when this is the terminal event of the stream. */
  final: boolean;
}

export interface TaskArtifactUpdateEvent {
  kind: "artifact-update";
  taskId: string;
  contextId: string;
  artifact: Artifact;
}

export type StreamEvent =
  | Task
  | Message
  | TaskStatusUpdateEvent
  | TaskArtifactUpdateEvent;

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 envelopes
// ---------------------------------------------------------------------------

export interface JsonRpcRequest<P = unknown> {
  jsonrpc: "2.0";
  id: string | number | null;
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
  id: string | number | null;
  result?: R;
  error?: JsonRpcError;
}

// Params for the core methods.
export interface MessageSendParams {
  message: Message;
  configuration?: {
    blocking?: boolean;
    acceptedOutputModes?: string[];
  };
}

export interface TaskQueryParams {
  id: string;
}

// Convenience constants for the standard JSON-RPC / A2A error codes.
export const A2A_ERRORS = {
  PARSE_ERROR: { code: -32700, message: "Parse error" },
  INVALID_REQUEST: { code: -32600, message: "Invalid Request" },
  METHOD_NOT_FOUND: { code: -32601, message: "Method not found" },
  INVALID_PARAMS: { code: -32602, message: "Invalid params" },
  INTERNAL_ERROR: { code: -32603, message: "Internal error" },
  TASK_NOT_FOUND: { code: -32001, message: "Task not found" },
  TASK_NOT_CANCELABLE: { code: -32002, message: "Task not cancelable" },
} as const;
