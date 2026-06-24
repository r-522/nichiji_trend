/**
 * A2A (Agent2Agent) protocol type definitions.
 *
 * A faithful TypeScript subset of the Agent2Agent Protocol (a2a-protocol.org,
 * v0.3.x). A2A standardizes how independent AI agents discover one another,
 * delegate tasks, stream progress and return artifacts over HTTP using
 * JSON-RPC 2.0 and Server-Sent Events.
 *
 * Only the pieces this mesh actually exercises are modelled here.
 */

/** Who authored a message in a conversation. */
export type Role = "user" | "agent";

/** A chunk of textual content. */
export interface TextPart {
  kind: "text";
  text: string;
  metadata?: Record<string, unknown>;
}

/** A chunk of structured (machine-readable) content. */
export interface DataPart {
  kind: "data";
  data: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

/** A single unit of content inside a message or artifact. */
export type Part = TextPart | DataPart;

/** A turn in an agent conversation. */
export interface Message {
  kind: "message";
  role: Role;
  parts: Part[];
  messageId: string;
  taskId?: string;
  contextId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * The lifecycle states a task moves through. `completed`, `canceled`,
 * `failed` and `rejected` are terminal — a task that reaches them cannot
 * be restarted.
 */
export type TaskState =
  | "submitted"
  | "working"
  | "input-required"
  | "completed"
  | "canceled"
  | "failed"
  | "rejected"
  | "unknown";

/** Terminal states from which a task can no longer transition. */
export const TERMINAL_STATES: ReadonlySet<TaskState> = new Set<TaskState>([
  "completed",
  "canceled",
  "failed",
  "rejected",
]);

export function isTerminal(state: TaskState): boolean {
  return TERMINAL_STATES.has(state);
}

/** Current status snapshot of a task. */
export interface TaskStatus {
  state: TaskState;
  /** Optional agent message accompanying the state (e.g. progress note). */
  message?: Message;
  timestamp: string;
}

/** A discrete output produced by an agent while working a task. */
export interface Artifact {
  artifactId: string;
  name?: string;
  description?: string;
  parts: Part[];
}

/** The central unit of work in A2A: a stateful, long-running task. */
export interface Task {
  kind: "task";
  id: string;
  contextId: string;
  status: TaskStatus;
  history?: Message[];
  artifacts?: Artifact[];
  metadata?: Record<string, unknown>;
}

/* ------------------------------------------------------------------ *
 * Agent Card — the capability advertisement served at the well-known
 * endpoint `/.well-known/agent-card.json`.
 * ------------------------------------------------------------------ */

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  tags: string[];
  examples?: string[];
  inputModes?: string[];
  outputModes?: string[];
}

export interface AgentCapabilities {
  streaming?: boolean;
  pushNotifications?: boolean;
  stateTransitionHistory?: boolean;
}

export interface AgentProvider {
  organization: string;
  url?: string;
}

export interface AgentCard {
  protocolVersion: string;
  name: string;
  description: string;
  /** Base service endpoint URL where JSON-RPC requests are POSTed. */
  url: string;
  preferredTransport?: string;
  version: string;
  capabilities: AgentCapabilities;
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: AgentSkill[];
  provider?: AgentProvider;
}

/* ------------------------------------------------------------------ *
 * JSON-RPC 2.0 envelopes.
 * ------------------------------------------------------------------ */

export type JsonRpcId = string | number | null;

export interface JsonRpcRequest<P = unknown> {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params?: P;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse<R = unknown> {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: R;
  error?: JsonRpcError;
}

/** Standard + A2A-specific JSON-RPC error codes. */
export const ErrorCodes = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  TaskNotFound: -32001,
  TaskNotCancelable: -32002,
} as const;

/* ------------------------------------------------------------------ *
 * Method params / streaming events.
 * ------------------------------------------------------------------ */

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

export interface TaskIdParams {
  id: string;
}

/** SSE event emitted as a task's status changes. */
export interface TaskStatusUpdateEvent {
  kind: "status-update";
  taskId: string;
  contextId: string;
  status: TaskStatus;
  final: boolean;
}

/** SSE event emitted when a task produces an artifact. */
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
  | TaskStatusUpdateEvent
  | TaskArtifactUpdateEvent;
