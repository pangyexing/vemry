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
import { agent } from "$lib/stores/agent.svelte";
import { openSettings, settingsUi } from "$lib/stores/settingsUi.svelte";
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
    p.check("six templates are offered", await p.until(() => document.querySelectorAll(".templates input[type=radio]").length === 6));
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
    // a product starts from what is known about its users and its alternatives: research stands beside it, the rest is folded
    const scenes = [...document.querySelectorAll(".welcome-group-label")].map((e) => e.textContent?.trim()).filter(Boolean);
    p.check("research stands beside product, the rest folded", scenes.join() === [t("skillGroup.product"), t("skillGroup.research")].join(), scenes);
    p.check("the welcome's line is the product one", text(".welcome-hint") === t("chat.welcomeBodyProduct"), text(".welcome-hint"));
    if (prefs.chatUnready) {
      p.check("with no model, the setup comes first", !!q(".welcome .setup"));
      p.check("each way in is one button", document.querySelectorAll(".welcome .setup .setup-opt").length === 2);
    } else {
      p.log("a model is configured on this profile: the setup card is not shown");
      p.check("with a model, no setup card", !q(".welcome .setup"));
    }
    await p.shot("onboarding-product-vault");
  });

  await p.step("a vault for investing or for a short drama leads with its own methods", async () => {
    const scenes = () => [...document.querySelectorAll(".welcome-group-label")].map((e) => e.textContent?.trim()).filter(Boolean).join();
    for (const [tpl, line, beside] of [
      ["invest", "chat.welcomeBodyInvest", "research"],
      ["drama", "chat.welcomeBodyDrama", "tidy"],
    ] as const) {
      const start = await vault.createVault(`${await api.probeScratchPath()}-${tpl}`, `probe-${tpl}`, tpl);
      p.check(`${tpl}: the starter note is named`, !!start, start);
      p.check(`${tpl}: the vault's focus is its template`, await p.until(() => prefs.vaultFocus === tpl), prefs.vaultFocus);
      vault.rightOpen = true;
      vault.rightTab = "agent";
      const want = [t(`skillGroup.${tpl}`), t(`skillGroup.${beside}`)].join();
      p.check(`${tpl}: its scene leads, with ${beside} beside it`, await p.until(() => scenes() === want), scenes());
      p.check(`${tpl}: the welcome's line is its own`, text(".welcome-hint") === t(line), text(".welcome-hint"));
      p.check(`${tpl}: three methods under its scene`, document.querySelector(".welcome-groups .welcome-examples")?.querySelectorAll("button.example").length === 3);
      await p.shot(`onboarding-${tpl}-vault`);
    }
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

  await p.step("a round of review ends on how it went and what the week holds", async () => {
    const view = q(".view[role=region]");
    const press = (key: string) => view?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    const question = () => text(".view .card .front");
    // The first card is missed once and comes back at the end; every other is known the first time
    let missed = false;
    // Seven grades: six cards, and the missed one once more. Each next card is turned over as
    // soon as it shows, while the reload after the previous grade may still be on its way —
    // the card has to stay turned over through it
    for (let i = 0; i < 7 && !q(".view .done"); i++) {
      const before = question();
      press(" ");
      await p.until(() => document.querySelectorAll(".view .grade").length === 4, 2000);
      // Long enough for the reload after the previous grade to land: the card must still be turned over
      await sleep(150);
      p.check(`card ${i + 1} is still turned over`, document.querySelectorAll(".view .grade").length === 4);
      press(missed ? "3" : "1");
      missed = true;
      await p.until(() => !!q(".view .done") || question() !== before, 3000);
    }
    p.check("the round ends", await p.until(() => !!q(".view .done"), 3000));
    p.check("it says how many were recalled the first time", text(".view .done").includes(t("reviewView.kept", { kept: 5, total: 6 })), text(".view .done"));
    p.check("and shows the week ahead, a day a column", document.querySelectorAll(".view .week .wd").length === 7);
    p.check("nothing is due any more", await p.until(() => waiting.counts.cards_due === 0), waiting.counts.cards_due);
    await p.shot("onboarding-review-done");
  });

  await p.step("the write dialog opens on the change as words to read", async () => {
    // A request as the gate would send it, set on the store and taken off again: nothing is asked of Rust
    agent.pendingPermission = {
      id: "probe",
      tool: "edit_note",
      path: "research/Open Questions.md",
      kind: "edit",
      new_content: "",
      diff: [
        "--- a/research/Open Questions.md",
        "+++ b/research/Open Questions.md",
        "@@ -8,4 +8,5 @@",
        " What the paper and the thread leave open for me.",
        " ",
        "-- Do the eight heads end up attending at different relative offsets, or is that a story told about a few of them?",
        "+- Do the eight heads end up attending at different relative offsets, or is that a story told about two or three of them?",
        " - Sinusoidal positions against rotary ones: what does rotating the queries and keys buy that adding a vector does not?",
        "+- Does a head that always attends to the previous token count as evidence for the offsets claim?",
        "",
      ].join("\n"),
    };
    p.check("the readable diff is what opens", await p.until(() => !!q(".dialog .pd")));
    p.check("a changed line is one line, with its words marked", document.querySelectorAll(".dialog .pd .mod").length === 1 && !!q(".dialog .pd .mod ins") && !!q(".dialog .pd .mod del"));
    p.check("a new line stands whole", document.querySelectorAll(".dialog .pd .add").length === 1);
    p.check("the footer has four answers", document.querySelectorAll(".dialog footer > .btn.primary").length === 1 && document.querySelectorAll(".dialog footer .split").length === 1 && !text(".dialog footer").includes(t("permission.alwaysAllowVault")));
    await p.shot("onboarding-write-dialog");
    [...document.querySelectorAll<HTMLButtonElement>(".dialog footer .btn")].find((b) => b.textContent?.trim() === t("permission.rawDiff"))?.click();
    p.check("the raw diff is one button away", await p.until(() => !!q(".dialog pre.diff")));
    await p.shot("onboarding-write-dialog-raw");
    agent.pendingPermission = null;
  });

  await p.step("the settings carry the new rows", async () => {
    openSettings("general.theme");
    p.check("General has the appearance and the reminder", await p.until(() => document.body.textContent!.includes(t("settings.theme")) && document.body.textContent!.includes(t("settings.reviewReminder"))));
    await p.shot("onboarding-settings-general");
    openSettings("skills.focus");
    p.check("Skills has the focus and the MCP row", await p.until(() => document.body.textContent!.includes(t("settings.mcp")) && document.body.textContent!.includes(t("settings.skillsFocus"))));
    await p.shot("onboarding-settings-skills");
    settingsUi.open = false;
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
    await vault.openView("today");
    await p.shot("onboarding-light");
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
