/**
 * Offline-first collaborative todo list — a runnable tour of the sync engine.
 *
 * Story: Alice (laptop) and Bob (phone) share a grocery list and a spending
 * budget. They go offline, edit independently — including a genuine conflict on
 * the same field and a concurrent add-vs-remove — then reconnect and converge.
 * Finally Carol's tablet, offline the entire time, joins and catches up.
 *
 * Run with:  npm run demo
 */
import { Replica } from "../replica.js";
import { Network } from "../transport.js";
import type { DocState } from "../state.js";

// A shared, manually-advanced wall clock so the run is deterministic and we can
// control which concurrent edit is "later" (and therefore wins under LWW).
let wall = 1_700_000_000_000;
const clock = () => wall;
const tick = (ms = 1000) => {
  wall += ms;
};

// ---- Tiny helpers to model todos on top of the CRDTs ---------------------
// Membership lives in the OR-Set; each todo's fields live in the LWW-Map under
// namespaced keys. This is exactly how a real local-first app layers a data
// model over generic CRDTs.
const titleKey = (id: string) => `todo:${id}:title`;
const doneKey = (id: string) => `todo:${id}:done`;

function addTodo(r: Replica, id: string, title: string): void {
  r.add(id);
  r.set(titleKey(id), title);
  r.set(doneKey(id), false);
}

function renderList(r: Replica): string {
  const s: DocState = r.state;
  const rows = s
    .orValues()
    .map((id) => {
      const done = s.lwwGet(doneKey(id)) === true;
      const title = s.lwwGet(titleKey(id)) ?? "(untitled)";
      return `      [${done ? "x" : " "}] ${title}`;
    });
  return rows.length ? rows.join("\n") : "      (empty)";
}

function show(label: string, ...replicas: Replica[]): void {
  console.log(`\n${label}`);
  for (const r of replicas) {
    console.log(`  ${r.id}  (budget=${r.state.counter("budget")}, ops=${r.opCount})`);
    console.log(renderList(r));
  }
}

// ---- The scenario --------------------------------------------------------
function main(): void {
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);
  const net = new Network().add(alice, bob);

  console.log("=".repeat(64));
  console.log(" crdt-sync-engine — offline-first collaborative todo demo");
  console.log("=".repeat(64));

  // 1) Both online: Alice creates the list, they sync.
  tick();
  addTodo(alice, "milk", "Buy milk");
  alice.increment("budget", 300);
  net.converge();
  show("① Online — Alice created the list, Bob synced:", alice, bob);

  // 2) Partition: the phone goes offline.
  net.partition("alice", "bob");
  console.log("\n── network partition: Alice and Bob are now offline ──");

  // 3a) Alice (offline) keeps working.
  tick();
  addTodo(alice, "eggs", "Buy eggs");
  alice.set(doneKey("milk"), true); // marks milk done
  alice.increment("budget", 120);
  alice.remove("milk"); // Alice decides to drop milk entirely

  // 3b) Bob (offline) works concurrently.
  tick();
  addTodo(bob, "bread", "Buy bread");
  bob.set(titleKey("milk"), "Buy oat milk"); // concurrent edit to the SAME field
  bob.add("milk"); // Bob concurrently re-adds milk (add-wins vs Alice's remove)
  bob.increment("budget", 45);

  show("② Diverged during the partition (states differ):", alice, bob);

  // 4) Heal the partition and let anti-entropy run.
  net.heal("alice", "bob");
  const delivered = net.converge();
  console.log(`\n── partition healed: ${delivered} ops exchanged, converging ──`);
  show("③ Converged — identical on both replicas:", alice, bob);

  // 5) A brand-new replica that was offline the whole time catches up.
  const carol = new Replica("carol", clock);
  net.add(carol);
  net.converge();
  show("④ Carol's tablet joins late and catches up from scratch:", carol);

  // ---- Assertions: everyone agrees ----
  const fps = [alice, bob, carol].map((r) => r.state.fingerprint());
  const converged = fps.every((f) => f === fps[0]);
  const conflictWinner = alice.state.lwwGet(titleKey("milk"));
  const budget = alice.state.counter("budget");

  console.log("\n" + "-".repeat(64));
  console.log(`LWW conflict on milk's title resolved to: "${conflictWinner}"`);
  console.log("  (Bob's edit had the later HLC timestamp, so it wins everywhere.)");
  console.log(`Add-wins: 'milk' survives because Bob's concurrent re-add`);
  console.log(`  was not observed by Alice's remove -> present: ${alice.state.orHas("milk")}`);
  console.log(`PN-counter budget = ${budget}  (300 + 120 + 45, no lost updates)`);
  console.log("-".repeat(64));
  console.log(converged ? "\n✅ All replicas converged to identical state." : "\n❌ Divergence detected!");

  if (!converged) process.exitCode = 1;
}

main();
