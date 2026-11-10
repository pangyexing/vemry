// A note as something that leaves the app: one self-contained HTML page (export), or
// rich text on the clipboard (to paste into a document, a mail, a slide). Both are the
// note rendered by the app's own renderer and then made to stand without the app: its
// images embedded, its formulas as MathML, its headings real headings, its links real
// links, and the things only the app can follow — wikilinks, copy buttons — reduced to
// their words. The export page carries the app's own rules for rendered Markdown, read
// out of the live stylesheet in their light palette, so it looks as the note does here
// and those rules have one home.
import { api } from "$lib/api";
import { renderNoteMarkdown } from "$lib/markdown";
import { withMathML } from "$lib/math";
import { fileKind, mimeOf, vault } from "$lib/stores/vault.svelte";

const FRONTMATTER_RE = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
/** A line that is one embed and nothing else: `![[target]]` or `![[target|label]]`. */
const EMBED_LINE_RE = /^(\s*)!\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]\s*$/;
const FENCE_RE = /^\s*(`{3,}|~{3,})/;
const ANCHOR_TAIL_RE = / \^[A-Za-z0-9-]+\s*$/;

/** A Markdown link target for a vault path: the characters that would end it, encoded. */
const linkTarget = (path: string) => path.replace(/%/g, "%25").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");

/** The embeds of a note written out, one level deep, so the page holds what the note
 *  shows: an embedded image becomes an image, an embedded block or section becomes a
 *  quotation of it under its note's name. An embed that resolves to nothing stays as
 *  written. Lines inside code fences are left alone. */
async function expandEmbeds(md: string, from: string): Promise<string> {
  const lines = md.split("\n");
  let fence: string | null = null;
  const out = await Promise.all(
    lines.map(async (line) => {
      const f = FENCE_RE.exec(line);
      if (f) {
        if (fence === null) fence = f[1][0];
        else if (f[1][0] === fence) fence = null;
        return line;
      }
      if (fence !== null) return line;
      const m = EMBED_LINE_RE.exec(line);
      if (!m) return line;
      const [, indent, rawTarget, label] = m;
      const target = rawTarget.trim();
      if (fileKind(target) === "image") {
        // A bare file name names the one file that carries it, as the editor resolves it
        const path = vault.otherFiles.find((p) => p === target) ?? vault.otherFiles.find((p) => p.endsWith(`/${target}`));
        return path ? `${indent}![${label?.trim() ?? ""}](${linkTarget(path)})` : line;
      }
      try {
        const hit = await api.resolveRef(target, from);
        if (hit.state !== "resolved") return line;
        const body = hit.content.replace(FRONTMATTER_RE, "").split("\n").map((l) => l.replace(ANCHOR_TAIL_RE, ""));
        return [`${indent}> **${hit.note_title}**`, `${indent}>`, ...body.map((l) => `${indent}> ${l}`)].join("\n");
      } catch {
        return line;
      }
    }),
  );
  return out.join("\n");
}

function base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  // In chunks: one String.fromCharCode call per byte of a photograph would take seconds
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The note's body as standalone HTML: a fragment that needs nothing from the app.
 *  `path` is the note's own, which its relative references resolve against. */
export async function noteBodyHtml(raw: string, path: string): Promise<string> {
  const md = await expandEmbeds(raw.replace(FRONTMATTER_RE, ""), path);
  const root = document.createElement("div");
  root.innerHTML = withMathML(() => renderNoteMarkdown(md));
  // Headings are drawn as classed blocks in the app; outside it only a real heading is one
  for (const h of root.querySelectorAll<HTMLElement>(".md-h")) {
    const level = /md-h([1-6])/.exec(h.className)?.[1] ?? "2";
    const real = document.createElement(`h${level}`);
    real.className = h.className;
    real.append(...h.childNodes);
    h.replaceWith(real);
  }
  // The note's own images travel inside the page; one that cannot be read leaves its words
  await Promise.all(
    [...root.querySelectorAll<HTMLImageElement>("img[data-asset]")].map(async (img) => {
      let target = img.dataset.asset ?? "";
      try {
        target = decodeURIComponent(target);
      } catch {
        // not an encoded path: read as written
      }
      try {
        const buf = await api.fileReadBinary(target);
        img.src = `data:${mimeOf(target)};base64,${base64(buf)}`;
        img.removeAttribute("data-asset");
      } catch {
        img.replaceWith(document.createTextNode(img.alt));
      }
    }),
  );
  // A web link becomes a link any reader can follow (the app keeps the address in data-url and opens it itself)
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[data-url]")) {
    a.href = a.dataset.url ?? "";
    a.removeAttribute("data-url");
    a.removeAttribute("title");
  }
  // A link into the vault leads nowhere outside it: its words stay, as text
  for (const a of root.querySelectorAll<HTMLElement>("a.md-wiki, a[data-wiki]")) {
    const span = document.createElement("span");
    span.textContent = a.textContent;
    a.replaceWith(span);
  }
  for (const el of root.querySelectorAll(".md-copy")) el.remove();
  return root.innerHTML;
}

/** The app's rules for rendered Markdown, as text: the design tokens in their light
 *  palette, the reset the rules assume, and every rule that names a rendered-Markdown
 *  class. Media rules are left out — which is what leaves the dark palette behind, so
 *  an exported page prints on white. */
function renderedMarkdownCss(): string {
  const out: string[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a sheet from another origin cannot be read, and holds none of these
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSStyleRule)) continue;
      const sel = rule.selectorText;
      if (sel === "*" || sel.startsWith(":root") || sel.includes(".md-")) out.push(rule.cssText);
    }
  }
  return out.join("\n");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One self-contained page: the note's body under the app's own rules for rendered
 *  Markdown, in a single reading column. */
export async function notePageHtml(raw: string, path: string, title: string, lang: string): Promise<string> {
  const body = await noteBodyHtml(raw, path);
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${renderedMarkdownCss()}
html { color-scheme: light; }
body { background: var(--bg); color: var(--fg); font-family: var(--font-ui); font-size: var(--fs-note); line-height: 1.75; }
.md-body { max-width: 46em; margin: 0 auto; padding: 48px 24px 80px; }
.md-body img { max-width: 100%; height: auto; }
@media print { body { background: none; } .md-body { padding: 0; max-width: none; } }
</style>
</head>
<body>
<article class="md-body md-wide">
${body}
</article>
</body>
</html>
`;
}

/** Put the note on the clipboard as rich text, with its plain text beside it for a
 *  target that takes no formatting. Returns whether the clipboard took it. */
export async function copyNoteRich(raw: string, path: string): Promise<boolean> {
  const html = await noteBodyHtml(raw, path);
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const plain = holder.innerText || holder.textContent || "";
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) }),
    ]);
    return true;
  } catch {
    // No async clipboard here (a webview outside a secure context): copy a selection of the
    // rendered fragment instead, which carries the same two flavours
    holder.style.position = "fixed";
    holder.style.left = "-10000px";
    holder.style.userSelect = "text";
    holder.style.setProperty("-webkit-user-select", "text");
    document.body.appendChild(holder);
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(holder);
    sel?.removeAllRanges();
    sel?.addRange(range);
    const ok = document.execCommand("copy");
    sel?.removeAllRanges();
    holder.remove();
    return ok;
  }
}
