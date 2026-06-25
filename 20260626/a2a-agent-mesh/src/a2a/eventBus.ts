import type { A2AEvent } from "./types.js";

/**
 * A simple single-producer / single-consumer async event queue.
 *
 * The agent executor publishes events (status updates, artifacts) onto the bus;
 * the transport layer consumes them — either draining to a final Task for the
 * blocking `message/send` path, or forwarding each event over SSE for
 * `message/stream`.
 */
export class EventBus {
  private queue: A2AEvent[] = [];
  private resolvers: Array<(value: IteratorResult<A2AEvent>) => void> = [];
  private closed = false;

  publish(event: A2AEvent): void {
    if (this.closed) return;
    const resolver = this.resolvers.shift();
    if (resolver) {
      resolver({ value: event, done: false });
    } else {
      this.queue.push(event);
    }
  }

  /** Signal that no further events will be published. */
  close(): void {
    this.closed = true;
    while (this.resolvers.length > 0) {
      const resolver = this.resolvers.shift()!;
      resolver({ value: undefined as unknown as A2AEvent, done: true });
    }
  }

  async *[Symbol.asyncIterator](): AsyncIterator<A2AEvent> {
    while (true) {
      if (this.queue.length > 0) {
        yield this.queue.shift()!;
        continue;
      }
      if (this.closed) return;
      const next = await new Promise<IteratorResult<A2AEvent>>((resolve) => {
        this.resolvers.push(resolve);
      });
      if (next.done) return;
      yield next.value;
    }
  }
}
