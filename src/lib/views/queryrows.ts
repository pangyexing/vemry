// The presentation half of a query block: how its hits are sorted and grouped. The
// query itself (kind, note, tag, field conditions…) goes to Rust; `group` and `sort`
// are display keys and stay in the frontend, so the agent's query_blocks tool never
// sees them and BlockQuery is unchanged. No CodeMirror, and no message catalog — the
// labels are passed in; the one thing read from i18n is the collator, because an
// ordering shown to the user has to follow the language it is shown in.
import type { BlockHit, BlockType, NoteHit } from "$lib/api";
import { compareNames } from "$lib/i18n/i18n.svelte";
import { stateField, stateIndex } from "$lib/fields";

export type GroupKey = { by: "note" } | { by: "kind" } | { by: "field"; key: string };
export type SortKey = { by: "note" } | { by: "kind" } | { by: "text" } | { by: "field"; key: string };
export interface SortSpec {
  key: SortKey;
  desc: boolean;
}

/** A field key as the parser accepts it: letters, digits, `_`, `-`; not all digits. */
const FIELD_KEY_RE = /^(?![\d]+$)[\p{L}\p{N}_-]+$/u;

/** `note` / `kind` / a field key → GroupKey; null when the value is not one of those. */
export function parseGroup(value: string): GroupKey | null {
  const v = value.trim();
  if (v === "note" || v === "kind") return { by: v };
  return FIELD_KEY_RE.test(v) ? { by: "field", key: v } : null;
}

/** `<note|kind|text|field key> [asc|desc]` → SortSpec; null when malformed. */
export function parseSort(value: string): SortSpec | null {
  const parts = value.trim().split(/\s+/);
  if (parts.length < 1 || parts.length > 2) return null;
  const [k, dir] = parts;
  let desc = false;
  if (dir !== undefined) {
    if (dir === "desc") desc = true;
    else if (dir !== "asc") return null;
  }
  if (k === "note" || k === "kind" || k === "text") return { key: { by: k }, desc };
  return FIELD_KEY_RE.test(k) ? { key: { by: "field", key: k }, desc } : null;
}

/** A block's first value of a field, the key already lowercased — for the loops that
 *  compare one key against every row, where lowercasing it per row is the whole cost. */
export function fieldOfLower(hit: BlockHit, lower: string): string | undefined {
  return hit.block.fields?.find((f) => f.key.toLowerCase() === lower)?.value;
}

/** Dates and numbers in their own order, everything else alphabetical. The board's
 *  column order and card order read the same rule. */
export function cmpValue(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (a !== "" && b !== "" && !Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return compareNames(a, b);
}

/** The source order: the note's path, then the block's byte position in it. The tie-break
 *  of every block ordering, so a requery never shuffles two rows that compare equal
 *  (tasks.ts's bySource is this one read off a TaskRow's hit). */
export const byNote = (a: BlockHit, b: BlockHit) => compareNames(a.note, b.note) || a.block.span.start - b.block.span.start;

/** The one `sort` convention, read by a query block's hits and by the board's cards: a row
 *  without the key's value goes last whichever the direction, and equal values keep `tie`'s
 *  order. `tie` is a comparator rather than a number so it runs only when it decides.
 *  `declared` — a state field's vocabulary (fields.ts's stateField) — replaces the value
 *  order with the declared one, case-insensitively. A value the vocabulary does not name
 *  sorts after every named one, and that rule, like the missing-last one, is settled
 *  before the direction is applied, so descending does not lift the unnamed values to the
 *  top; two unnamed values fall back to cmpValue, so the order is still total. */
export function cmpMissingLast<T>(
  a: T,
  b: T,
  va: string | undefined,
  vb: string | undefined,
  dir: number,
  tie: (a: T, b: T) => number,
  declared?: string[] | null,
): number {
  if (va === undefined || vb === undefined) return va === vb ? tie(a, b) : va === undefined ? 1 : -1;
  if (declared) {
    const ia = stateIndex(declared, va);
    const ib = stateIndex(declared, vb);
    if (ia < 0 !== ib < 0) return ia < 0 ? 1 : -1; // one named, one not: the unnamed goes last
    if (ia >= 0) return (ia - ib) * dir || tie(a, b);
  }
  return cmpValue(va, vb) * dir || tie(a, b);
}

/** A stable sort; the missing-value and tie-break rules are cmpMissingLast's. `declared`
 *  is the vocabulary when the sort key is a state field (the caller reads fields.ts's
 *  stateField: this module stays free of the types store). */
export function sortHits(hits: BlockHit[], spec: SortSpec, declared?: string[] | null): BlockHit[] {
  const k = spec.key;
  const dir = spec.desc ? -1 : 1;
  const lower = k.by === "field" ? k.key.toLowerCase() : "";
  const cmp = (a: BlockHit, b: BlockHit): number => {
    let c: number;
    if (k.by === "note") c = byNote(a, b);
    else if (k.by === "kind") c = compareNames(a.block.kind.type, b.block.kind.type);
    else if (k.by === "text") c = compareNames(a.block.content, b.block.content);
    else return cmpMissingLast(a, b, fieldOfLower(a, lower), fieldOfLower(b, lower), dir, byNote, declared);
    return c * dir || byNote(a, b);
  };
  return [...hits].sort(cmp);
}

export interface HitGroup {
  /** The stable identity (a path, a kind, a value); the "none" group's is empty. */
  key: string;
  title: string;
  hits: BlockHit[];
}

/** Groups in first-seen order of the (already sorted) hits; blocks without the
 *  field go under `noneTitle`, last. `kindLabel` names a kind group. Grouped by a
 *  state field (`declared` is its vocabulary), every declared value is a group in the
 *  declared order — an empty one included, so a board of the field always has the same
 *  columns — and a value outside the vocabulary follows them, before "none". */
export function groupHits(
  hits: BlockHit[],
  group: GroupKey,
  noneTitle: string,
  kindLabel: (kind: string) => string,
  declared?: string[] | null,
): HitGroup[] {
  const groups = new Map<string, HitGroup>();
  const none: BlockHit[] = [];
  const lower = group.by === "field" ? group.key.toLowerCase() : "";
  // A value's spelling in the group's title is the declared one, whatever case a block wrote
  const canonical = (v: string) => (declared ? (declared[stateIndex(declared, v)] ?? v) : v);
  if (group.by === "field" && declared) for (const v of declared) groups.set(v, { key: v, title: v, hits: [] });
  for (const h of hits) {
    let key: string | undefined;
    let title: string;
    if (group.by === "note") {
      key = h.note;
      title = h.note_title;
    } else if (group.by === "kind") {
      key = h.block.kind.type;
      title = kindLabel(key);
    } else {
      const v = fieldOfLower(h, lower);
      key = v === undefined ? undefined : canonical(v);
      title = key ?? "";
    }
    if (key === undefined) {
      none.push(h);
      continue;
    }
    let g = groups.get(key);
    if (!g) {
      g = { key, title, hits: [] };
      groups.set(key, g);
    }
    g.hits.push(h);
  }
  const out = [...groups.values()];
  if (none.length) out.push({ key: "", title: noneTitle, hits: none });
  return out;
}

// ---- Note-level table presentation (`from: notes`) ----

export type NoteGroupKey = { by: "folder" } | { by: "tags" } | { by: "field"; key: string };
export type NoteSortKey = { by: "title" } | { by: "folder" } | { by: "created" } | { by: "modified" } | { by: "field"; key: string };
export interface NoteSortSpec {
  key: NoteSortKey;
  desc: boolean;
}

export interface NoteHitGroup {
  key: string;
  title: string;
  /** Non-empty when grouped by a field/tag value (used when creating a new entry inside the group). */
  value?: string;
  hits: NoteHit[];
}

export function isValidFieldKey(v: string): boolean {
  return FIELD_KEY_RE.test(v.trim());
}

export function parseNoteGroup(value: string): NoteGroupKey | null {
  const v = value.trim();
  const lower = v.toLowerCase();
  if (lower === "folder") return { by: "folder" };
  if (lower === "tags") return { by: "tags" };
  return FIELD_KEY_RE.test(v) ? { by: "field", key: v } : null;
}

export function parseNoteSort(value: string): NoteSortSpec | null {
  const parts = value.trim().split(/\s+/);
  if (parts.length < 1 || parts.length > 2) return null;
  const [k, dir] = parts;
  let desc = false;
  if (dir !== undefined) {
    if (dir === "desc") desc = true;
    else if (dir !== "asc") return null;
  }
  const lower = k.toLowerCase();
  if (lower === "title" || lower === "folder" || lower === "created" || lower === "modified") {
    return { key: { by: lower }, desc };
  }
  return FIELD_KEY_RE.test(k) ? { key: { by: "field", key: k }, desc } : null;
}

/** Parse `columns:` — accepts `a, b, c` or `[a, b, c]`. Rejects invalid keys. */
export function parseColumns(value: string): string[] | null {
  let inner = value.trim();
  if (inner.startsWith("[") && inner.endsWith("]")) inner = inner.slice(1, -1).trim();
  if (!inner) return [];
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const raw of inner.split(",")) {
    const k = raw.trim().replace(/^["']|["']$/g, "").trim();
    if (!k) continue;
    if (!FIELD_KEY_RE.test(k)) return null;
    const lower = k.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    cols.push(k);
  }
  return cols;
}

/** Read one column's values off a `NoteHit` (`tags`, `folder`, `created`, `modified`, `source`, or any frontmatter field). */
export function noteFieldValues(hit: NoteHit, key: string): { values: string[]; list: boolean } {
  const lower = key.toLowerCase();
  if (lower === "tags") return { values: hit.tags, list: true };
  if (lower === "folder") return { values: hit.folder ? [hit.folder] : [], list: false };
  if (lower === "created") return { values: hit.created ? [hit.created] : [], list: false };
  if (lower === "modified") {
    if (!hit.mtime_ms) return { values: [], list: false };
    const d = new Date(hit.mtime_ms);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { values: [iso], list: false };
  }
  const f = hit.fields.find((x) => x.key.toLowerCase() === lower);
  if (f) return { values: f.values, list: f.list };
  if (lower === "source" && hit.source) return { values: [hit.source], list: false };
  return { values: [], list: false };
}

/** Preferred ordering when auto-discovering columns for a note table whose fence omits `columns:`. */
const PREFERRED_COLS = ["authors", "year", "venue", "domain", "topics", "methods", "takeaway", "status", "tags", "created", "source"];

/** Keys that commonly hold multi-tag lists even before a row carries a YAML sequence. */
const MULTI_HINTS = new Set(["tags", "topics", "methods", "themes", "keywords", "categories", "labels"]);

/** Should this column edit and display as multi-tag chips by default? */
export function isMultiColumn(hits: NoteHit[], key: string): boolean {
  const lower = key.toLowerCase();
  if (MULTI_HINTS.has(lower)) return true;
  return hits.some((h) => {
    const v = noteFieldValues(h, key);
    return v.list || v.values.length > 1;
  });
}

/** Auto-pick up to `max` columns from the notes' own frontmatter when `columns:` is omitted. */
export function inferColumns(hits: NoteHit[], max = 5): string[] {
  const counts = new Map<string, { key: string; count: number }>();
  const bump = (key: string) => {
    const lower = key.toLowerCase();
    if (lower === "title" || lower === "aliases" || lower === "private" || lower === "vemry" || lower === "lang") return;
    const prev = counts.get(lower);
    if (prev) prev.count++;
    else counts.set(lower, { key, count: 1 });
  };
  for (const h of hits) {
    if (h.tags.length) bump("tags");
    for (const f of h.fields) {
      if (f.values.length) bump(f.key);
    }
  }
  if (!counts.size) return ["tags", "created"];
  const rank = (k: string) => {
    const i = PREFERRED_COLS.indexOf(k.toLowerCase());
    return i < 0 ? 999 : i;
  };
  return [...counts.values()]
    .sort((a, b) => rank(a.key) - rank(b.key) || b.count - a.count || compareNames(a.key, b.key))
    .slice(0, max)
    .map((x) => x.key);
}

/** All column keys present across `hits` plus currently visible `columns`, deduplicated. */
export function discoverNoteKeys(hits: NoteHit[], current: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (k: string) => {
    const lower = k.toLowerCase();
    if (lower === "title" || lower === "aliases" || lower === "private" || lower === "vemry") return;
    if (seen.has(lower)) return;
    seen.add(lower);
    out.push(k);
  };
  for (const k of current) push(k);
  for (const h of hits) {
    for (const f of h.fields) push(f.key);
  }
  for (const builtin of ["tags", "status", "topics", "methods", "authors", "year", "takeaway", "created", "source", "folder"]) {
    if (hits.some((h) => noteFieldValues(h, builtin).values.length > 0)) push(builtin);
  }
  return out;
}

const byNoteTitle = (a: NoteHit, b: NoteHit) => compareNames(a.title, b.title) || compareNames(a.id, b.id);

export function sortNotes(hits: NoteHit[], spec: NoteSortSpec, declared?: string[] | null): NoteHit[] {
  const k = spec.key;
  const dir = spec.desc ? -1 : 1;
  return [...hits].sort((a, b) => {
    if (k.by === "title") return byNoteTitle(a, b) * dir;
    if (k.by === "folder") return cmpMissingLast(a, b, a.folder || undefined, b.folder || undefined, dir, byNoteTitle);
    if (k.by === "modified") return (a.mtime_ms - b.mtime_ms) * dir || byNoteTitle(a, b);
    const keyName = k.by === "created" ? "created" : k.key;
    const va = noteFieldValues(a, keyName).values[0];
    const vb = noteFieldValues(b, keyName).values[0];
    return cmpMissingLast(a, b, va, vb, dir, byNoteTitle, declared);
  });
}

/** Group notes by folder, tags, or any frontmatter field. Multi-value fields (e.g.
 *  `topics: [memory, sleep]`) place a note into every group its values name. State
 *  fields keep their declared step order (empty groups included). */
export function groupNotes(
  hits: NoteHit[],
  group: NoteGroupKey,
  noneTitle: string,
  declared?: string[] | null,
): NoteHitGroup[] {
  const groups = new Map<string, NoteHitGroup>();
  const none: NoteHit[] = [];
  const canonical = (v: string) => (declared ? (declared[stateIndex(declared, v)] ?? v) : v);
  if (group.by === "field" && declared) {
    for (const v of declared) groups.set(v.toLowerCase(), { key: v, title: v, value: v, hits: [] });
  }
  for (const h of hits) {
    if (group.by === "folder") {
      if (!h.folder) {
        none.push(h);
        continue;
      }
      const k = h.folder.toLowerCase();
      let g = groups.get(k);
      if (!g) {
        g = { key: h.folder, title: h.folder, hits: [] };
        groups.set(k, g);
      }
      g.hits.push(h);
      continue;
    }
    const vals = noteFieldValues(h, group.by === "tags" ? "tags" : group.key).values;
    if (!vals.length) {
      none.push(h);
      continue;
    }
    const placedHere = new Set<string>();
    for (const raw of vals) {
      const label = canonical(raw);
      const mapKey = label.toLowerCase();
      if (placedHere.has(mapKey)) continue;
      placedHere.add(mapKey);
      let g = groups.get(mapKey);
      if (!g) {
        g = { key: label, title: label, value: label, hits: [] };
        groups.set(mapKey, g);
      }
      g.hits.push(h);
    }
  }
  const out = [...groups.values()];
  if (none.length) out.push({ key: "", title: noneTitle, hits: none });
  return out;
}

const SOURCE_FOLDER_HINTS = new Set(["references", "clips", "papers", "sources"]);

/** Pick the single most fitting block type for a note table's field `key` when multiple
 *  enabled types declare the same key (e.g. `hypothesis`, `question`, and `source` all
 *  declare `status`). Scores first by values already present on `hits`, then by how many
 *  of the table's visible `columns` match that type's declared fields (plus folder hint). */
function pickNoteFieldType(
  types: BlockType[],
  key: string,
  hits: NoteHit[],
  folder?: string | null,
  columns: string[] = [],
  stateOnly = false,
): BlockType | null {
  const lower = key.toLowerCase();
  const candidates = types.filter((ty) =>
    ty.fields.some((f) => f.key.toLowerCase() === lower && (!stateOnly || (f.type === "state" && (f.values?.length ?? 0) >= 2))),
  );
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];

  const colSet = new Set(columns.map((c) => c.toLowerCase()));
  const rootFolder = (folder ?? "").replace(/^\/+|\/+$/g, "").split("/")[0].toLowerCase();

  let best = candidates[0];
  let bestScore = -1;
  for (const ty of candidates) {
    const spec = ty.fields.find((f) => f.key.toLowerCase() === lower)!;
    const vocab = new Set((spec.values ?? []).map((v) => v.toLowerCase()));
    let valueHits = 0;
    for (const h of hits) {
      for (const v of noteFieldValues(h, key).values) {
        if (vocab.has(v.toLowerCase())) valueHits++;
      }
    }
    let colOverlap = 0;
    for (const f of ty.fields) {
      if (colSet.has(f.key.toLowerCase())) colOverlap++;
    }
    const folderBonus = ty.name.toLowerCase() === "source" && SOURCE_FOLDER_HINTS.has(rootFolder) ? 3 : 0;
    const score = valueHits * 100 + colOverlap * 10 + folderBonus;
    if (score > bestScore) {
      bestScore = score;
      best = ty;
    }
  }
  return best;
}

/** Ordered state vocabulary for a note table column: avoids merging unrelated types'
 *  steps (such as hypothesis's `validated`/`refuted`) into a source table's `status`. */
export function noteStateVocab(
  types: BlockType[],
  key: string,
  hits: NoteHit[],
  folder?: string | null,
  columns: string[] = [],
): string[] | null {
  const ty = pickNoteFieldType(types, key, hits, folder, columns, true);
  if (!ty) return stateField(types, key);
  const spec = ty.fields.find((f) => f.key.toLowerCase() === key.toLowerCase() && f.type === "state");
  return spec?.values && spec.values.length >= 2 ? spec.values : null;
}

/** Default value for a column when creating a new row inside a note table. */
export function noteFieldDefault(
  types: BlockType[],
  key: string,
  hits: NoteHit[],
  folder?: string | null,
  columns: string[] = [],
): string | null {
  const ty = pickNoteFieldType(types, key, hits, folder, columns, false);
  if (!ty) return null;
  const spec = ty.fields.find((f) => f.key.toLowerCase() === key.toLowerCase() && f.default);
  return spec?.default ?? null;
}

/** Progress summary over the first state column present in `columns` (for the head bar). */
export function noteStateSummary(
  hits: NoteHit[],
  columns: string[],
  types: BlockType[],
  folder?: string | null,
): { key: string; values: string[]; counts: number[]; total: number } | null {
  for (const col of columns) {
    const vocab = noteStateVocab(types, col, hits, folder, columns);
    if (!vocab) continue;
    const counts = vocab.map(() => 0);
    let total = 0;
    for (const h of hits) {
      const v = noteFieldValues(h, col).values[0];
      if (!v) continue;
      const idx = stateIndex(vocab, v);
      if (idx >= 0) {
        counts[idx]++;
        total++;
      }
    }
    if (total > 0) return { key: col, values: vocab, counts, total };
  }
  return null;
}

export interface QuerySourcePatch {
  group?: string | null;
  sort?: string | null;
  columns?: string[] | null;
  view?: "table" | "list" | null;
}

/** Update selected flat keys inside a `vemry-query` fence body while preserving every
 *  other line, comment, and ordering. `null` removes the key; `undefined` leaves it untouched. */
export function rewriteQuerySource(src: string, patch: QuerySourcePatch): string {
  const updates = new Map<string, string | null>();
  if (patch.view !== undefined) updates.set("view", patch.view);
  if (patch.columns !== undefined) updates.set("columns", patch.columns ? patch.columns.join(", ") : null);
  if (patch.group !== undefined) updates.set("group", patch.group);
  if (patch.sort !== undefined) updates.set("sort", patch.sort);

  const rawLines = src === "" ? [] : src.split("\n");
  const out: string[] = [];
  const written = new Set<string>();

  for (const line of rawLines) {
    const m = /^\s*([A-Za-z_]+)\s*:/.exec(line);
    if (m && updates.has(m[1])) {
      const key = m[1];
      const next = updates.get(key)!;
      if (next !== null && !written.has(key)) {
        out.push(`${key}: ${next}`);
        written.add(key);
      }
      continue;
    }
    out.push(line);
  }
  // Keep a clean canonical tail order for newly added keys
  for (const key of ["view", "columns", "group", "sort"]) {
    if (!updates.has(key) || written.has(key)) continue;
    const next = updates.get(key)!;
    if (next !== null) out.push(`${key}: ${next}`);
  }
  return out.join("\n");
}
