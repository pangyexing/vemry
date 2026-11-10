// The "onboarding" probe: what a first launch meets. The welcome page's way into the
// example vault, a vault created from a template (its starter note, its block types, the
// methods the research panel leads with), the chat's model setup when nothing can be sent
// to, a rename in the file tree taking its links along, the Today view with the rail's
// counts of what waits, a note exported as a page, and the appearance setting. Everything is written into
// scratch folders, and the user's own vault is reopened at the end. On a profile that has
// no vault yet (a fresh config directory) the welcome page itself is part of the pass.
import { api } from "$lib/api";
import { noteBodyHtml, notePageHtml } from "$lib/exportnote";
import { t } from "$lib/i18n/i18n.svelte";
import { prefs } from "$lib/stores/prefs.svelte";
import { vault } from "$lib/stores/vault.svelte";
import { vaultDialog } from "$lib/stores/vaultDialog.svelte";
import { waiting } from "$lib/stores/waiting.svelte";
import { Probe, sleep } from "./index";

const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);
const text = (sel: string) => q(sel)?.textContent?.trim() ?? "";

export async function runMain() {
  const p = new Probe();
  p.log("onboarding probe: main window");
  await sleep(1500);
  const originalVault = vault.root;

  await p.step("the welcome page offers the example vault", async () => {
    if (vault.root) {
      p.log("skipped: a vault is already open on this profile");
      return;
    }
    p.check("the example line is there", text(".example-link") === t("app.exampleVaultLink"), text(".example-link"));
    await p.shot("onboarding-welcome");
  });

  await p.step("the new-vault dialog asks what the vault is for", async () => {
    const asked = vaultDialog.askCreate("/tmp/vemry-probe-dialog", "probe");
    p.check("four templates are offered", await p.until(() => document.querySelectorAll(".templates input[type=radio]").length === 4));
    document.querySelector<HTMLInputElement>('.templates input[value="product"]')?.click();
    p.check("the choice lands in the store", await p.until(() => vaultDialog.template === "product"), vaultDialog.template);
    await p.shot("onboarding-template-dialog");
    vaultDialog.answer(null);
    p.check("cancelling answers with nothing", (await asked) === null);
  });

  await p.step("a vault created for product work starts with its note, types and methods", async () => {
    const path = await api.probeScratchPath();
    const start = await vault.createVault(path, "probe", "product");
    p.check("the starter note is named", !!start, start);
    if (start) await vault.openFile(start);
    p.check("the starter note is open", await p.until(() => vault.currentPath === start), vault.currentPath);
    const types = await api.typeExamplesList();
    const installed = types.filter((x) => x.installed).map((x) => x.name).sort();
    p.check("its four block types are installed", installed.join() === "decision,hypothesis,question,requirement", installed);
    p.check("the vault leads with product work", await p.until(() => prefs.vaultFocus === "product"), prefs.vaultFocus);
    vault.rightOpen = true;
    vault.rightTab = "agent";
    p.check("the welcome's first scene is product", await p.until(() => text(".welcome-group-label") === t("skillGroup.product")), text(".welcome-group-label"));
    if (prefs.chatUnready) {
      p.check("with no model, the setup comes first", !!q(".welcome .setup"));
      p.check("each way in is one button", document.querySelectorAll(".welcome .setup .setup-opt").length === 2);
    } else {
      p.log("a model is configured on this profile: the setup card is not shown");
      p.check("with a model, no setup card", !q(".welcome .setup"));
    }
    await p.shot("onboarding-product-vault");
  });

  await p.step("the example vault opens on its tour, and a rename takes its links along", async () => {
    const path = `${await api.probeScratchPath()}-example`;
    const start = await vault.createExampleVault(path);
    p.check("the example names its tour", start === "Start Here.md", start);
    if (start) await vault.openFile(start);
    p.check("the tour is open", await p.until(() => vault.currentPath === "Start Here.md"), vault.currentPath);
    p.check("the example has its notes", vault.notes.length > 20, vault.notes.length);
    await p.shot("onboarding-example");
    const before = (await api.noteRead("Start Here.md")).content;
    p.check("the tour links to the reading queue", before.includes("[[Reading Queue]]"));
    await vault.renamePath("projects/Reading Queue.md", "projects/Reading List.md");
    const after = (await api.noteRead("Start Here.md")).content;
    p.check("the link follows the rename", after.includes("[[Reading List]]") && !after.includes("[[Reading Queue]]"));
    p.check("the open note shows the new spelling", await p.until(() => vault.currentContent.includes("[[Reading List]]")));
    await vault.undoFileOp();
    const undone = (await api.noteRead("Start Here.md")).content;
    p.check("undoing the rename restores the link", undone === before);
  });

  await p.step("the example has a day's page, and the rail counts what waits behind its views", async () => {
    await vault.openView("today");
    p.check("the Today view is on screen", await p.until(() => vault.mainView === "today" && !!q(".view section")), vault.mainView);
    // The example's week is long past, so every card it holds is due: six cards, and not the
    // two deck notes' headings and intros with them
    p.check("six cards are due", await p.until(() => waiting.counts.cards_due === 6), waiting.counts);
    p.check("tasks are waiting", waiting.counts.tasks_due > 0, waiting.counts.tasks_due);
    p.check("the inbox counts its captures", waiting.counts.inbox === 5, waiting.counts.inbox);
    const badges = [...document.querySelectorAll(".abar .badge")].map((b) => b.textContent);
    p.check("the rail carries both counts", badges.length === 2 && badges.includes("6"), badges);
    // Cards, tasks, chapters to retell, claims with nothing behind them, captures to file
    p.check("each kind of work has its section", await p.until(() => document.querySelectorAll(".view section").length === 5), document.querySelectorAll(".view section").length);
    await p.shot("onboarding-today");
    await vault.openView("review");
    p.check("the Review view opens on a card", await p.until(() => !!q(".view .card")));
    await p.shot("onboarding-review");
  });

  await p.step("a note leaves the app as one self-contained page", async () => {
    // The chapter has formulas, a table of notation and embeds of the source's blocks
    const path = "papers/vaswani-2017/chapters/01 Scaled dot-product attention.md";
    const raw = (await api.noteRead(path)).content;
    const page = await notePageHtml(raw, path, "Scaled dot-product attention", "en");
    const body = page.slice(page.indexOf("<body>"));
    p.check("its heading is a real heading", /<h1[ >]/.test(body));
    p.check("its formulas are MathML", body.includes("<math") && !body.includes("katex-html"));
    p.check("nothing in it needs the app", !body.includes("data-asset") && !body.includes("data-url") && !body.includes("md-copy") && !body.includes("data-wiki"));
    // The chapter embeds four passages of the paper: each is written out under the paper's name
    p.check("an embedded passage is quoted in full", body.includes("We compute the dot products of the query") && !body.includes("⧉"), (body.match(/<blockquote/g) ?? []).length);
    p.check("it carries the app's rules for rendered Markdown", page.includes(".md-body") && page.includes("--accent:"));
    p.check("and none of the dark palette", !page.includes("prefers-color-scheme"));
    // Kept beside the notes for a look: a file that is not Markdown is no note
    await api.fileWrite("exported.html", page);
    p.log(`exported ${page.length} chars to ${vault.root}/exported.html`);
    // The rich-text copy is the same body, checked here without the copy itself: a probe leaves the clipboard alone
    const rich = await noteBodyHtml(raw, path);
    p.check("the rich text is the same rendering, without a page around it", rich.includes("<h1") && !rich.includes("<style") && body.includes(rich.slice(0, 200)));
  });

  await p.step("the appearance setting turns every page light or dark", async () => {
    const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
    const before = (await api.settingsGet()).theme;
    await api.settingsSet({ theme: "light" });
    p.check("light is light", await p.until(() => !dark()));
    await api.settingsSet({ theme: "dark" });
    p.check("dark is dark", await p.until(() => dark()));
    await p.shot("onboarding-dark");
    await api.settingsSet({ theme: before });
  });

  await p.step("restore", async () => {
    if (originalVault) await vault.openVault(originalVault);
  });

  await p.done();
}
