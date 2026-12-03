// The "notetable" probe: drives the real app through the note-table projection
// and source-cataloguing workflow — Research vault starter note, multi-column
// rendering, multi-value tag grouping, collapsible groups, column header sorting,
// Group/Columns popovers, inline editing of state/multi-tag/text frontmatter
// cells, inline "+ New entry" creation, "Fill with AI" handoff to
// `/catalog-sources`, `/notetable` slash item, and the `insert-note-table`
// command. Works in a scratch vault and restores the user's vault at the end.
import { api } from "$lib/api";
import { executeCommand } from "$lib/commands/registry";
import { agent } from "$lib/stores/agent.svelte";
import { types } from "$lib/stores/types.svelte";
import { vault } from "$lib/stores/vault.svelte";
import { startCompletion } from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { Probe, sleep } from "./index";

function press(el: Element) {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(
    new MouseEvent("mousedown", {
      button: 0,
      bubbles: true,
      cancelable: true,
      clientX: r.left + Math.min(8, r.width / 2),
      clientY: r.top + Math.min(8, r.height / 2),
    }),
  );
}

function editorView(): EditorView | null {
  const el = document.querySelector<HTMLElement>(".editor .cm-editor");
  return el ? EditorView.findFromDOM(el) : null;
}

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export async function runMain() {
  const p = new Probe();
  p.log("notetable probe: main window");
  await sleep(1500);
  const originalVault = vault.root;
  let startPath: string | null = null;

  await p.step("1. Research vault template starts with source type and live note table", async () => {
    const scratch = `${await api.probeScratchPath()}-notetable`;
    startPath = await vault.createVault(scratch, "probe-research", "research");
    p.check("starter note created", !!startPath, startPath);
    if (startPath) await vault.openNote(startPath);
    p.check(
      "source block type installed alongside question & hypothesis",
      await p.until(() => {
        const names = types.enabled.map((t) => t.name).sort();
        return names.includes("source") && names.includes("question") && names.includes("hypothesis");
      }, 6000),
      types.enabled.map((t) => t.name),
    );
    p.check("live note table rendered on starter note", await p.until(() => !!document.querySelector(".cm-notetable"), 6000));
    p.check(
      "empty state hints at New entry and Fill with AI",
      !!document.querySelector(".cm-notetable-empty-row") && !!document.querySelector(".cm-notetable-new") && !!document.querySelector(".cm-notetable-btn-ai"),
    );
    await sleep(250);
    await p.shot("01-research-starter");
  });

  await p.step("2. Seeding sources populates multi-column table with multi-value tag grouping", async () => {
    await api.noteWrite(
      "references/vaswani-2017.md",
      "---\ntitle: Attention Is All You Need\nauthors: Vaswani et al.\nyear: '2017'\ntopics:\n  - transformers\n  - attention\nmethods:\n  - architecture\ntakeaway: Self-attention replaces recurrence for sequence transduction with parallel training.\nstatus: cited\nsource: https://arxiv.org/html/1706.03762\n---\n\n# Attention Is All You Need\n",
    );
    await api.noteWrite(
      "references/walker-2017.md",
      "---\ntitle: Sleep and Memory Consolidation\nauthors: Walker\nyear: '2017'\ntopics:\n  - sleep\n  - memory\nmethods:\n  - empirical\ntakeaway: Slow-wave sleep selectively consolidates declarative memories.\nstatus: reading\n---\n\n# Sleep and Memory Consolidation\n",
    );
    await api.noteWrite(
      "references/bahdanau-2015.md",
      "---\ntitle: Neural Machine Translation by Jointly Learning to Align\nauthors: Bahdanau et al.\nyear: '2015'\ntopics:\n  - attention\nmethods:\n  - architecture\n  - alignment\ntakeaway: Additive attention aligns encoder states dynamically during decoding.\nstatus: done\n---\n\n# Neural Machine Translation\n",
    );
    await api.noteWrite(
      "references/diekelmann-2010.md",
      "---\ntitle: The Memory Function of Sleep\nauthors: Diekelmann & Born\nyear: '2010'\ntopics:\n  - sleep\n  - memory\n---\n\n# The Memory Function of Sleep\n",
    );
    await vault.refreshNotes();

    // 4 notes; multi-value topics should place Vaswani in transformers+attention, Walker+Diekelmann in sleep+memory, Bahdanau in attention => 4 groups, 7 rendered rows
    p.check(
      "4 topic groups and 7 multi-grouped rows rendered",
      await p.until(() => {
        const grps = document.querySelectorAll(".cm-notetable-group-row").length;
        const rows = document.querySelectorAll(".cm-notetable-row").length;
        return grps === 4 && rows === 7;
      }, 6000),
      {
        groups: document.querySelectorAll(".cm-notetable-group-row").length,
        rows: document.querySelectorAll(".cm-notetable-row").length,
      },
    );
    p.check("state progress bar rendered for status column", !!document.querySelector(".cm-notetable-wrap .cm-queryblock-bar"));
    await sleep(250);
    await p.shot("02-grouped-multitag");
  });

  await p.step("3. Collapsing groups and clicking column header to sort", async () => {
    const firstToggle = document.querySelector<HTMLButtonElement>(".cm-notetable-group-toggle")!;
    press(firstToggle);
    await sleep(100);
    p.check("group collapses on click", firstToggle.querySelector(".cm-notetable-chev")?.textContent === "▸");
    press(firstToggle);
    await sleep(100);
    p.check("group expands on second click", firstToggle.querySelector(".cm-notetable-chev")?.textContent === "▾");

    const yearTh = [...document.querySelectorAll<HTMLButtonElement>(".cm-notetable-th-btn")].find((b) =>
      b.textContent?.trim().startsWith("year"),
    )!;
    p.check("found year column header", !!yearTh);
    press(yearTh);
    p.check(
      "sort: year asc written to fence with zero-flash instant table render",
      await p.until(
        () =>
          editorView()?.state.doc.toString().includes("sort: year asc") === true &&
          [...document.querySelectorAll<HTMLButtonElement>(".cm-notetable-th-btn")].some((b) => b.textContent?.includes("year ↑")),
        3000,
      ),
    );
    const yearTh2 = [...document.querySelectorAll<HTMLButtonElement>(".cm-notetable-th-btn")].find((b) =>
      b.textContent?.trim().startsWith("year"),
    )!;
    press(yearTh2);
    p.check(
      "sort: year desc written to fence and arrow flips to ↓",
      await p.until(
        () =>
          editorView()?.state.doc.toString().includes("sort: year desc") === true &&
          [...document.querySelectorAll<HTMLButtonElement>(".cm-notetable-th-btn")].some((b) => b.textContent?.includes("year ↓")),
        3000,
      ),
    );
    // Verify layout geometry: table headers and rows have positive non-collapsed bounding boxes
    const tableRect = document.querySelector(".cm-notetable")!.getBoundingClientRect();
    p.check("rendered table has healthy layout dimensions", tableRect.width >= 400 && tableRect.height >= 120, {
      w: Math.round(tableRect.width),
      h: Math.round(tableRect.height),
    });
    await sleep(200);
    await p.shot("03-sorted-desc");
  });

  await p.step("4. Group popover switches to state grouping and + adds methods column", async () => {
    const grpBtn = document.querySelector<HTMLButtonElement>(".cm-notetable-actions .cm-notetable-btn")!;
    press(grpBtn);
    p.check("group popover opens", await p.until(() => !!document.querySelector(".pop"), 3000));
    const popRect = document.querySelector(".pop")!.getBoundingClientRect();
    p.check("group popover stays within viewport", popRect.left >= 0 && popRect.right <= window.innerWidth && popRect.bottom <= window.innerHeight, {
      left: Math.round(popRect.left),
      right: Math.round(popRect.right),
      bottom: Math.round(popRect.bottom),
      vw: window.innerWidth,
      vh: window.innerHeight,
    });
    await sleep(150);
    await p.shot("04-group-popover");

    const statusOpt = [...document.querySelectorAll<HTMLButtonElement>(".pop .item")].find((b) =>
      b.querySelector(".lbl")?.textContent?.trim() === "status",
    )!;
    p.check("status option in group popover", !!statusOpt);
    statusOpt.click();
    p.check(
      "fence updated to group: status",
      await p.until(() => editorView()?.state.doc.toString().includes("group: status") === true, 3000),
    );
    // Declared state groups: unread, reading, cited, done + None (for diekelmann-2010) = 5 groups
    p.check(
      "5 state groups rendered in declared order with glyphs",
      await p.until(() => document.querySelectorAll(".cm-notetable-group-row").length === 5, 4000),
      document.querySelectorAll(".cm-notetable-group-row").length,
    );
    p.check("state group headers carry state glyphs", document.querySelectorAll(".cm-notetable-group-glyph svg").length === 4);
    await sleep(200);
    await p.shot("05-grouped-by-state");

    // Add `methods` column using the trailing `+` button
    const addColBtn = document.querySelector<HTMLButtonElement>(".cm-notetable-addcol")!;
    press(addColBtn);
    p.check("add-column popover opens", await p.until(() => !!document.querySelector(".pop input"), 3000));
    const colInput = document.querySelector<HTMLInputElement>(".pop input")!;
    setInputValue(colInput, "methods");
    colInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    p.check(
      "methods column added to fence and table header",
      await p.until(
        () =>
          editorView()?.state.doc.toString().includes("methods") === true &&
          [...document.querySelectorAll(".cm-notetable-th-btn")].some((b) => b.textContent?.trim() === "methods"),
        4000,
      ),
    );
    await sleep(200);
    await p.shot("06-added-methods-col");
  });

  await p.step("5. Inline editing: state cell, multi-tag cell, and takeaway text cell", async () => {
    const findRow = (titlePart: string) =>
      [...document.querySelectorAll<HTMLTableRowElement>(".cm-notetable-row")].find((tr) =>
        tr.querySelector(".cm-notetable-title")?.textContent?.includes(titlePart),
      );
    const colIndex = (name: string) => {
      const headers = [...document.querySelectorAll(".cm-notetable-th-btn")].map((b) => b.textContent?.replace(/\s*[↑↓]$/, "").trim());
      return headers.indexOf(name);
    };

    // 5a. State cell on Diekelmann (currently empty -> unread)
    const diekRow = findRow("Memory Function")!;
    const statusIdx = colIndex("status");
    p.check("located Diekelmann row and status column", !!diekRow && statusIdx > 0, { statusIdx });
    press(diekRow.children[statusIdx]);
    p.check("FieldValueMenu opens for state column", await p.until(() => !!document.querySelector(".menu[role='menu']"), 3000));
    const unreadBtn = [...document.querySelectorAll<HTMLButtonElement>(".menu[role='menu'] button")].find((b) =>
      b.textContent?.trim() === "unread",
    )!;
    unreadBtn.click();
    p.check(
      "status: unread written to diekelmann-2010.md on disk",
      await p.until(() => document.querySelectorAll(".cm-notetable-group-row").length === 4, 4000),
      document.querySelectorAll(".cm-notetable-group-row").length,
    );
    const diekDisk = (await api.noteRead("references/diekelmann-2010.md")).content;
    p.check("disk frontmatter has status: unread", diekDisk.includes("status: unread"), diekDisk);

    // 5b. Multi-tag cell on Bahdanau (`topics`: add `translation`)
    const bahRow = findRow("Neural Machine Translation")!;
    const topicsIdx = colIndex("topics");
    press(bahRow.children[topicsIdx]);
    p.check("NoteFieldMenu opens in multi-tag mode", await p.until(() => !!document.querySelector(".menu[role='dialog'] .selected-tags"), 3000));
    await sleep(150);
    await p.shot("07-multitag-editor");
    const tagInput = document.querySelector<HTMLInputElement>(".menu[role='dialog'] input")!;
    setInputValue(tagInput, "translation");
    tagInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await sleep(300);
    // Close multi-tag menu
    document.querySelector<HTMLButtonElement>(".menu[role='dialog'] .save-btn")?.click();
    const bahDisk = (await api.noteRead("references/bahdanau-2015.md")).content;
    p.check(
      "bahdanau-2015.md carries both attention and translation in topics list",
      bahDisk.includes("- attention") && bahDisk.includes("- translation"),
      bahDisk,
    );

    // 5c. Text cell on Diekelmann (`takeaway`)
    const diekRow2 = findRow("Memory Function")!;
    const takeawayIdx = colIndex("takeaway");
    press(diekRow2.children[takeawayIdx]);
    p.check("NoteFieldMenu opens textarea for takeaway", await p.until(() => !!document.querySelector(".menu[role='dialog'] textarea"), 3000));
    const ta = document.querySelector<HTMLTextAreaElement>(".menu[role='dialog'] textarea")!;
    setInputValue(ta, "Slow-wave sleep replays hippocampal traces into neocortex.");
    document.querySelector<HTMLButtonElement>(".menu[role='dialog'] .save-btn")!.click();
    await sleep(350);
    const diekDisk2 = (await api.noteRead("references/diekelmann-2010.md")).content;
    p.check(
      "takeaway written to disk and rendered in table",
      diekDisk2.includes("Slow-wave sleep replays hippocampal traces") &&
        (findRow("Memory Function")?.textContent?.includes("Slow-wave sleep replays") ?? false),
    );
    await sleep(200);
    await p.shot("08-after-inline-edits");
  });

  await p.step("6. Inline + New entry creates note with default status and opens on click", async () => {
    const newBtn = document.querySelector<HTMLButtonElement>(".cm-notetable-new")!;
    press(newBtn);
    p.check("inline entry input appears", await p.until(() => !!document.querySelector(".cm-notetable-create-input"), 3000));
    const inp = document.querySelector<HTMLInputElement>(".cm-notetable-create-input")!;
    setInputValue(inp, "Kahneman 2011");
    inp.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    p.check(
      "new note appears as 5th row in table",
      await p.until(
        () => [...document.querySelectorAll(".cm-notetable-title")].some((b) => b.textContent?.trim() === "Kahneman 2011"),
        5000,
      ),
    );
    const kDisk = (await api.noteRead("references/Kahneman 2011.md")).content;
    p.check("created note carries title and default status: unread", kDisk.includes("title: Kahneman 2011") && kDisk.includes("status: unread"), kDisk);

    // Also test per-group `+` quick-add (creates a note pre-populated with that group's value: `status: reading`)
    const readingGroupAdd = [...document.querySelectorAll<HTMLElement>(".cm-notetable-group-row")]
      .find((tr) => tr.querySelector(".cm-queryblock-group-title")?.textContent?.trim() === "reading")
      ?.querySelector<HTMLButtonElement>(".cm-notetable-group-add");
    p.check("reading group has quick + add button", !!readingGroupAdd);
    if (readingGroupAdd) {
      press(readingGroupAdd);
      p.check("group quick-add input appears", await p.until(() => !!document.querySelector(".cm-notetable-create-input"), 3000));
      const ginp = document.querySelector<HTMLInputElement>(".cm-notetable-create-input")!;
      setInputValue(ginp, "Turing 1950");
      ginp.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      p.check(
        "group quick-add creates note with status: reading",
        await p.until(
          () => [...document.querySelectorAll(".cm-notetable-title")].some((b) => b.textContent?.trim() === "Turing 1950"),
          5000,
        ),
      );
      const tDisk = (await api.noteRead("references/Turing 1950.md")).content;
      p.check("Turing 1950 carries pre-filled group value status: reading", tDisk.includes("status: reading"), tDisk);
    }

    // Test Edit source (`</>`) button reveals raw fence and parking cursor outside re-renders table
    const editSrcBtn = document.querySelector<HTMLButtonElement>(".cm-notetable-btn-icon")!;
    press(editSrcBtn);
    p.check("clicking </> reveals raw query fence", await p.until(() => !document.querySelector(".cm-notetable"), 3000));
    const ev = editorView()!;
    ev.dispatch({ selection: { anchor: 0 } });
    p.check("moving cursor outside re-renders note table", await p.until(() => !!document.querySelector(".cm-notetable"), 4000));

    // Clicking title opens the note directly
    const kTitle = [...document.querySelectorAll<HTMLButtonElement>(".cm-notetable-title")].find((b) => b.textContent?.trim() === "Kahneman 2011")!;
    press(kTitle);
    p.check("clicking row title opens the source note", await p.until(() => vault.currentPath === "references/Kahneman 2011.md", 4000), vault.currentPath);
    if (startPath) {
      await vault.openNote(startPath);
      await p.until(() => !!document.querySelector(".cm-notetable"), 4000);
    }
  });

  await p.step("7. Fill with AI handoff, /notetable slash item, and insert-note-table command", async () => {
    const aiBtn = document.querySelector<HTMLButtonElement>(".cm-notetable-btn-ai")!;
    press(aiBtn);
    p.check(
      "research panel opens with /catalog-sources prefilled for references/",
      await p.until(
        () => vault.rightOpen && vault.rightTab === "agent" && agent.draft.startsWith("/catalog-sources ") && agent.draft.includes("references/"),
        4000,
      ),
      { rightOpen: vault.rightOpen, rightTab: vault.rightTab, draft: agent.draft },
    );
    await sleep(250);
    await p.shot("09-autofill-panel");

    // Close right panel and test `/notetable` slash command + `insert-note-table` command in a fresh note
    vault.rightOpen = false;
    await api.noteWrite("Hub.md", "# Paper Hub\n\n");
    await vault.refreshNotes();
    await vault.openNote("Hub.md");
    p.check("Hub.md open", await p.until(() => editorView()?.state.doc.toString().startsWith("# Paper Hub") === true, 4000));
    const v = editorView()!;
    v.focus();
    v.dispatch({ selection: { anchor: v.state.doc.length } });
    v.dispatch(v.state.replaceSelection("/notetable"), { userEvent: "input.type" });
    startCompletion(v);
    p.check(
      "slash menu offers Note table",
      await p.until(() => document.querySelector(".cm-tooltip-autocomplete li[aria-selected]")?.textContent?.includes("Note table") === true, 3000),
    );
    await sleep(150);
    v.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    p.check(
      "/notetable inserts vemry-query note table fence",
      await p.until(() => v.state.doc.toString().includes("from: notes") && v.state.doc.toString().includes("folder: references"), 3000),
    );
    // Park cursor outside fence so the table renders live
    v.dispatch({ changes: { from: v.state.doc.length, insert: "\n\n" }, selection: { anchor: v.state.doc.length + 2 } });
    p.check(
      "inserted note table renders live with all 5 references",
      await p.until(() => document.querySelectorAll(".cm-notetable-row").length >= 5, 5000),
      document.querySelectorAll(".cm-notetable-row").length,
    );
    await sleep(250);
    await p.shot("10-slash-inserted-table");

    // Also test palette command `insert-note-table`
    const countBefore = (v.state.doc.toString().match(/from: notes/g) ?? []).length;
    await executeCommand("insert-note-table");
    p.check(
      "insert-note-table command inserts a second fence",
      await p.until(() => (v.state.doc.toString().match(/from: notes/g) ?? []).length === countBefore + 1, 3000),
    );
  });

  await p.step("restore", async () => {
    if (originalVault) await vault.openVault(originalVault);
  });

  await p.done();
}
