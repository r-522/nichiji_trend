// budget.ts — per-principal spend ledger and budget enforcement.
//
// "Tokenmaxxing" turned token volume into a vanity metric: internal
// leaderboards rewarded burning tokens, and budgets evaporated. This ledger
// flips the incentive. It tracks the ONLY metric that matters — cost per
// accepted task (merged PRs / resolved tickets per dollar) — and enforces a
// hard budget so a single runaway agent can't torch a team's monthly spend.

export type EnforcementPolicy = "allow" | "warn" | "block";

export interface Ledger {
  principal: string;
  monthlyBudgetUsd: number;
  spentUsd: number;
  inputTokens: number;
  outputTokens: number;
  tasks: Set<string>;
  acceptedTasks: Set<string>;
}

export interface BudgetCheck {
  allowed: boolean;
  policy: EnforcementPolicy;
  remainingUsd: number;
  projectedSpendUsd: number;
  message: string;
}

export class BudgetGuard {
  private ledgers: Map<string, Ledger> = new Map();
  private defaultMonthlyBudgetUsd: number;

  constructor(defaultMonthlyBudgetUsd: number = 100) {
    this.defaultMonthlyBudgetUsd = defaultMonthlyBudgetUsd;
  }

  register(principal: string, monthlyBudgetUsd: number): void {
    this.ledgers.set(principal, {
      principal,
      monthlyBudgetUsd,
      spentUsd: 0,
      inputTokens: 0,
      outputTokens: 0,
      tasks: new Set(),
      acceptedTasks: new Set(),
    });
  }

  ledger(principal: string): Ledger {
    let l = this.ledgers.get(principal);
    if (!l) {
      l = {
        principal,
        monthlyBudgetUsd: this.defaultMonthlyBudgetUsd,
        spentUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
        tasks: new Set(),
        acceptedTasks: new Set(),
      };
      this.ledgers.set(principal, l);
    }
    return l;
  }

  /** Would charging `costUsd` to `principal` be permitted? Pure check, no mutation. */
  check(principal: string, costUsd: number): BudgetCheck {
    const l = this.ledger(principal);
    const remaining = l.monthlyBudgetUsd - l.spentUsd;
    const projected = l.spentUsd + costUsd;
    if (projected <= l.monthlyBudgetUsd) {
      const tight = projected > l.monthlyBudgetUsd * 0.9;
      return {
        allowed: true,
        policy: tight ? "warn" : "allow",
        remainingUsd: round(remaining),
        projectedSpendUsd: round(projected),
        message: tight
          ? `within budget but >90% consumed ($${round(projected)}/$${l.monthlyBudgetUsd})`
          : "within budget",
      };
    }
    return {
      allowed: false,
      policy: "block",
      remainingUsd: round(remaining),
      projectedSpendUsd: round(projected),
      message: `would exceed monthly budget ($${round(projected)} > $${l.monthlyBudgetUsd})`,
    };
  }

  /** Commit an actual charge after a request has run. */
  charge(principal: string, taskId: string, costUsd: number, inputTokens: number, outputTokens: number): void {
    const l = this.ledger(principal);
    l.spentUsd = round(l.spentUsd + costUsd);
    l.inputTokens += inputTokens;
    l.outputTokens += outputTokens;
    l.tasks.add(taskId);
  }

  /** Record whether a task's output was ultimately accepted (merged/shipped). */
  recordOutcome(principal: string, taskId: string, accepted: boolean): void {
    const l = this.ledger(principal);
    l.tasks.add(taskId);
    if (accepted) l.acceptedTasks.add(taskId);
    else l.acceptedTasks.delete(taskId);
  }

  costPerAcceptedTask(principal: string): number | null {
    const l = this.ledger(principal);
    if (l.acceptedTasks.size === 0) return null;
    return round(l.spentUsd / l.acceptedTasks.size);
  }

  all(): Ledger[] {
    return [...this.ledgers.values()];
  }
}

function round(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}
