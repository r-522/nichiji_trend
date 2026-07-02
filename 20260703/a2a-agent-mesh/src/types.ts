/**
 * A2A (Agent2Agent) Protocol — core type definitions.
 *
 * Modeled on the Agent2Agent protocol specification (v0.3.x), the open
 * standard for interoperability between independent AI agents. Agents
 * advertise themselves with an **Agent Card** served at a well-known URL
 * and exchange work as **Tasks** driven over **JSON-RPC 2.0**.
 *
 * Only erasable type syntax is used here so the file runs directly under
 * Node's native TypeScript stripping (`node file.ts`) with zero build step.
 */

export const PROTOCOL_VERSION = "0.3.0";

/** Path where every A2A agent publishes its Agent Card. */
export const AGENT_CARD_PATH = "/.well-known/agent-card.json";

// ---------------------------------------------------------------------------
// Agent Card
// ---------------------------------------------------------------------------

export interface AgentProvider {
  organization: string;
  url?: string;
}

export interface AgentCapabilities {
  /** Server can push incremental updates over Server-Sent Events. */
  streaming?: boolean;
  /** Server can call back a webhook when a task changes state. */
  pushNotifications?: boolean;
  /** Server retains full state-transition history on the Task. */
  stateTransitionHistory?: boolean;
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  tags: string[];
  examples?: string[];
  inputModes?: string[];
  outputModes?: string[];
}

export interface AgentCard {
  /** A2A protocol version the agent speaks. */
  protocolVersion: string;
  name: string;
  description: string;
  /** Base URL where the JSON-RPC endpoint lives. */
  url: string;
  version: string;
  provider?: AgentProvider;
  capabilities: AgentCapabilities;
  /** Default media types accepted / produced when a skill omits its own. */
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: AgentSkill[];
}

// ---------------------------------------------------------------------------
// Messages & Parts
// ---------------------------------------------------------------------------

export type Role = "user" | "agent";

export interface TextPart {
  kind: "text";
  text: string;
  metadata?: Record<string, unknown>;
}

export interface FilePart {
  kind: "file";
  file: {
    name?: string;
    mimeType?: string;
    /** base64-encoded content … */
    bytes?: string;
    /** … or a URI reference. */
    uri?: string;
  };
  metadata?: Record<string, unknown>;
}

export interface DataPart {
  kind: "data";
  data: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export type Part = TextPart | FilePart | DataPart;

export interface Message {
  kind: "message";
  role: Role;
  parts: Part[];
  messageId: string;
  taskId?: string;
  contextId?: string;
  metadata?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

/**
 * Task lifecycle states. `input-required`, `auth-required` are interrupt
 * states; `completed`, `canceled`, `failed`, `rejected` are terminal.
 */
export type TaskState =
  | "submitted"
  | "working"
  | "input-required"
  | "auth-required"
  | "completed"
  | "canceled"
  | "failed"
  | "rejected"
  | "unknown";

export const TERMINAL_STATES: ReadonlySet<TaskState> = new Set<TaskState>([
  "completed",
  "canceled",
  "failed",
  "rejected",
]);

export interface TaskStatus {
  state: TaskState;
  /** Optional agent message describing the current status. */
  message?: Message;
  /** ISO-8601 timestamp of this transition. */
  timestamp: string;
}

export interface Artifact {
  artifactId: string;
  name?: string;
  description?: string;
  parts: Part[];
  metadata?: Record<string, unknown>;
}

export interface Task {
  kind: "task";
  id: string;
  contextId: string;
  status: TaskStatus;
  /** Ordered message history, oldest first. */
  history: Message[];
  artifacts: Artifact[];
  metadata?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Streaming events (SSE payloads for message/stream)
// ---------------------------------------------------------------------------

export interface TaskStatusUpdateEvent {
  kind: "status-update";
  taskId: string;
  contextId: string;
  status: TaskStatus;
  /** True on the last event of the stream. */
  final: boolean;
}

export interface TaskArtifactUpdateEvent {
  kind: "artifact-update";
  taskId: string;
  contextId: string;
  artifact: Artifact;
  append?: boolean;
  lastChunk?: boolean;
}

export type StreamEvent =
  | Task
  | Message
  | TaskStatusUpdateEvent
  | TaskArtifactUpdateEvent;

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 envelope
// ---------------------------------------------------------------------------

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number | null;
  method: string;
  params?: unknown;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcError;
}

/** A2A + JSON-RPC error codes. */
export const ErrorCodes = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  // A2A-specific range
  TaskNotFound: -32001,
  TaskNotCancelable: -32002,
  UnsupportedOperation: -32004,
} as const;

// ---------------------------------------------------------------------------
// Method params
// ---------------------------------------------------------------------------

export interface MessageSendParams {
  message: Message;
  configuration?: {
    blocking?: boolean;
    historyLength?: number;
  };
}

export interface TaskIdParams {
  id: string;
}
