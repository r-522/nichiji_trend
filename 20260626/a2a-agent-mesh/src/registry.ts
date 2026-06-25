import { A2AClient } from "./a2a/index.js";

/**
 * A minimal agent registry. In a real deployment this would be a networked
 * catalog service; here it simply discovers a set of known endpoints by
 * fetching their Agent Cards and indexes them by skill id and tag.
 */
export class AgentRegistry {
  private clients: A2AClient[] = [];

  /** Discover every endpoint, fetching and caching its Agent Card. */
  async register(...baseUrls: string[]): Promise<void> {
    const discovered = await Promise.all(baseUrls.map((u) => A2AClient.discover(u)));
    this.clients.push(...discovered);
  }

  all(): A2AClient[] {
    return [...this.clients];
  }

  /** Find the first agent that advertises a skill with the given id. */
  bySkill(skillId: string): A2AClient | undefined {
    return this.clients.find((c) => c.card.skills.some((s) => s.id === skillId));
  }

  /** Find every agent whose skills carry the given tag. */
  byTag(tag: string): A2AClient[] {
    return this.clients.filter((c) =>
      c.card.skills.some((s) => s.tags.includes(tag)),
    );
  }

  /** Human-readable directory of who can do what. */
  describe(): string {
    return this.clients
      .map((c) => {
        const skills = c.card.skills.map((s) => s.id).join(", ");
        return `• ${c.card.name} @ ${c.baseUrl}  [${skills}]`;
      })
      .join("\n");
  }
}
