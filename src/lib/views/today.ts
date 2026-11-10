// The Today view's rows: what is waiting, read through the same query API every view
// uses. The counts in its head (cards due, captures to file) come from the waiting
// store; the lists here are the things a count alone cannot show — which tasks, which
// chapters, which claims.
import { api, type BlockHit } from "$lib/api";
import { loadClaimGraph } from "./claims";
import { fieldOfLower, byNote } from "./queryrows";
import { byPriority, localDate, placeTask, rowOf, type TaskRow } from "./tasks";

/** The chapter states that still want a retelling (the chapter type's `status` steps before `retold`). */
const TO_RETELL = new Set(["unread", "reading"]);

export interface TodayRows {
  /** The local day the rows were placed against. */
  day: string;
  overdue: TaskRow[];
  dueToday: TaskRow[];
  /** `#chapter` marker blocks not retold yet, one per chapter note. */
  chapters: BlockHit[];
  /** Claims (decisions among them) no evidence points at. */
  bareClaims: { hit: BlockHit; text: string }[];
}

export async function loadToday(): Promise<TodayRows> {
  const day = localDate();
  const [tasks, chapters, graph] = await Promise.all([
    api.queryBlocks({ kind: "task", limit: 5000 }),
    api.queryBlocks({ tag: "chapter", limit: 2000 }),
    loadClaimGraph(),
  ]);
  const rows = tasks.map((h) => rowOf(h));
  const phase = (r: TaskRow) => placeTask(r, day).phase;
  // Late first by how late, today's by priority: the order the Agenda's two groups use
  const overdue = rows.filter((r) => phase(r) === "overdue").sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "") || byNote(a.hit, b.hit));
  const dueToday = rows.filter((r) => phase(r) === "today").sort(byPriority((a, b) => byNote(a.hit, b.hit)));
  return {
    day,
    overdue,
    dueToday,
    // The tag filter also answers for a note that carries the tag anywhere: the marker is the block that carries it
    chapters: chapters
      .filter((h) => h.block.tags?.includes("chapter") && TO_RETELL.has((fieldOfLower(h, "status") ?? "").trim().toLowerCase()))
      .sort(byNote),
    bareClaims: graph.claims.filter((c) => c.evidence.length === 0).map((c) => ({ hit: c.claim, text: c.text })),
  };
}
