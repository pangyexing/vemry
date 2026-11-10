// The "readme" probe: the four pictures of the README, staged in the example vault and
// captured — the chapter under study, the Board, the Graph, the write gate. It is how
// docs/assets is made, so a change to the interface or to the example can be followed by
// the same four pictures taken the same way (CONTRIBUTING says how to run it and how the
// captures become the files).
//
// The example's story is told from Wednesday 30 September 2026, and its Board and its
// counts read "tomorrow" and "Sat" only on that day: the clock of this window is pinned
// there for the pass. The interface is put in English and the light palette, a model is
// named so the chat's chip reads as it does in use, and all of it is put back at the end.
// The write gate's picture is a staged request — a real diff of the example's own note,
// shown by the real dialog — not a model's turn: no request is sent anywhere.
import { api, type CustomProvider, type SettingsView } from "$lib/api";
import { setLanguage } from "$lib/i18n/i18n.svelte";
import { agent } from "$lib/stores/agent.svelte";
import { vault } from "$lib/stores/vault.svelte";
import { waiting } from "$lib/stores/waiting.svelte";
import { Probe, sleep } from "./index";

/** The moment the example's own tour reads its dates from. */
const STORY_NOW = "2026-09-30T14:10:00";

/** Pin `new Date()` and `Date.now()` to the story's day, the clock still running from there. */
function pinClock(): () => void {
  const Real = Date;
  const offset = new Real(STORY_NOW).getTime() - Real.now();
  class Pinned extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(Real.now() + offset);
      else super(...(args as ConstructorParameters<typeof Date>));
    }
    static override now() {
      return Real.now() + offset;
    }
  }
  globalThis.Date = Pinned as DateConstructor;
  return () => void (globalThis.Date = Real);
}

const stored = (p: SettingsView["providers"][number]): CustomProvider => ({ id: p.id, name: p.name, base_url: p.base_url, api_key: p.api_key, models: p.models });

const CHAPTER = "papers/vaswani-2017/chapters/01 Scaled dot-product attention.md";
const QUESTIONS = "research/Open Questions.md";
const ASK =
  "In research/Open Questions.md, add one bullet at the end of the list: does a head that always attends to the previous token count as evidence for the offsets claim in Is attention explanation? Use edit_note and change nothing else.";
const BULLET = "- Does a head that always attends to the previous token count as evidence for the offsets claim in [[Is attention explanation#^offsets]]?";

/** The unified diff of one line added after the note's last list item, as the gate would send it. */
function addedBulletDiff(path: string, raw: string): { diff: string; next: string } {
  const lines = raw.replace(/\n$/, "").split("\n");
  const last = lines.reduce((at, l, i) => (l.startsWith("- ") ? i : at), -1);
  const from = Math.max(0, last - 2);
  const to = Math.min(lines.length, last + 4);
  const before = lines.slice(from, last + 1);
  const after = lines.slice(last + 1, to);
  const diff = [
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -${from + 1},${before.length + after.length} +${from + 1},${before.length + after.length + 1} @@`,
    ...before.map((l) => ` ${l}`),
    `+${BULLET}`,
    ...after.map((l) => ` ${l}`),
    "",
  ].join("\n");
  const next = [...lines.slice(0, last + 1), BULLET, ...lines.slice(last + 1)].join("\n") + "\n";
  return { diff, next };
}

export async function runMain() {
  const p = new Probe();
  p.log("readme probe: main window");
  await sleep(1500);
  const originalVault = vault.root;
  const before = await api.settingsGet();
  const unpin = pinClock();

  await p.step("English, the light palette and a named model", async () => {
    const rows: CustomProvider[] = before.providers.map(stored);
    rows.push({ id: "", name: "", base_url: "https://api.deepseek.com", api_key: "readme-probe", models: ["deepseek-flash"] });
    await api.settingsSet({ language: "en", theme: "light", providers: rows, web_search_enabled: true });
    setLanguage("en");
    const s = await api.settingsGet();
    const added = s.providers[s.providers.length - 1];
    await api.settingsSet({ chat_model: { provider: added.id, model: "deepseek-flash" } });
    p.check("the page is light", await p.until(() => !matchMedia("(prefers-color-scheme: dark)").matches));
  });

  await p.step("the example vault, on the day its story is told from", async () => {
    const path = `${await api.probeScratchPath()}/demo-vault`;
    const start = await vault.createExampleVault(path);
    p.check("the example is open", !!start && vault.name === "demo-vault", vault.name);
    vault.leftOpen = true;
    for (const dir of ["journal", "papers", "papers/vaswani-2017", "papers/vaswani-2017/chapters", "projects", "research"]) vault.expandFolder(dir);
    await vault.openNote(CHAPTER, true, true);
    await vault.openNote(QUESTIONS, true, true);
    const chapter = vault.tabs.find((x) => x.path === CHAPTER);
    if (chapter) await vault.activateTab(chapter.id);
    p.check("the chapter is open", await p.until(() => vault.currentPath === CHAPTER));
    // The day's page stood in the preview slot while nothing was open: the pictures have the two notes alone
    for (const tab of vault.tabs.filter((x) => x.path !== CHAPTER && x.path !== QUESTIONS)) await vault.closeTab(tab.id);
    // On the story's day one task is today's and none is late, and five cards are due
    p.check("the counts are the story's", await p.until(() => waiting.counts.cards_due === 5 && waiting.counts.tasks_due > 0, 8000), waiting.counts);
  });

  /** The file tree scrolled to its end in every picture: the week of journal notes, the paper
   *  and the threads are all in view, and the list ends on whole rows. */
  const settleTree = async () => {
    const tree = document.querySelector<HTMLElement>(".tree");
    if (tree) tree.scrollTop = tree.scrollHeight;
    await sleep(300);
  };

  await p.step("hero: a chapter under study, the source embedded block by block", async () => {
    vault.rightOpen = true;
    vault.rightTab = "outline";
    await settleTree();
    // The embeds and the formulas arrive after the note does
    await sleep(2500);
    await p.shot("hero");
  });

  await p.step("kanban: every task in the vault, by state", async () => {
    const other = vault.tabs.find((x) => x.path === QUESTIONS);
    if (other) await vault.closeTab(other.id);
    vault.rightOpen = false;
    await vault.openView("kanban");
    p.check("the Board is on screen", await p.until(() => vault.mainView === "kanban" && document.querySelectorAll(".view .col").length >= 5, 8000));
    // The two columns nothing is waiting in fold to strips, and the three that carry the week have the width
    for (const head of document.querySelectorAll<HTMLButtonElement>(".view .col .col-head")) {
      const title = head.querySelector(".col-title")?.textContent?.trim();
      if ((title === "Unscheduled" || title === "Done") && head.getAttribute("aria-expanded") === "true") head.click();
    }
    p.check("Unscheduled and Done are folded", await p.until(() => document.querySelectorAll(".view .col.collapsed").length === 2));
    await settleTree();
    await sleep(1200);
    await p.shot("kanban");
  });

  await p.step("graph: the same index, drawn as links", async () => {
    await vault.openView("graph");
    p.check("the Graph is on screen", await p.until(() => vault.mainView === "graph" && !!document.querySelector(".view canvas, .view svg"), 8000));
    await settleTree();
    // The layout runs until it is at rest
    await sleep(6000);
    await p.shot("graph");
  });

  await p.step("permission-diff: the write gate", async () => {
    await vault.openNote(QUESTIONS, true, true);
    p.check("the note is open", await p.until(() => vault.currentPath === QUESTIONS));
    const view = vault.tabs.find((x) => x.path.includes("view:"));
    if (view) await vault.closeTab(view.id);
    vault.rightOpen = true;
    vault.rightTab = "agent";
    const raw = (await api.noteRead(QUESTIONS)).content;
    const { diff, next } = addedBulletDiff(QUESTIONS, raw);
    const arg = (o: object) => JSON.stringify(o);
    agent.timeline = [
      { kind: "user", text: ASK },
      { kind: "tool", id: "t1", name: "read_note", args: arg({ path: QUESTIONS }), ok: true, output: "" },
      { kind: "tool", id: "t2", name: "search_notes", args: arg({ query: "offsets" }), ok: true, output: "" },
      { kind: "tool", id: "t3", name: "read_note", args: arg({ path: "research/Is attention explanation.md" }), ok: true, output: "" },
      { kind: "tool", id: "t4", name: "edit_note", args: arg({ path: QUESTIONS }) },
    ];
    agent.running = true;
    agent.turnStartedAt = Date.now() - 10_000;
    agent.pendingPermission = { id: "readme", tool: "edit_note", path: QUESTIONS, kind: "edit", diff, new_content: next };
    p.check("the gate is up, on the change as words to read", await p.until(() => !!document.querySelector(".dialog .pd .add")));
    await settleTree();
    await sleep(1200);
    await p.shot("permission-diff");
    agent.pendingPermission = null;
    agent.running = false;
    agent.turnStartedAt = null;
    agent.timeline = [];
  });

  await p.step("restore", async () => {
    unpin();
    await api.settingsSet({ language: before.language, theme: before.theme, providers: before.providers.map(stored), chat_model: before.chat_model, web_search_enabled: before.web_search_enabled });
    setLanguage(before.language);
    if (originalVault) await vault.openVault(originalVault);
  });

  await p.done();
}
