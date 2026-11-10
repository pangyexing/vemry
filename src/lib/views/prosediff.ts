// A unified diff laid out for reading rather than for patching: no file header, no
// `+`/`-` column, hunks parted by a gap, and a changed line shown once with the words
// that went and the words that came marked inside it — the way a tracked change reads.
// The permission dialog opens on this for a note's text (prose is read by the word, and
// a whole line struck above its rewritten twin hides a one-word change); the raw diff is
// one click away and stays the exact record. Pure: a diff string in, lines out.

export interface ProseSeg {
  text: string;
  /** A word that goes or a word that comes; unmarked text is common to both sides. */
  mark?: "add" | "del";
}

export type ProseLine =
  /** Unchanged, shown for context. */
  | { kind: "ctx"; text: string }
  /** A line that is new, or one that goes, whole. */
  | { kind: "add" | "del"; text: string }
  /** A line that changed: one line, its segments saying what went and what came. */
  | { kind: "mod"; segs: ProseSeg[] }
  /** Lines left out between two hunks (or before the first). */
  | { kind: "gap" };

/** Words, runs of whitespace and single marks; a Han, kana or hangul character is a word
 *  of its own — those scripts write no spaces, and a sentence as one token would make
 *  every edit a whole-line change. */
const TOKEN_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}_]+|\s+|[^\s\p{L}\p{N}_]/gu;

const tokens = (line: string): string[] => line.match(TOKEN_RE) ?? [];

/** Past this many cells the table is not built: such a pair is shown as two whole lines. */
const MAX_CELLS = 400_000;
/** A pair shares at least this much of its words before it is read as one changed line;
 *  below it the two have little to do with each other and marking words would be confetti. */
const SIMILAR = 0.5;

/** The changed line of a pair, or null when the two are better read apart. */
function mergeLines(oldLine: string, newLine: string): ProseSeg[] | null {
  const a = tokens(oldLine);
  const b = tokens(newLine);
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0 || n * m > MAX_CELLS) return null;
  // The longest common subsequence, as a table of lengths read back from the corner
  const w = m + 1;
  const lcs = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  const segs: ProseSeg[] = [];
  const push = (text: string, mark?: "add" | "del") => {
    const last = segs[segs.length - 1];
    if (last && last.mark === mark) last.text += text;
    else segs.push(mark ? { text, mark } : { text });
  };
  // Whitespace is common to nearly any two lines, so only the words count toward "similar"
  const word = (tok: string) => tok.trim() !== "";
  let shared = 0;
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      if (word(a[i])) shared++;
      push(a[i]);
      i++;
      j++;
    } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) {
      push(a[i++], "del");
    } else {
      push(b[j++], "add");
    }
  }
  while (i < n) push(a[i++], "del");
  while (j < m) push(b[j++], "add");
  const words = a.filter(word).length + b.filter(word).length;
  if (words === 0 || (2 * shared) / words < SIMILAR) return null;
  return regroup(segs);
}

/** A phrase replaced by another comes out of the table interleaved, because the spaces
 *  between the words are common to both: "a few" → "two or three" as a̶ two f̶e̶w̶ or three,
 *  which nobody can read. A run of changes with nothing but whitespace between them is one
 *  change: what went, whole, then what came, whole. */
function regroup(segs: ProseSeg[]): ProseSeg[] {
  const out: ProseSeg[] = [];
  let i = 0;
  while (i < segs.length) {
    if (!segs[i].mark) {
      out.push(segs[i++]);
      continue;
    }
    // The run: marked segments, and whitespace-only common ones that another marked segment follows
    let end = i;
    for (let k = i; k < segs.length; k++) {
      if (segs[k].mark) end = k;
      else if (segs[k].text.trim() !== "") break;
    }
    let gone = "";
    let came = "";
    for (let k = i; k <= end; k++) {
      if (segs[k].mark !== "add") gone += segs[k].text;
      if (segs[k].mark !== "del") came += segs[k].text;
    }
    // Whitespace alone is not a change worth a mark of its own side
    if (gone.trim() !== "") out.push({ text: gone, mark: "del" });
    else came = gone + came.slice(gone.length);
    if (came.trim() !== "") out.push({ text: came, mark: "add" });
    else if (gone.trim() === "") out.push({ text: came });
    i = end + 1;
  }
  return out;
}

/** A unified diff as lines to read. Text before the first hunk (the file header) is dropped. */
export function proseDiff(diff: string): ProseLine[] {
  const out: ProseLine[] = [];
  let dels: string[] = [];
  let adds: string[] = [];
  let inHunks = false;
  const flush = () => {
    // The i-th line that went is read against the i-th that came: an edit keeps its lines in order
    const pairs = Math.min(dels.length, adds.length);
    for (let i = 0; i < pairs; i++) {
      const segs = mergeLines(dels[i], adds[i]);
      if (segs) out.push({ kind: "mod", segs });
      else out.push({ kind: "del", text: dels[i] }, { kind: "add", text: adds[i] });
    }
    for (const text of dels.slice(pairs)) out.push({ kind: "del", text });
    for (const text of adds.slice(pairs)) out.push({ kind: "add", text });
    dels = [];
    adds = [];
  };
  for (const line of diff.split("\n")) {
    if (line.startsWith("@@")) {
      flush();
      // A gap where lines were left out: between hunks, and before a first hunk that does not start the note
      const start = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line);
      if (inHunks || (start && Number(start[1]) > 1)) out.push({ kind: "gap" });
      inHunks = true;
    } else if (!inHunks || line.startsWith("\\")) {
      // The file header, and "\ No newline at end of file"
    } else if (line.startsWith("+")) {
      adds.push(line.slice(1));
    } else if (line.startsWith("-")) {
      dels.push(line.slice(1));
    } else {
      flush();
      // The last element of a split on "\n" is the empty string after the final newline, not a line
      if (line !== "" || out.length === 0) out.push({ kind: "ctx", text: line.startsWith(" ") ? line.slice(1) : line });
    }
  }
  flush();
  return out;
}

/** A note that does not exist yet, as lines to read: every line is new. */
export function proseNew(content: string): ProseLine[] {
  return content.split("\n").map((text): ProseLine => ({ kind: "add", text }));
}
