// The ```vemry-query block: a declarative dynamic projection embedded in a note's
// body, and a safe subset of the query language (no nesting, no evaluated
// expressions, no writing to disk or reaching the network).
// Supports both block queries (default, `from: blocks`) and note-level table
// projections (`from: notes`, defaulting to `view: table` with aligned columns,
// multi-value grouping, inline frontmatter editing, and inline entry creation).
// With the cursor outside the block the whole fence renders as a live query widget
// (the same block-level replace semantics as table.ts, which has to come from a
// StateField). An index update triggers a requery through the queryRefresh effect
// — sharing the refresh signal (indexVersion) with the projection views — inside
// the mounted widget: the rows on screen stay until the new answer is in, and an
// unchanged answer changes nothing (blockwidget.ts, the live half).
// In any standard Markdown renderer it degrades to an ordinary code block, with zero
// lock-in.
import { t } from "$lib/i18n/i18n.svelte";
import { isImeKeydown } from "$lib/ime";
import { selectingIn } from "$lib/views/select";
import { blockRoot, liveRefresh, queryRefresh, recordHeight, selectableIsland, swapInPlace, unwatchLive, watchLive } from "./blockwidget";
import { cliptip, dropTipsIn } from "$lib/cliptip";
import { syntaxTree } from "@codemirror/language";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { type EditorState, type Extension, StateField } from "@codemirror/state";
import type { BlockHit, BlockQuery, BlockType, FrontmatterValue, NoteHit, NoteQuery, TaskState } from "$lib/api";
import { fencedCodeText } from "./fenced";
import { selectionTouches } from "./reveal";
import { foldRangesOf, insideFold } from "./table";
import { dateFieldLabel, dateIconSvg, dueLabel, localDate, nextTaskState, taskToggleTitle } from "$lib/views/tasks";
import { declaredField, stateField, stateIndex } from "$lib/fields";
import { dateChip, fieldChip, stateGlyph, stateGlyphSvg, stateTone, tagChip } from "$lib/chips";
import { domainOf } from "$lib/markdown";
import { type BlockRow, blockRowOf, rowStep, stateSummary } from "$lib/views/blockrow";
import {
  type GroupKey,
  type NoteGroupKey,
  type NoteSortSpec,
  type QuerySourcePatch,
  type SortSpec,
  discoverNoteKeys,
  groupHits,
  groupNotes,
  inferColumns,
  isMultiColumn,
  noteFieldDefault,
  noteFieldValues,
  noteStateSummary,
  noteStateVocab,
  parseColumns,
  parseGroup,
  parseNoteGroup,
  parseNoteSort,
  parseSort,
  rewriteQuerySource,
  sortHits,
  sortNotes,
} from "$lib/views/queryrows";

/** Where a row's chip was clicked, for the menu the host raises. */
export interface RowChipClick {
  hit: BlockHit;
  key: string;
  value: string;
  at: { x: number; y: number };
}

/** Where a note table cell was clicked, for the frontmatter editor the host raises. */
export interface NoteCellClick {
  hit: NoteHit;
  key: string;
  values: string[];
  multi: boolean;
  suggestions: string[];
  /** Scoped state vocabulary for this column when it is a state field. */
  stateVocab: string[] | null;
  at: { x: number; y: number };
}

/** A note table toolbar popover (Group / Columns / + Add column). */
export interface TableMenuClick {
  kind: "group" | "columns" | "add-column";
  currentGroup: string | null;
  columns: string[];
  availableKeys: string[];
  at: { x: number; y: number };
  apply: (patch: QuerySourcePatch) => void;
}

/** Parameters for creating a new note directly from a note table's "+ New entry" bar. */
export interface NoteTableCreateSpec {
  title: string;
  folder: string | null;
  fields: [string, FrontmatterValue][];
  openAfter: boolean;
}

/** Context handed to the research panel when the user clicks "Fill with AI" on a note table. */
export interface AutoFillSpec {
  folder: string | null;
  columns: string[];
}

export interface QueryHost {
  runQuery(q: BlockQuery): Promise<BlockHit[]>;
  runNoteQuery?(q: NoteQuery): Promise<NoteHit[]>;
  /** Jump to a row's block (its byte offset in the note), or to the note when the host cannot land on a block. */
  openNote(path: string, byteStart?: number, content?: string): void;
  /** Open an external http(s) URL (for a `source` column link). */
  openUrl?(url: string): void;
  /** The enabled block types: what makes a field a state field (fields.ts's stateField).
   *  Absent, every field is a plain chip. */
  blockTypes?: () => BlockType[];
  /** A click on a row's field chip: the host raises the value menu and writes the pick
   *  back to the block's note. Absent, the chips are labels. */
  onRowChip?: (click: RowChipClick) => void;
  /** A click on a task row's state glyph: flip the checkbox on disk (⌥ for "in
   *  progress", as the editor's own checkbox). Absent, the glyph is a label. */
  onRowState?: (hit: BlockHit, state: TaskState) => void;
  /** A click on an editable cell of a note table: the host raises the cell editor and writes frontmatter. */
  onNoteCell?: (click: NoteCellClick) => void;
  /** A click on Group / Columns / + Add column in a note table toolbar. */
  onTableMenu?: (click: TableMenuClick) => void;
  /** Inline "+ New entry" submission in a note table. */
  onCreateNoteEntry?: (spec: NoteTableCreateSpec) => Promise<void>;
  /** Launch the catalog-sources method in the research panel for this table's folder and columns. */
  onAutoFillSources?: (spec: AutoFillSpec) => void;
}

/** An index version change → every query block and embed re-reads in place (defined with the live widgets in blockwidget.ts) */
export { queryRefresh };

// The types come from api.ts's BlockQuery mirror: when the Rust side adds a kind or a state, tsc catches the drift
const KINDS: NonNullable<BlockQuery["kind"]>[] = ["paragraph", "heading", "list_item", "task", "claim", "evidence", "code_block", "private"];
const STATES: NonNullable<BlockQuery["task_state"]>[] = ["todo", "doing", "done", "cancelled"];
const FIELDS = "from/folder/view/columns/kind/note/tag/text/task_state/due_before/field/limit/group/sort";
// Mirrors vemry-core's parse_field_filter grammar for a localized error only; Rust is the authority
const FIELD_FLAT_RE = /^(?!\d+(?![\p{L}\p{N}_-]))[\p{L}\p{N}_-]+\s*(?:(?:!=|=|<|>|~)\s*\S.*)?$/u;
const READONLY_NOTE_COLS = new Set(["folder", "modified"]);

/** What a fence parses to: the query for Rust, and the presentation keys the widget applies itself. */
export interface ParsedQuery {
  from: "blocks" | "notes";
  view: "list" | "table";
  query?: BlockQuery;
  noteQuery?: NoteQuery;
  columns?: string[];
  error?: string;
  group?: GroupKey;
  sort?: SortSpec;
  noteGroup?: NoteGroupKey;
  noteSort?: NoteSortSpec;
}

/** Flat `key: value` lines → BlockQuery or NoteQuery + presentation keys, validated field by field. */
export function parseQuerySource(src: string): ParsedQuery {
  let from: "blocks" | "notes" = "blocks";
  let viewExplicit: "list" | "table" | undefined;
  let columns: string[] | undefined;
  let groupRaw: string | undefined;
  let sortRaw: string | undefined;
  let blockOnlyUsed: string | undefined;

  const q: BlockQuery = {};
  const nq: NoteQuery = {};
  const err = (msg: string): ParsedQuery => ({ from, view: "list", error: msg });

  for (const rawLine of src.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(line);
    if (!m) return err(t("queryBlock.cannotParse", { line }));
    const key = m[1];
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    } else {
      // An unquoted value: under YAML rules a trailing ` # …` is a comment, not part of the value
      value = value.replace(/\s+#.*$/, "");
    }
    switch (key) {
      case "from":
        if (value !== "blocks" && value !== "notes") return err(t("queryBlock.fromMustBe"));
        from = value;
        break;
      case "view":
        if (value !== "list" && value !== "table") return err(t("queryBlock.viewMustBe"));
        viewExplicit = value;
        break;
      case "columns": {
        const parsedCols = parseColumns(value);
        if (!parsedCols) return err(t("queryBlock.columnsFormat"));
        columns = parsedCols;
        break;
      }
      case "folder":
        if (!value) return err(t("queryBlock.fieldEmpty", { key }));
        q.folder = value;
        nq.folder = value;
        break;
      case "kind":
        if (!(KINDS as string[]).includes(value)) return err(t("queryBlock.kindMustBe", { list: KINDS.join("/") }));
        q.kind = value as BlockQuery["kind"];
        blockOnlyUsed ??= key;
        break;
      case "task_state":
        if (!(STATES as string[]).includes(value)) return err(t("queryBlock.stateMustBe", { list: STATES.join("/") }));
        q.task_state = value as BlockQuery["task_state"];
        blockOnlyUsed ??= key;
        break;
      case "note":
        if (!value) return err(t("queryBlock.fieldEmpty", { key }));
        q.note = value;
        blockOnlyUsed ??= key;
        break;
      case "text":
        if (!value) return err(t("queryBlock.fieldEmpty", { key }));
        q.text = value;
        nq.text = value;
        break;
      case "tag":
        if (!value) return err(t("queryBlock.tagEmpty"));
        q.tag = value.replace(/^#/, "");
        nq.tag = q.tag;
        break;
      case "due_before":
        if (value === "today") {
          q.due_before = localDate();
          blockOnlyUsed ??= key;
          break;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value.normalize("NFKC"))) return err(t("queryBlock.dueBeforeFormat"));
        q.due_before = value.normalize("NFKC");
        blockOnlyUsed ??= key;
        break;
      case "field": {
        if (!FIELD_FLAT_RE.test(value)) return err(t("queryBlock.fieldFormat"));
        const prev = q.field == null ? [] : Array.isArray(q.field) ? q.field : [q.field];
        q.field = [...prev, value];
        nq.field = q.field;
        break;
      }
      case "limit": {
        const n = Number(value);
        if (!Number.isInteger(n) || n <= 0) return err(t("queryBlock.limitPositive"));
        q.limit = n;
        nq.limit = n;
        break;
      }
      case "group":
        groupRaw = value;
        break;
      case "sort":
        sortRaw = value;
        break;
      default:
        return err(t("queryBlock.unknownField", { key, fields: FIELDS }));
    }
  }

  const view: "list" | "table" = viewExplicit ?? (from === "notes" ? "table" : "list");
  if (from === "notes") {
    if (blockOnlyUsed) return err(t("queryBlock.blockOnlyKey", { key: blockOnlyUsed }));
    let noteGroup: NoteGroupKey | undefined;
    let noteSort: NoteSortSpec | undefined;
    if (groupRaw !== undefined) {
      const g = parseNoteGroup(groupRaw);
      if (!g) return err(t("queryBlock.groupFormat"));
      noteGroup = g;
    }
    if (sortRaw !== undefined) {
      const s = parseNoteSort(sortRaw);
      if (!s) return err(t("queryBlock.sortFormat"));
      noteSort = s;
    }
    return { from: "notes", view, noteQuery: nq, columns, noteGroup, noteSort };
  }

  let group: GroupKey | undefined;
  let sort: SortSpec | undefined;
  if (groupRaw !== undefined) {
    const g = parseGroup(groupRaw);
    if (!g) return err(t("queryBlock.groupFormat"));
    group = g;
  }
  if (sortRaw !== undefined) {
    const s = parseSort(sortRaw);
    if (!s) return err(t("queryBlock.sortFormat"));
    sort = s;
  }
  return { from: "blocks", view, query: q, columns, group, sort };
}

/** A block kind's name for a group header. */
function kindLabel(kind: string): string {
  return (KINDS as string[]).includes(kind) ? t(`queryBlock.kind.${kind as (typeof KINDS)[number]}`) : kind;
}

/** A stopped mousedown, for the row's controls (the checkbox, the chips, the note's
 *  name, toolbar buttons): the press must not move the editor's selection (which would
 *  reveal the fence's source and replace this widget under the pointer), nor start a
 *  text selection. */
function onPress(el: HTMLElement, handler: (e: MouseEvent) => void) {
  el.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    handler(e);
  });
}

/** Locate the FencedCode node whose widget owns `root`, rewrite selected query keys in
 *  place, and dispatch one editor transaction (participates in ⌘Z undo without moving
 *  the cursor into the fence). */
function patchFence(view: EditorView, root: HTMLElement, patch: QuerySourcePatch): boolean {
  let pos: number;
  try {
    pos = view.posAtDOM(root);
  } catch {
    return false;
  }
  let found: { from: number; to: number } | null = null;
  syntaxTree(view.state).iterate({
    from: Math.max(0, pos - 2),
    to: Math.min(view.state.doc.length, pos + 2),
    enter(node) {
      if (node.name !== "FencedCode") return;
      const firstLine = view.state.doc.lineAt(node.from);
      if (!HEAD_RE.test(firstLine.text)) return false;
      found = { from: node.from, to: node.to };
      return false;
    },
  });
  if (!found) return false;
  const { from, to } = found as { from: number; to: number };
  const doc = view.state.doc;
  const openLine = doc.lineAt(from);
  const closeLine = doc.lineAt(Math.min(to, doc.length));
  if (closeLine.number <= openLine.number) return false;
  const emptyBody = closeLine.number === openLine.number + 1;
  const bodyFrom = openLine.to + 1;
  const bodyTo = emptyBody ? bodyFrom : closeLine.from - 1;
  const curBody = emptyBody ? "" : doc.sliceString(bodyFrom, bodyTo);
  const nextBody = rewriteQuerySource(curBody, patch);
  if (!emptyBody && nextBody === curBody) return true;
  view.dispatch({
    changes: emptyBody
      ? { from: closeLine.from, to: closeLine.from, insert: `${nextBody}\n` }
      : { from: bodyFrom, to: bodyTo, insert: nextBody },
    userEvent: "input.query",
  });
  return true;
}

/** Reveal the fence's raw query text for manual editing by placing the caret inside it. */
function revealFenceSource(view: EditorView, root: HTMLElement) {
  let pos: number;
  try {
    pos = view.posAtDOM(root);
  } catch {
    return;
  }
  const line = view.state.doc.lineAt(pos);
  const anchor = Math.min(view.state.doc.length, line.to + 1);
  view.dispatch({ selection: { anchor } });
  view.focus();
}

/** Collect every value seen in `hits` for column `key`, frequency-ordered. */
function columnValuesIn(hits: NoteHit[], key: string): string[] {
  const counts = new Map<string, { label: string; n: number }>();
  for (const h of hits) {
    for (const v of noteFieldValues(h, key).values) {
      const k = v.toLowerCase();
      const prev = counts.get(k);
      if (prev) prev.n++;
      else counts.set(k, { label: v, n: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((x) => x.label);
}

/** Build initial frontmatter fields for a new row created from a note table:
 *  title, query's tag / equality filters, active group value (when created inside a
 *  group), and any declared field defaults from `.vemry/types/`. */
function initialEntryFields(
  title: string,
  parsed: ParsedQuery,
  columns: string[],
  hits: NoteHit[],
  types: BlockType[],
  groupVal?: { key: string; value: string },
): [string, FrontmatterValue][] {
  const map = new Map<string, { key: string; value: FrontmatterValue }>();
  const set = (key: string, value: FrontmatterValue) => map.set(key.toLowerCase(), { key, value });
  set("title", title);
  const nq = parsed.noteQuery;
  if (nq?.tag) set("tags", [nq.tag]);
  const rawFields = nq?.field == null ? [] : Array.isArray(nq.field) ? nq.field : [nq.field];
  for (const f of rawFields) {
    if (typeof f === "string") {
      const m = /^([\p{L}\p{N}_-]+)\s*=\s*(.+)$/u.exec(f.trim());
      if (m) {
        const k = m[1];
        const v = m[2].trim().replace(/^["']|["']$/g, "");
        if (v && k.toLowerCase() !== "folder") {
          set(k, isMultiColumn(hits, k) ? [v] : v);
        }
      }
    } else if (f.op === "eq" && f.value) {
      set(f.key, isMultiColumn(hits, f.key) ? [f.value] : f.value);
    }
  }
  if (groupVal && groupVal.key.toLowerCase() !== "folder") {
    const k = groupVal.key;
    const existing = map.get(k.toLowerCase());
    if (isMultiColumn(hits, k) || k.toLowerCase() === "tags") {
      const prev = existing ? (Array.isArray(existing.value) ? existing.value : [existing.value]) : [];
      if (!prev.some((x) => x.toLowerCase() === groupVal.value.toLowerCase())) {
        set(k, [...prev, groupVal.value]);
      }
    } else {
      set(k, groupVal.value);
    }
  }
  // Apply declared defaults (e.g. `status: unread` from source.md) for columns not yet populated
  for (const col of columns) {
    const lower = col.toLowerCase();
    if (map.has(lower) || READONLY_NOTE_COLS.has(lower)) continue;
    const def = noteFieldDefault(types, col, hits, nq?.folder, columns);
    if (def) set(col, def);
  }
  return [...map.values()].map(({ key, value }) => [key, value]);
}

// Keyed by the fence's text: a query's answer depends on nothing else (it is not
// relative to the note it sits in), so the same block in two notes is the same view.
/** The last measured height, so a remount (a tab switched back, the block scrolled
 *  into view again, the cursor leaving the fence) starts at its size, not at 80px. */
const heights = new Map<string, number>();
/** The groups the reader opened or closed, by title: kept across refreshes and remounts
 *  (a refresh used to open every group the reader had closed). */
const groupOpen = new Map<string, Map<string, boolean>>();
/** Last note-query results keyed by the query filter alone (not group/sort/columns),
 *  so clicking Sort, Group or Columns re-renders the table synchronously on frame 0
 *  without flashing "Querying…", while a fresh query still runs in the background. */
const lastNoteHits = new Map<string, NoteHit[]>();

/** Invalidated with the editor's other caches when the vault changes. */
export function clearQueryCaches() {
  heights.clear();
  groupOpen.clear();
  lastNoteHits.clear();
}

const SPARKLE_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 9.4 6.1 13.3 7.5 9.4 8.9 8 12.8 6.6 8.9 2.7 7.5 6.6 6.1Z"/></svg>';

class QueryWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly host: QueryHost,
    /** The index version the editor last announced, read at mount. */
    readonly versionOf: (state: EditorState) => number,
  ) {
    super();
  }
  // Not the index version: a refresh re-runs the query inside the mounted widget
  // (watchLive), and a widget rebuilt per version collapsed to "querying…" and grew back
  eq(other: QueryWidget) {
    return other.src === this.src;
  }
  get estimatedHeight() {
    return heights.get(this.src) ?? 80;
  }
  ignoreEvent() {
    return true;
  }
  destroy(dom: HTMLElement) {
    unwatchLive(dom);
    dropTipsIn(dom);
  }

  /** One block row (for `from: blocks`). */
  private rowEl(row: BlockRow, inNoteGroup: boolean): HTMLElement {
    const host = this.host;
    const el = document.createElement("div");
    el.className = "cm-queryblock-row";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    selectableIsland(el);
    const step = rowStep(row);
    if (step) el.classList.add(`cm-queryblock-row-${stateTone(step.step, step.of)}`);
    if (row.state) {
      const g = stateGlyph(step!.step, step!.of, taskToggleTitle(row.state), step!.cancelled);
      g.classList.add("cm-queryblock-glyph");
      if (host.onRowState) {
        g.classList.add("cm-queryblock-clickable");
        onPress(g, (e) => host.onRowState!(row.hit, nextTaskState(row.state!, e.altKey)));
      }
      el.appendChild(g);
    } else {
      el.appendChild(Object.assign(document.createElement("span"), { className: "cm-queryblock-glyph cm-queryblock-glyph-none" }));
    }
    const text = document.createElement("span");
    text.className = "cm-queryblock-text";
    text.textContent = row.text;
    cliptip(text, row.text);
    el.appendChild(text);
    const chips = document.createElement("span");
    chips.className = "cm-queryblock-chips";
    if (row.due) chips.appendChild(dateChip(dateIconSvg("due"), dueLabel(row.due, row.overdue, "short"), row.overdue, `${dateFieldLabel("due")} ${row.due}`));
    if (row.scheduled) chips.appendChild(dateChip(dateIconSvg("scheduled"), row.scheduled, false, dateFieldLabel("scheduled")));
    for (const c of row.chips) {
      if (c.kind === "tag") {
        chips.appendChild(tagChip(c.tag));
        continue;
      }
      const chip = fieldChip(c.key, c.value, c.kind === "state" ? c : null, c.kind !== "state");
      if (host.onRowChip) {
        chip.classList.add("cm-queryblock-clickable");
        onPress(chip, (e) => host.onRowChip!({ hit: row.hit, key: c.key, value: c.value, at: { x: e.clientX, y: e.clientY } }));
      }
      chips.appendChild(chip);
    }
    if (chips.childElementCount) el.appendChild(chips);
    const open = () => host.openNote(row.hit.note, row.hit.block.span.start, row.hit.block.content);
    if (!row.titleAsText && !inNoteGroup) {
      const note = document.createElement("span");
      note.className = "cm-queryblock-note";
      note.textContent = row.hit.note_title;
      cliptip(note, row.hit.note_title);
      onPress(note, open);
      el.appendChild(note);
    }
    el.addEventListener("click", (e) => {
      if (e.button !== 0 || e.defaultPrevented) return;
      if ((e.target as Element).closest(".cm-queryblock-clickable, .cm-queryblock-note")) return;
      if (selectingIn(el)) return;
      open();
    });
    el.addEventListener("keydown", (e) => {
      if (e.target === el && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        open();
      }
    });
    return el;
  }

  /** State progress bar + distribution chips (shared by block queries and note tables). */
  private appendStateSummary(
    head: HTMLElement,
    summary: { key: string; values: string[]; counts: number[]; total: number } | null,
  ): HTMLElement | null {
    if (!summary || !summary.total) return null;
    const dist = document.createElement("span");
    dist.className = "cm-queryblock-dist";
    dist.title = summary.key;
    summary.values.forEach((v, i) => {
      if (!summary.counts[i]) return;
      const item = document.createElement("span");
      item.className = "cm-queryblock-dist-item";
      item.innerHTML = stateGlyphSvg(i, summary.values.length);
      item.append(`${v} ${summary.counts[i]}`);
      dist.appendChild(item);
    });
    head.appendChild(dist);
    const bar = document.createElement("div");
    bar.className = "cm-queryblock-bar";
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", summary.values.map((v, i) => `${v} ${summary.counts[i]}`).join(", "));
    const last = summary.values.length - 1;
    const seg = (share: number, tone: string) => {
      if (share <= 0) return;
      const s = document.createElement("i");
      s.className = `cm-queryblock-bar-${tone}`;
      s.style.width = `${(share * 100).toFixed(1)}%`;
      bar.appendChild(s);
    };
    seg(summary.counts[last] / summary.total, "done");
    seg(summary.counts.slice(1, last).reduce((a, b) => a + b, 0) / summary.total, "active");
    return bar;
  }

  private headEl(rows: BlockRow[], types: BlockType[]): HTMLElement[] {
    const head = document.createElement("div");
    head.className = "cm-queryblock-head";
    const count = document.createElement("span");
    count.textContent = t("queryBlock.hits", { n: rows.length });
    head.appendChild(count);
    const bar = this.appendStateSummary(head, stateSummary(rows, types));
    return bar ? [head, bar] : [head];
  }

  /** Block query result DOM (`from: blocks`). */
  private resultEls(view: EditorView, parsed: ParsedQuery, hits: BlockHit[]): HTMLElement[] {
    const out: HTMLElement[] = [];
    const types = this.host.blockTypes?.() ?? [];
    const today = localDate();
    const hideTags = parsed.query!.tag ? [parsed.query!.tag] : [];
    const rowOf = (hit: BlockHit) => blockRowOf(hit, types, { today, hideTags });
    const declaredOf = (key: { by: string; key?: string }) => (key.by === "field" && key.key ? stateField(types, key.key) : null);
    const ordered = parsed.sort ? sortHits(hits, parsed.sort, declaredOf(parsed.sort.key)) : hits;
    const rows = ordered.map(rowOf);
    out.push(...this.headEl(rows, types));
    if (parsed.group) {
      let saved = groupOpen.get(this.src);
      const byRow = new Map(rows.map((r) => [r.hit, r]));
      for (const g of groupHits(ordered, parsed.group, t("queryBlock.none"), kindLabel, declaredOf(parsed.group))) {
        const details = document.createElement("details");
        details.className = "cm-queryblock-group";
        details.open = saved?.get(g.title) ?? g.hits.length > 0;
        if (!g.hits.length) details.classList.add("cm-queryblock-group-empty");
        const summary = document.createElement("summary");
        const title = document.createElement("span");
        title.className = "cm-queryblock-group-title";
        title.textContent = g.title;
        const count = document.createElement("span");
        count.className = "cm-queryblock-group-count";
        count.textContent = String(g.hits.length);
        summary.append(title, count);
        details.appendChild(summary);
        for (const hit of g.hits) details.appendChild(this.rowEl(byRow.get(hit)!, parsed.group.by === "note"));
        const built = details.open;
        details.addEventListener("toggle", () => {
          if (!details.isConnected) return;
          if (details.open === built && !saved?.has(g.title)) return;
          if (!saved) groupOpen.set(this.src, (saved = new Map()));
          saved.set(g.title, details.open);
          const root = details.closest<HTMLElement>(".cm-block-root");
          if (root) recordHeight(view, root, heights, this.src);
          view.requestMeasure();
        });
        out.push(details);
      }
    } else {
      for (const row of rows) out.push(this.rowEl(row, false));
    }
    if (!hits.length) {
      const empty = document.createElement("div");
      empty.className = "cm-queryblock-empty";
      empty.textContent = t("queryBlock.noHits");
      out.push(empty);
    }
    return out;
  }

  /** One cell of a note table row. */
  private noteCellEl(
    hit: NoteHit,
    col: string,
    allHits: NoteHit[],
    types: BlockType[],
    multi: boolean,
    vocab: string[] | null,
  ): HTMLTableCellElement {
    const td = document.createElement("td");
    td.className = "cm-notetable-cell";
    const { values } = noteFieldValues(hit, col);
    const lower = col.toLowerCase();
    const readonly = READONLY_NOTE_COLS.has(lower);
    const isTagCol = lower === "tags";
    if (vocab) td.classList.add("cm-notetable-cell-state");
    else if (lower === "year" || lower === "rating" || lower === "created") td.classList.add("cm-notetable-cell-compact");
    else if (lower === "takeaway" || lower === "summary" || lower === "notes") td.classList.add("cm-notetable-cell-wide");

    if (values.length) {
      if (vocab) {
        const v = values[0];
        const idx = stateIndex(vocab, v);
        const step = idx >= 0 ? { step: idx, of: vocab.length } : null;
        td.appendChild(fieldChip(col, v, step, false));
      } else if (multi || values.length > 1) {
        const list = document.createElement("div");
        list.className = "cm-notetable-tags";
        for (const v of values) {
          if (isTagCol) {
            list.appendChild(tagChip(v));
          } else {
            const chip = document.createElement("span");
            chip.className = "vchip vchip-field cm-notetable-tag";
            chip.textContent = v;
            list.appendChild(chip);
          }
        }
        td.appendChild(list);
      } else if (lower === "source" && /^https?:\/\//i.test(values[0])) {
        const url = values[0];
        const link = document.createElement("a");
        link.className = "cm-notetable-link";
        link.textContent = domainOf(url) || url;
        link.href = url;
        cliptip(link, url);
        onPress(link, (e) => {
          e.stopPropagation();
          this.host.openUrl?.(url);
        });
        link.addEventListener("click", (e) => e.preventDefault());
        td.appendChild(link);
      } else {
        const txt = document.createElement("span");
        txt.className = "cm-notetable-val";
        txt.textContent = values[0];
        if (values[0].length > 32) cliptip(txt, values[0]);
        td.appendChild(txt);
      }
    } else if (!readonly && this.host.onNoteCell) {
      const ph = document.createElement("span");
      ph.className = "cm-notetable-empty-cell";
      ph.textContent = "+";
      td.appendChild(ph);
    }

    if (!readonly && this.host.onNoteCell) {
      td.classList.add("cm-notetable-editable");
      onPress(td, (e) => {
        if ((e.target as Element).closest("a.cm-notetable-link")) return;
        const rect = td.getBoundingClientRect();
        const suggestions = columnValuesIn(allHits, col);
        this.host.onNoteCell!({
          hit,
          key: col,
          values,
          multi,
          suggestions,
          stateVocab: vocab,
          at: { x: rect.left, y: rect.bottom + 4 },
        });
      });
    }
    return td;
  }

  /** One data row of a note table. */
  private noteRowEl(
    hit: NoteHit,
    columns: string[],
    multiMap: Map<string, boolean>,
    vocabMap: Map<string, string[] | null>,
    allHits: NoteHit[],
    types: BlockType[],
    queryFolder: string | undefined,
  ): HTMLTableRowElement {
    const tr = document.createElement("tr");
    tr.className = "cm-notetable-row";

    // Fixed first column: note title (opens the note)
    const titleTd = document.createElement("td");
    titleTd.className = "cm-notetable-title-cell";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cm-notetable-title";
    btn.textContent = hit.title;
    cliptip(btn, hit.id);
    onPress(btn, () => this.host.openNote(hit.id));
    titleTd.appendChild(btn);
    // Show relative subfolder hint when the note sits in a nested or different folder
    const normQ = (queryFolder ?? "").replace(/^\/+|\/+$/g, "");
    const showFolder = hit.folder && (!normQ || (hit.folder !== normQ && hit.folder.startsWith(`${normQ}/`)));
    if (showFolder) {
      const sub = document.createElement("span");
      sub.className = "cm-notetable-sub";
      sub.textContent = normQ ? hit.folder.slice(normQ.length + 1) : hit.folder;
      titleTd.appendChild(sub);
    }
    tr.appendChild(titleTd);

    for (const col of columns) {
      tr.appendChild(this.noteCellEl(hit, col, allHits, types, multiMap.get(col) ?? false, vocabMap.get(col) ?? null));
    }

    // Trailing spacer aligned with the header's `+` add-column button
    const tail = document.createElement("td");
    tail.className = "cm-notetable-tail";
    tr.appendChild(tail);
    return tr;
  }

  /** Inline "+ New entry" bar (also used for per-group quick entry creation). */
  private buildCreateComposer(
    view: EditorView,
    root: HTMLElement,
    parsed: ParsedQuery,
    columns: string[],
    hits: NoteHit[],
    types: BlockType[],
    groupVal?: { key: string; value: string },
    onCancel?: () => void,
  ): HTMLElement {
    const form = document.createElement("div");
    form.className = "cm-notetable-create";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "cm-notetable-create-input";
    input.placeholder = groupVal
      ? t("noteTable.newInGroupPlaceholder", { group: groupVal.value })
      : t("noteTable.newPlaceholder");
    let busy = false;
    const submit = async (openAfter: boolean) => {
      if (busy) return;
      const title = input.value.trim();
      if (!title || !this.host.onCreateNoteEntry) return;
      busy = true;
      input.disabled = true;
      try {
        const fields = initialEntryFields(title, parsed, columns, hits, types, groupVal);
        await this.host.onCreateNoteEntry({
          title,
          folder: parsed.noteQuery?.folder ?? null,
          fields,
          openAfter,
        });
        onCancel?.();
      } finally {
        busy = false;
        input.disabled = false;
      }
    };
    input.addEventListener("mousedown", (e) => e.stopPropagation());
    input.addEventListener("keydown", (e) => {
      if (isImeKeydown(e)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        void submit(e.shiftKey);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel?.();
      }
    });
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "cm-notetable-btn cm-notetable-btn-accent";
    addBtn.textContent = t("noteTable.add");
    onPress(addBtn, () => void submit(false));
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "cm-notetable-btn";
    cancelBtn.textContent = t("common.cancel");
    onPress(cancelBtn, () => onCancel?.());
    form.append(input, addBtn, cancelBtn);
    queueMicrotask(() => {
      input.focus();
      recordHeight(view, root, heights, this.src);
      view.requestMeasure();
    });
    return form;
  }

  /** Note table projection DOM (`from: notes`). */
  private noteResultEls(view: EditorView, root: HTMLElement, parsed: ParsedQuery, hits: NoteHit[]): HTMLElement[] {
    const out: HTMLElement[] = [];
    const types = this.host.blockTypes?.() ?? [];
    const columns = parsed.columns && parsed.columns.length ? parsed.columns : inferColumns(hits);
    const availableKeys = discoverNoteKeys(hits, columns);
    const multiMap = new Map(columns.map((c) => [c, isMultiColumn(hits, c)]));
    const declaredOf = (k: string) => noteStateVocab(types, k, hits, parsed.noteQuery?.folder, columns);
    const vocabMap = new Map(columns.map((c) => [c, declaredOf(c)]));
    const sortDeclared = parsed.noteSort?.key.by === "field" ? declaredOf(parsed.noteSort.key.key) : null;
    const ordered = parsed.noteSort ? sortNotes(hits, parsed.noteSort, sortDeclared) : hits;
    const currentGroupStr =
      parsed.noteGroup?.by === "folder"
        ? "folder"
        : parsed.noteGroup?.by === "tags"
          ? "tags"
          : parsed.noteGroup?.by === "field"
            ? parsed.noteGroup.key
            : null;

    // ---- Head & Toolbar ----
    const head = document.createElement("div");
    head.className = "cm-queryblock-head cm-notetable-head";
    const left = document.createElement("span");
    left.className = "cm-notetable-head-left";
    const count = document.createElement("span");
    count.textContent = t("noteTable.count", { n: hits.length });
    left.appendChild(count);
    if (parsed.noteQuery?.folder) {
      const dir = document.createElement("span");
      dir.className = "cm-notetable-folder";
      dir.textContent = `${parsed.noteQuery.folder.replace(/\/+$/, "")}/`;
      left.appendChild(dir);
    }
    head.appendChild(left);

    const bar = this.appendStateSummary(head, noteStateSummary(ordered, columns, types, parsed.noteQuery?.folder));

    const actions = document.createElement("span");
    actions.className = "cm-notetable-actions";
    const applyPatch = (patch: QuerySourcePatch) => {
      patchFence(view, root, patch);
    };

    if (this.host.onTableMenu) {
      // Group button
      const grpBtn = document.createElement("button");
      grpBtn.type = "button";
      grpBtn.className = currentGroupStr ? "cm-notetable-btn cm-notetable-btn-active" : "cm-notetable-btn";
      grpBtn.textContent = currentGroupStr ? t("noteTable.groupActive", { key: currentGroupStr }) : t("noteTable.group");
      onPress(grpBtn, () => {
        const r = grpBtn.getBoundingClientRect();
        this.host.onTableMenu!({
          kind: "group",
          currentGroup: currentGroupStr,
          columns,
          availableKeys,
          at: { x: r.left, y: r.bottom + 4 },
          apply: applyPatch,
        });
      });
      actions.appendChild(grpBtn);

      // Columns button
      const colBtn = document.createElement("button");
      colBtn.type = "button";
      colBtn.className = "cm-notetable-btn";
      colBtn.textContent = t("noteTable.columns");
      onPress(colBtn, () => {
        const r = colBtn.getBoundingClientRect();
        this.host.onTableMenu!({
          kind: "columns",
          currentGroup: currentGroupStr,
          columns,
          availableKeys,
          at: { x: r.left, y: r.bottom + 4 },
          apply: applyPatch,
        });
      });
      actions.appendChild(colBtn);
    }

    // AI Auto-fill sources button (Point 3)
    if (this.host.onAutoFillSources) {
      const fillBtn = document.createElement("button");
      fillBtn.type = "button";
      fillBtn.className = "cm-notetable-btn cm-notetable-btn-ai";
      fillBtn.innerHTML = `${SPARKLE_SVG}<span>${t("noteTable.autoFill")}</span>`;
      fillBtn.title = t("noteTable.autoFillTip");
      onPress(fillBtn, () => {
        this.host.onAutoFillSources!({
          folder: parsed.noteQuery?.folder ?? null,
          columns,
        });
      });
      actions.appendChild(fillBtn);
    }

    // Edit raw query fence button
    const srcBtn = document.createElement("button");
    srcBtn.type = "button";
    srcBtn.className = "cm-notetable-btn cm-notetable-btn-icon";
    srcBtn.textContent = "</>";
    srcBtn.title = t("noteTable.editSource");
    onPress(srcBtn, () => revealFenceSource(view, root));
    actions.appendChild(srcBtn);

    head.appendChild(actions);
    out.push(head);
    if (bar) out.push(bar);

    // ---- List view fallback (only when `view: list` was explicitly written) ----
    if (parsed.view === "list") {
      if (!ordered.length) {
        const empty = document.createElement("div");
        empty.className = "cm-queryblock-empty";
        empty.textContent = t("noteTable.empty");
        out.push(empty);
      } else {
        for (const h of ordered) {
          const row = document.createElement("div");
          row.className = "cm-queryblock-row";
          const txt = document.createElement("span");
          txt.className = "cm-queryblock-text";
          txt.textContent = h.title;
          row.appendChild(txt);
          const chips = document.createElement("span");
          chips.className = "cm-queryblock-chips";
          for (const col of columns.slice(0, 3)) {
            const vals = noteFieldValues(h, col).values;
            for (const v of vals.slice(0, 2)) {
              const vocab = stateField(types, col);
              const idx = vocab ? stateIndex(vocab, v) : -1;
              chips.appendChild(
                col.toLowerCase() === "tags"
                  ? tagChip(v)
                  : fieldChip(col, v, vocab && idx >= 0 ? { step: idx, of: vocab.length } : null, !vocab),
              );
            }
          }
          if (chips.childElementCount) row.appendChild(chips);
          onPress(row, () => this.host.openNote(h.id));
          out.push(row);
        }
      }
      return out;
    }

    // ---- Table view ----
    const scroll = document.createElement("div");
    scroll.className = "cm-notetable-scroll";
    const table = document.createElement("table");
    table.className = "cm-notetable";

    const toggleSort = (colKey: string) => {
      const cur = parsed.noteSort;
      const curName = cur ? (cur.key.by === "field" ? cur.key.key : cur.key.by) : null;
      let next: string | null;
      if (curName && curName.toLowerCase() === colKey.toLowerCase()) {
        next = cur!.desc ? null : `${colKey} desc`;
      } else {
        next = `${colKey} asc`;
      }
      applyPatch({ sort: next });
    };

    const sortArrow = (colKey: string): string => {
      const cur = parsed.noteSort;
      if (!cur) return "";
      const curName = cur.key.by === "field" ? cur.key.key : cur.key.by;
      if (curName.toLowerCase() !== colKey.toLowerCase()) return "";
      return cur.desc ? " ↓" : " ↑";
    };

    const thead = document.createElement("thead");
    const headTr = document.createElement("tr");

    // Title header
    const thTitle = document.createElement("th");
    thTitle.className = "cm-notetable-th cm-notetable-th-title";
    const titleSortBtn = document.createElement("button");
    titleSortBtn.type = "button";
    titleSortBtn.className = "cm-notetable-th-btn";
    titleSortBtn.textContent = `${t("noteTable.colTitle")}${sortArrow("title")}`;
    onPress(titleSortBtn, () => toggleSort("title"));
    thTitle.appendChild(titleSortBtn);
    headTr.appendChild(thTitle);

    for (const col of columns) {
      const th = document.createElement("th");
      th.className = "cm-notetable-th";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cm-notetable-th-btn";
      btn.textContent = `${col}${sortArrow(col)}`;
      onPress(btn, () => toggleSort(col));
      th.appendChild(btn);
      headTr.appendChild(th);
    }

    // Trailing `+` add column header
    const thAdd = document.createElement("th");
    thAdd.className = "cm-notetable-th cm-notetable-th-add";
    if (this.host.onTableMenu) {
      const addColBtn = document.createElement("button");
      addColBtn.type = "button";
      addColBtn.className = "cm-notetable-addcol";
      addColBtn.textContent = "+";
      addColBtn.title = t("noteTable.addColumn");
      onPress(addColBtn, () => {
        const r = addColBtn.getBoundingClientRect();
        this.host.onTableMenu!({
          kind: "add-column",
          currentGroup: currentGroupStr,
          columns,
          availableKeys,
          at: { x: r.left, y: r.bottom + 4 },
          apply: applyPatch,
        });
      });
      thAdd.appendChild(addColBtn);
    }
    headTr.appendChild(thAdd);
    thead.appendChild(headTr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const colSpan = columns.length + 2;

    // Shared slot for inline "+ New entry" bar (at table bottom, or pre-tagged from a group)
    const foot = document.createElement("div");
    foot.className = "cm-notetable-foot";
    const showDefaultFoot = () => {
      foot.replaceChildren();
      if (!this.host.onCreateNoteEntry) return;
      const newBtn = document.createElement("button");
      newBtn.type = "button";
      newBtn.className = "cm-notetable-new";
      newBtn.textContent = `+ ${t("noteTable.newEntry")}`;
      onPress(newBtn, () => openCreator());
      foot.appendChild(newBtn);
    };
    const openCreator = (groupVal?: { key: string; value: string }) => {
      if (!this.host.onCreateNoteEntry) return;
      foot.replaceChildren(
        this.buildCreateComposer(view, root, parsed, columns, hits, types, groupVal, () => {
          showDefaultFoot();
          recordHeight(view, root, heights, this.src);
          view.requestMeasure();
        }),
      );
    };
    showDefaultFoot();

    if (!ordered.length) {
      const emptyTr = document.createElement("tr");
      const emptyTd = document.createElement("td");
      emptyTd.colSpan = colSpan;
      emptyTd.className = "cm-queryblock-empty cm-notetable-empty-row";
      emptyTd.textContent = t("noteTable.empty");
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
    } else if (parsed.noteGroup) {
      const grpDeclared = parsed.noteGroup.by === "field" ? declaredOf(parsed.noteGroup.key) : null;
      const groups = groupNotes(ordered, parsed.noteGroup, t("queryBlock.none"), grpDeclared);
      let saved = groupOpen.get(this.src);
      for (const g of groups) {
        let isOpen = saved?.get(g.title) ?? g.hits.length > 0;
        const gTr = document.createElement("tr");
        gTr.className = g.hits.length ? "cm-notetable-group-row" : "cm-notetable-group-row cm-notetable-group-empty";
        const gTd = document.createElement("td");
        gTd.colSpan = colSpan;

        const barWrap = document.createElement("div");
        barWrap.className = "cm-notetable-group-bar";
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "cm-notetable-group-toggle";
        const chev = document.createElement("span");
        chev.className = "cm-notetable-chev";
        chev.textContent = isOpen ? "▾" : "▸";
        toggleBtn.appendChild(chev);

        if (grpDeclared && g.value) {
          const idx = stateIndex(grpDeclared, g.value);
          if (idx >= 0) {
            const glyph = document.createElement("span");
            glyph.className = "cm-notetable-group-glyph";
            glyph.innerHTML = stateGlyphSvg(idx, grpDeclared.length);
            toggleBtn.appendChild(glyph);
          }
        }
        const gTitle = document.createElement("span");
        gTitle.className = "cm-queryblock-group-title";
        gTitle.textContent = g.title;
        const gCount = document.createElement("span");
        gCount.className = "cm-queryblock-group-count";
        gCount.textContent = String(g.hits.length);
        toggleBtn.append(gTitle, gCount);
        barWrap.appendChild(toggleBtn);

        if (this.host.onCreateNoteEntry && g.value && currentGroupStr && currentGroupStr !== "folder") {
          const quickAdd = document.createElement("button");
          quickAdd.type = "button";
          quickAdd.className = "cm-notetable-group-add";
          quickAdd.textContent = "+";
          quickAdd.title = t("noteTable.newInGroup", { group: g.value });
          onPress(quickAdd, () => openCreator({ key: currentGroupStr, value: g.value! }));
          barWrap.appendChild(quickAdd);
        }

        gTd.appendChild(barWrap);
        gTr.appendChild(gTd);
        tbody.appendChild(gTr);

        const rowEls: HTMLTableRowElement[] = [];
        for (const h of g.hits) {
          const rEl = this.noteRowEl(h, columns, multiMap, vocabMap, ordered, types, parsed.noteQuery?.folder);
          if (!isOpen) rEl.style.display = "none";
          rowEls.push(rEl);
          tbody.appendChild(rEl);
        }
        onPress(toggleBtn, () => {
          isOpen = !isOpen;
          chev.textContent = isOpen ? "▾" : "▸";
          for (const rEl of rowEls) rEl.style.display = isOpen ? "" : "none";
          if (!saved) groupOpen.set(this.src, (saved = new Map()));
          saved.set(g.title, isOpen);
          recordHeight(view, root, heights, this.src);
          view.requestMeasure();
        });
      }
    } else {
      for (const h of ordered) {
        tbody.appendChild(this.noteRowEl(h, columns, multiMap, vocabMap, ordered, types, parsed.noteQuery?.folder));
      }
    }

    table.appendChild(tbody);
    scroll.appendChild(table);
    out.push(scroll);
    if (foot.childElementCount) out.push(foot);
    return out;
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement("div");
    wrap.className = "cm-queryblock";
    const root = blockRoot(wrap);
    const parsed = parseQuerySource(this.src);
    if (parsed.error) {
      wrap.classList.add("cm-queryblock-error");
      wrap.textContent = `vemry-query: ${parsed.error}`;
      return root;
    }
    if (parsed.from === "notes") wrap.classList.add("cm-notetable-wrap");
    const noteCacheKey = parsed.from === "notes" ? JSON.stringify(parsed.noteQuery) : "";
    const cachedNotes = parsed.from === "notes" ? lastNoteHits.get(noteCacheKey) : undefined;
    let shown = "";
    if (cachedNotes) {
      shown = JSON.stringify(["notes", cachedNotes, this.host.blockTypes?.() ?? [], localDate()]);
      wrap.replaceChildren(...this.noteResultEls(view, root, parsed, cachedNotes));
    } else {
      wrap.textContent = t("queryBlock.querying");
      const known = heights.get(this.src);
      if (known) root.style.minHeight = `${known}px`;
    }

    let seq = 0;
    let loaded = this.versionOf(view.state);
    const show = (sig: string, els: HTMLElement[] | string, error: boolean) => {
      if (sig === shown) return;
      shown = sig;
      swapInPlace(view, root, () => {
        dropTipsIn(wrap);
        root.style.minHeight = "";
        wrap.classList.toggle("cm-queryblock-error", error);
        if (typeof els === "string") wrap.textContent = els;
        else wrap.replaceChildren(...els);
      });
      recordHeight(view, root, heights, this.src);
    };
    const run = () => {
      const my = ++seq;
      if (parsed.from === "notes") {
        if (!this.host.runNoteQuery) {
          show("error\nno-note-query", t("queryBlock.querying"), true);
          return;
        }
        void this.host
          .runNoteQuery(parsed.noteQuery!)
          .then((hits) => {
            if (my !== seq || !root.isConnected) return;
            lastNoteHits.set(noteCacheKey, hits);
            if (lastNoteHits.size > 100) lastNoteHits.delete(lastNoteHits.keys().next().value!);
            const sig = JSON.stringify(["notes", hits, this.host.blockTypes?.() ?? [], localDate()]);
            if (sig !== shown) show(sig, this.noteResultEls(view, root, parsed, hits), false);
          })
          .catch((e) => {
            if (my !== seq || !root.isConnected) return;
            const msg = String(e);
            show(`error\n${msg}`, msg, true);
          });
        return;
      }
      void this.host
        .runQuery(parsed.query!)
        .then((hits) => {
          if (my !== seq || !root.isConnected) return;
          const sig = JSON.stringify(["blocks", hits, this.host.blockTypes?.() ?? [], localDate()]);
          if (sig !== shown) show(sig, this.resultEls(view, parsed, hits), false);
        })
        .catch((e) => {
          if (my !== seq || !root.isConnected) return;
          const msg = String(e);
          show(`error\n${msg}`, msg, true);
        });
    };
    run();
    watchLive(view, root, (version) => {
      if (version === loaded) return;
      loaded = version;
      run();
    });
    return root;
  }
}

const HEAD_RE = /^\s*(`{3,}|~{3,})\s*vemry-query\s*$/;

interface BuildResult {
  decos: DecorationSet;
  /** Whether the document holds a vemry-query fence at all (even one whose widget is not rendered because the cursor is inside it). */
  hasFence: boolean;
}

function build(state: EditorState, host: QueryHost, versionOf: (state: EditorState) => number): BuildResult {
  const doc = state.doc;
  const decos: ReturnType<Decoration["range"]>[] = [];
  let hasFence = false;
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== "FencedCode") return;
      const firstLine = doc.lineAt(node.from);
      if (!HEAD_RE.test(firstLine.text)) return false;
      hasFence = true;
      const from = firstLine.from;
      const to = doc.lineAt(Math.min(node.to, doc.length)).to;
      if (selectionTouches(state, from, to)) return false;
      if (insideFold(state, from, to)) return false;
      const src = fencedCodeText(doc, node.node);
      decos.push(Decoration.replace({ widget: new QueryWidget(src, host, versionOf), block: true }).range(from, to));
      return false;
    },
  });
  return { decos: Decoration.set(decos, true), hasFence };
}

export function queryBlockExtension(host: QueryHost): Extension {
  const field: StateField<{ version: number } & BuildResult> = StateField.define({
    create: (state) => ({ version: 0, ...build(state, host, versionOf) }),
    update(value, tr) {
      let version = value.version;
      for (const e of tr.effects) if (e.is(queryRefresh)) version = e.value;
      const treeChanged = syntaxTree(tr.state) !== syntaxTree(tr.startState);
      const foldChanged = foldRangesOf(tr).length > 0;
      if ((!tr.docChanged && !tr.selection && !treeChanged && !foldChanged) || (!value.hasFence && !tr.docChanged && !treeChanged && !foldChanged)) {
        return version === value.version ? value : { ...value, version };
      }
      return { version, ...build(tr.state, host, versionOf) };
    },
    provide: (f) => EditorView.decorations.from(f, (v) => v.decos),
  });
  function versionOf(state: EditorState): number {
    return state.field(field, false)?.version ?? 0;
  }
  return [field, liveRefresh];
}
