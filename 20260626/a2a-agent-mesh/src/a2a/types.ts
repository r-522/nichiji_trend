/**
 * A2A (Agent2Agent) Protocol — core type definitions.
 *
 * Modeled on the Agent2Agent Protocol Specification (v0.3.x).
 * https://a2a-protocol.org/v0.3.0/specification/
 *
 * Only the subset needed for this reference implementation is declared here,
 * but field names and shapes intentionally follow the spec so that a real
 * A2A-compliant peer could interoperate with this code.
 */

// ---------------------------------------------------------------------------
// Message / Part primitives
// ---------------------------------------------------------------------------

/** A unit of content inside a Message or Artifact. */
export type Part = TextPart | DataPart | FilePart;

export interface TextPart {
  kind: "text";
  text: string;
  metadata?: Record<string, unknown>;
}

export interface DataPart {
  kind: "data";
  data: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface FilePart {
  kind: "file";
  file: { name?: string; mimeType?: string; bytes?: string; uri?: string };
  metadata?: Record<string, unknown>;
}

/** A single turn of communication between a client (user) and an agent. */
export interface Message {
  kind: "message";
  role: "user" | "agent";
  parts: Part[];
  messageId: string;
  /** Task this message belongs to (absent when starting fresh work). */
  taskId?: string;
  /** Logical conversation/session id that groups related tasks. */
  contextId?: string;
  metadata?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Task lifecycle
// ---------------------------------------------------------------------------

/** Canonical A2A task states. */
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

/** Terminal states that end a task's lifecycle. */
export const TERMINAL_STATES: ReadonlySet<TaskState> = new Set<TaskState>([
  "completed",
  "canceled",
  "failed",
  "rejected",
]);

export interface TaskStatus {
  state: TaskState;
  /** Optional agent message accompanying the state (e.g. a prompt or error). */
  message?: Message;
  /** ISO-8601 timestamp of the transition. */
  timestamp: string;
}

/** A named output produced by the agent during a task. */
export interface Artifact {
  artifactId: string;
  name?: string;
  description?: string;
  parts: Part[];
  metadata?: Record<string, unknown>;
}

/** A stateful unit of work. */
export interface Task {
  kind: "task";
  id: string;
  contextId: string;
  status: TaskStatus;
  /** Conversation history (when capability stateTransitionHistory is on). */
  history?: Message[];
  artifacts?: Artifact[];
  metadata?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Streaming events (SSE payloads)
// ---------------------------------------------------------------------------

export interface TaskStatusUpdateEvent {
  kind: "status-update";
  taskId: string;
  contextId: string;
  status: TaskStatus;
  /** True when this is the last event of the stream. */
  final: boolean;
  metadata?: Record<string, unknown>;
}

export interface TaskArtifactUpdateEvent {
  kind: "artifact-update";
  taskId: string;
  contextId: string;
  artifact: Artifact;
  append?: boolean;
  lastChunk?: boolean;
  metadata?: Record<string, unknown>;
}

/** Anything that can appear on the wire as a result/streamed event. */
export type A2AEvent =
  | Task
  | Message
  | TaskStatusUpdateEvent
  | TaskArtifactUpdateEvent;

// ---------------------------------------------------------------------------
// Agent Card (discovery document)
// ---------------------------------------------------------------------------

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
  /** A2A protocol version this card targets. */
  protocolVersion: string;
  name: string;
  description: string;
  /** Base URL where the JSON-RPC endpoint is served. */
  url: string;
  version: string;
  provider?: AgentProvider;
  capabilities: AgentCapabilities;
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: AgentSkill[];
  documentationUrl?: string;
}

// ---------------------------------------------------------------------------
// Method params
// ---------------------------------------------------------------------------

export interface MessageSendConfiguration {
  acceptedOutputModes?: string[];
  blocking?: boolean;
  historyLength?: number;
}

export interface MessageSendParams {
  message: Message;
  configuration?: MessageSendConfiguration;
  metadata?: Record<string, unknown>;
}

export interface TaskIdParams {
  id: string;
  metadata?: Record<string, unknown>;
}

export interface TaskQueryParams extends TaskIdParams {
  historyLength?: number;
}
