# Getting started with vemry

[English](GETTING-STARTED.md) · [简体中文](GETTING-STARTED.zh-CN.md)

This guide walks you from first launch to everyday work in vemry: choosing how to start a **vault**, writing and linking in **plain Markdown**, organizing papers and sources in live **note tables**, bringing in links, PDFs and BibTeX, and using AI on your own terms (or working completely offline without it).

> On Windows and Linux, read **⌘** as **Ctrl** and **⌥** as **Alt**.

---

## 1. Install and first launch

Download the installer for your platform from [vemry.app/download](https://vemry.app/download) (or [GitHub Releases](https://github.com/pangyexing/vemry/releases)):

- **macOS (10.15+)**: Apple silicon or Intel `.dmg`, signed and notarised by Apple.
- **Windows (10+)**: `.exe` installer (adds the WebView2 runtime if missing). The installer is not signed yet — if SmartScreen stops it, choose **More info** → **Run anyway**.
- **Linux**: `.AppImage` or `.deb` (needs WebKitGTK 4.1, e.g. Ubuntu 22.04+). For the AppImage, mark it executable first: `chmod +x vemry_*.AppImage`.

When vemry opens for the first time, the welcome page gives you three ways in:

### Option A — Explore the example vault (recommended for a first look)

Choose **Open the example vault** on the welcome page (or press **⌘P** → *Open the example vault…*) and pick an empty folder. The files are bundled inside the app, so nothing needs to be downloaded or cloned.

Open **Start Here.md** for a guided tour across a realistic vault: a paper read chapter by chapter with runnable experiments and review cards, a research thread with a live note table of sources and claims/evidence, a product spec, web clips, an inbox of captures, recorded sessions in Session Replay, and a `private/` privacy zone.

### Option B — Create a new vault from a template

Choose **New vault**, pick a folder, give it a name, and select a starter template:

| Template | Best for | What it adds |
|---|---|---|
| **Study** | Reading papers, textbooks, long articles | `Start Here`, `chapter` & `card` block types; study methods first in the research panel |
| **Research** | Collecting sources, comparing papers, tracking claims and evidence | `Start Here` with a live source **note table**, `question`, `hypothesis` & `source` block types; research methods first |
| **Product work** | Specs, requirements, decisions, iterations, coding-agent briefs | `Start Here`, `requirement`, `decision`, `question` & `hypothesis` block types; product methods first |
| **Investing** | Asset write-ups with dated sources, holdings, trade reasons | `Start Here`, `decision`, `hypothesis` & `question` block types; investing methods first |
| **Short drama** | Story bible, episode plans, scripts, continuity checks | `Start Here`, `question` block type; short-drama methods first |
| **Blank** | Starting from scratch | `VEMRY.md` only |

A template never locks you in: every note is plain Markdown, block types can be added or edited in `.vemry/types/`, and the research panel focus can be changed anytime in **Settings → Skills**.

### Option C — Open an existing folder of Markdown

Choose **Open folder as vault** and pick any folder that already holds `.md` files. vemry reads your files in place and adds a small `.vemry/` marker directory inside the folder. Nothing is copied into a hidden database, and no existing file is moved or renamed.

---

## 2. Five minutes to feel at home

### Window layout

- **Left activity bar**: switch between Files, Search, Tags, the nine **projections** (**Today**, **Agenda**, **Board**, **Timeline**, **Graph**, **Claims**, **Evidence**, **Review**, **Session Replay**), and **Settings**.
- **Left sidebar**: file tree, full-text search results, or tag index.
- **Center editor**: tabbed live-preview Markdown editor. What you type is saved directly to `.md` files on disk.
- **Right sidebar**: **Outline**, **Backlinks**, **Research panel** (AI), and the built-in **Browser**.

### Everyday shortcuts

| Shortcut / Trigger | What it does |
|---|---|
| `/` at the start of a line | Insert headings, tasks, callouts, claims, evidence, tables, **note tables** (`/notetable`), query blocks (`/query`), runnable JS blocks, or dividers |
| `[[` | Link to a note, a section heading, or a specific block (`![[` embeds it read-only) |
| `@` | In a note: insert dates, due dates, priorities, or block references. In the research panel: attach a note, folder, or current selection as context |
| **⌘P** | Open the **command palette** — every command in the app and your scripts, searchable in your interface language or English |
| **⌘O** | Open any note by title |
| **⌘⇧F** | Search across every note in the vault |
| **⌘J** | Open or focus the **research panel** |
| **⌥⇧Space** | Open **quick capture** from any app; press Enter to append straight to `inbox.md` |
| **⌘⇧T** | Toggle **side-by-side translation** on a note, web page, or PDF |

### Safe editing and taking notes out

- **Block handle**: hover any block's left margin to drag and reorder it, **fold** or unfold it, **turn it into** another block kind, or copy its block link.
- **Safe renames**: renaming a note in the file tree updates `[[links]]` across the vault automatically, and **Undo** restores both the name and every updated link.
- **Note history**: whenever an edit or external change overwrites text, previous snapshots stay available in **Note history** (**⌘P** → *Note history*).
- **Clean export**: **Export note as HTML…** creates a single self-contained page with images, MathML formulas, and expanded embeds (ready for browser print-to-PDF); **Copy note as rich text** copies rendered content straight to the clipboard for mail or documents.

---

## 3. Organize sources and notes with Note Tables

A **note table** lets you view and manage a folder of Markdown notes as an interactive table right inside any page — without leaving plain Markdown and without writing query syntax by hand.

Each **row** is a real `.md` note on disk, and each **column** is a YAML frontmatter **field** (for example `authors`, `year`, `topics`, `methods`, `takeaway`, `status`, or any custom field name you invent). Clicking a note's title opens the full note so you can keep detailed reading notes, quotes, and figures inside it.

### Insert a note table

Choose any of three ways:

1. Type `/notetable` on an empty line and press **Enter**.
2. Press **⌘P** → **Insert note table**.
3. Start a vault with the **Research** template — its `Start Here` note already includes a live source table over `references/`.

### Group, sort, and customize columns without code

Every note table has a toolbar across the top:

- **Group**: group rows by any field (such as `topics`, `status`, or `year`). Multi-value list fields (e.g. `topics: [interpretability, attention]`) place a note under **every** matching group, so a paper never has to be forced into one bucket. Click a group header to fold or unfold it.
- **Sort**: click any column header to sort ascending or descending; click again to toggle.
- **Columns**: toggle which fields are shown, reorder columns up/down, or type a new field name in **Add column** to start tracking a new column immediately.
- **Inline cell editing**: click any cell in the table to edit it directly:
  - **Multi-value chip fields** (`topics`, `methods`, `tags`): toggle existing values across the vault, type to create a new chip, or remove chips with `×`.
  - **State fields** (such as `status` from `.vemry/types/source.md`): advance to the next **step** (`unread` → `reading` → `cited` → `done`) or pick any step directly.
  - **Text and date fields** (`authors`, `year`, `takeaway`, `date`): edit inline and press **Enter** to save.
  Every edit writes directly to that note's YAML frontmatter on disk.
- **Add rows in place**: click **+ New entry** at the bottom of the table (or click **+** on any group header to pre-fill that group's field automatically). Press **Enter** to add the note and keep adding, or **Shift+Enter** to create and open it right away.
- **Source button (`</>`)**: click to inspect or edit the underlying `vemry-query` block if you want to change `folder:`, filter by `tag:` or `where:`, or set `limit:`. See [docs/SYNTAX.md](SYNTAX.md#query-blocks) for the complete query syntax.

---

## 4. Bring in sources and fill fields automatically

You never have to type bibliography fields by hand. Three built-in paths feed directly into your notes and note tables:

### Clip web pages and arXiv papers

Open any page in the built-in browser (**Right sidebar → Browser**) and press **⌘⇧S** to clip it into `clips/` with its body, local images, link, date, and detected authors. To save a single passage into the note you are writing, select it and click **Selection → note**.

### Import and export BibTeX

Export a `.bib` file from your reference manager, then press **⌘P** → **Import references from BibTeX…**. Each entry becomes a plain Markdown note under `references/` with its structured fields in frontmatter — ready to appear in a note table right away.

When you need a bibliography back out, press **⌘P** → **Export sources as BibTeX…** to export every source in your vault, including clipped pages and studied papers.

### Fill with AI (*Catalog sources*)

If you have an AI model configured, click **Fill with AI** right on any note table's toolbar — or open the research panel (**⌘J**) and pick **Catalog sources** (`/catalog-sources`).

You can:
- Paste one or more arXiv or web links.
- Attach PDF files.
- Ask it to scan a folder (such as `references/` or `clips/`) and fill missing columns (`authors`, `year`, `topics`, `methods`, `takeaway`, `status`).

The agent reads the folder with `query_notes`, imports or inspects each source, and proposes every new file or frontmatter update as a diff at the **permission gate** for you to allow, deny, or edit before anything touches disk.

---

## 5. Four common workflows

### A. Study a paper chapter by chapter

1. Open the research panel (**⌘J**), pick **Study a paper**, and paste an arXiv link or attach a PDF.
2. Approve the diffs: the source lands as citable blocks alongside a hub note and chapter notes tailored to what your vault already knows.
3. Read foreign-language PDFs or web pages with **side-by-side translation** (**⌘⇧T**); formulas stay untouched and clicking a translated paragraph highlights its original.
4. When a concept is tricky, ask for a runnable experiment — it appears as a code block that runs only when you click **Run**.
5. Finish each chapter by writing *In my words*, then ask the AI to check your retelling against the source. Gaps become `> [!card]` blocks reviewed in the **Review** projection as they start to fade.

### B. Research a question across many sources

1. Keep your reading list in a **note table** (`folder: references` or `folder: research/evidence`), grouped by `topics` or `status`.
2. In your research note, type `/claim` to record claims (each gets a `^id`), and `/evidence` to link findings from source notes with `supports:[[Note#^id]]`.
3. Open the **Claims** and **Evidence** projections to inspect which claims have evidence behind them and which still stand unsupported.
4. Use **Research a topic** (searches your vault first, then the web with verified/unverified source markers) or **Compare side by side** (builds a comparison table with a source citation in every cell).

### C. Capture thoughts and manage tasks

1. Press **⌥⇧Space** in any app to drop a quick thought into `inbox.md` (pair your phone in **Settings → Capture** with a free vemry account to send captures from mobile too).
2. Run **File the inbox** when captures pile up to sort them into their proper notes behind diff approval.
3. Add tasks anywhere with `/task` and `@` for dates or priorities (`📅` due, `⏳` scheduled, `⏩` start, `❗` priority, `🔁` repeat).
4. Work from **Today**, **Agenda**, **Board** (click Group to group tasks by any inline field such as `iteration`), or **Timeline** — checking off a task in any view updates that exact line in its Markdown file.

### D. Use vemry completely offline, without AI

AI is completely optional. With no API key and no account, you still have:

- The full live-preview Markdown editor, slash menu, block handles, wikilinks, embeds, formulas, and runnable JS blocks.
- Embedded **note tables** with grouping, sorting, multi-tag chips, inline editing, and `+ New entry`.
- All nine **projections** (Today, Agenda, Board, Timeline, Graph, Claims, Evidence, Review, Session Replay).
- BibTeX import/export, HTML & rich-text export, Note history, and user scripts in `.vemry/scripts/`.
- Built-in browser and local clipping whenever you choose to open a page.

And if you later want AI that never leaves your machine, connect a local model via the **Ollama, local** preset.

---

## 6. Setting up AI and staying in control

### Choose how AI runs (Settings → AI)

1. **Bring your own key**: Zhipu is ready from the start; presets add DeepSeek, OpenAI, Anthropic, xAI, Meta, Moonshot, and Z.ai with their current models, or add any OpenAI-compatible **API endpoint** and **model id**. Requests go straight from your machine to the provider you chose.
2. **Local model**: pick the **Ollama, local** preset to run against models on your own computer with zero cloud traffic.
3. **vemry hosted**: sign in with your e-mail address for hosted models with no key to manage. A new account's first sign-in from the desktop app includes **600 trial credits** (valid 14 days, no card required); after that, hosted credits come with Pro or credit packs.

Switch the **current model** anytime from Settings or the model picker in the research panel.

### Permission gate & provenance

- Every AI file write stops at the **permission gate**, showing a word-level diff (with a toggle for raw unified diff). You choose **Allow**, **Deny**, or **Edit, then apply**.
- AI-written blocks carry a lightweight **provenance** marker (**unreviewed**) so you can walk through them later, mark them reviewed, or **revert** a change in one click.
- Every session is recorded in the **audit log** and can be inspected step by step in **Session Replay**.

### Privacy zones

Before using a cloud provider, mark sensitive folders or notes in **Settings → Privacy zones** (or right-click a file/folder in the file tree). You can also hide a single paragraph inside an otherwise shared note with `/private` (`> [!private]`).

Privacy enforcement lives in Rust at every read, search, query, and write path: private files and blocks do not exist to the agent (or to an external coding agent connected via MCP), and the agent cannot tell anything is hidden.

### Vault memory (`VEMRY.md`)

Every vault has a `VEMRY.md` file at its root. It is injected into the AI's system prompt so it knows your folder layout, tag habits, and editing rules (for example, *"search the vault before the web"* or *"new source notes go in `references/`"*). Edit it in plain prose whenever your workflow evolves.

---

## 7. Common questions

**Do I need an account or an API key to start?**
No. Open the example vault or create a local vault and start writing immediately. An account is only needed for **vemry hosted** AI or phone quick capture.

**Where are my notes stored, and what if I switch tools later?**
Every note is a plain `.md` file inside the folder you chose. Every vemry construct — tasks, inline fields, claims, evidence, cards, and `vemry-query` note tables — degrades cleanly in any standard Markdown editor. See [docs/SYNTAX.md](SYNTAX.md).

**Can I sync my vault across computers?**
Yes. Put your vault folder inside any file-sync folder or Git repository you already use. vemry watches the filesystem for external edits and keeps replaced text in **Note history** if a file changes while open.

**Can I connect an external coding agent to my vault?**
Yes. Press **⌘P** → **Copy MCP configuration for this vault** to give a coding agent read-only access (`search`, `read_note`, `query_blocks`, `query_notes`) under the exact same privacy zones as the in-app AI.

**How do I extend vemry for my own vault?**
- **Custom skills**: drop a Markdown file into `.vemry/skills/` to add your own `/skill` method.
- **Custom block types**: add a Markdown schema file in `.vemry/types/` (such as `source.md` or `hypothesis.md`) to define custom fields and state steps.
- **User scripts**: drop a `.js` file into `.vemry/scripts/` to register palette commands, react to vault events, or run scheduled tasks inside a local read/write-gated sandbox.

---

## Where to go next

- [README.md](../README.md) — product overview, pricing, and architecture summary
- [docs/SYNTAX.md](SYNTAX.md) — complete Markdown dialect, query syntax, and fallback behavior
- [docs/ARCHITECTURE.md](ARCHITECTURE.md) — system layers, privacy isolation, and the network-exit list
- [docs/GLOSSARY.md](GLOSSARY.md) — shared terminology across languages
- Questions or suggestions? Use **Help › Send Feedback…** in the app or join [GitHub Discussions](https://github.com/pangyexing/vemry/discussions).
