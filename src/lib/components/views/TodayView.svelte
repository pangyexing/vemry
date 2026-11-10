<script lang="ts">
  import { type BlockHit } from "$lib/api";
  import { executeCommand } from "$lib/commands/registry";
  import { i18n, t, tn } from "$lib/i18n/i18n.svelte";
  import { skillTitleByName } from "$lib/skills";
  import { agent } from "$lib/stores/agent.svelte";
  import { vault } from "$lib/stores/vault.svelte";
  import { waiting } from "$lib/stores/waiting.svelte";
  import { cliptip } from "$lib/cliptip";
  import { fieldOfLower } from "$lib/views/queryrows";
  import { dueLabel, isClosed, taskStateIconSvg, toggleTask, type TaskRow } from "$lib/views/tasks";
  import { commitTaskWrite } from "$lib/views/taskwrite";
  import { loadToday, type TodayRows } from "$lib/views/today";
  import ViewHeader from "./ViewHeader.svelte";
  import ViewEmpty from "./ViewEmpty.svelte";

  // ---- The Today view: what is waiting, whoever is asking. Someone studying comes back
  // for the cards that fall due and the chapters not retold; someone researching, for the
  // claims nothing stands behind; someone building a product, for today's tasks; and
  // everyone for the AI changes not looked at yet and the captures not filed. Each is a
  // section that is there only when it has something in it, with one way on to the view
  // that owns it. Nothing here is stored: the lists are queries (views/today.ts), the
  // counts are the three the activity bar's badges read (stores/waiting.svelte.ts).
  let rows = $state.raw<TodayRows | null>(null);
  // With events firing in quick succession an older response may arrive later: only the newest one lands
  let loadSeq = 0;

  async function load() {
    const seq = ++loadSeq;
    try {
      const next = await loadToday();
      if (seq === loadSeq) rows = next;
    } catch (e) {
      vault.error = String(e);
    }
  }

  $effect(() => {
    void vault.indexVersion;
    void load();
  });

  /** A list shows this many rows; the rest is a count on the door to the view that owns them. */
  const CAP = 8;

  const counts = $derived(waiting.counts);
  const pending = $derived(vault.pendingVault);
  const dayLine = $derived(new Intl.DateTimeFormat(i18n.locale, { weekday: "long", month: "long", day: "numeric" }).format(new Date()));
  const taskCount = $derived((rows?.overdue.length ?? 0) + (rows?.dueToday.length ?? 0));
  const nothing = $derived(
    rows !== null && counts.cards_due === 0 && taskCount === 0 && rows.chapters.length === 0 && rows.bareClaims.length === 0 && pending.blocks === 0 && counts.inbox === 0,
  );

  const open = (hit: BlockHit) => vault.openBlockAt(hit.note, hit.block.span.start);
  const view = (id: string) => void executeCommand(id);

  /** The write funnel the task views share (the dirty guard, a requery on a stale span). */
  function toggle(e: Event, r: TaskRow) {
    e.stopPropagation();
    void commitTaskWrite(r.hit, t("task.act.toggle"), () => toggleTask(r.hit), load);
  }

  /** "File the inbox" as the composer's method: the user sends it, with whatever they add. */
  function fileInbox() {
    agent.draft = "/tidy-inbox ";
    void executeCommand("focus-agent");
  }
</script>

{#snippet taskRow(r: TaskRow, late: boolean)}
  <li>
    <div
      class="row"
      role="button"
      tabindex="0"
      onclick={() => void open(r.hit)}
      onkeydown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && void open(r.hit)}
    >
      <button class="check" aria-label={t("task.toggleDone")} onclick={(e) => toggle(e, r)}>
        {@html taskStateIconSvg(r.state)}
      </button>
      <span class="text" class:closed={isClosed(r.state)} lang={vault.noteById.get(r.hit.note)?.lang ?? undefined} dir="auto" use:cliptip={r.text}>{r.text}</span>
      <span class="when" class:late>{r.due ? dueLabel(r.due, late, "short") : ""}</span>
      <span class="from">{r.hit.note_title}</span>
    </div>
  </li>
{/snippet}

{#snippet more(n: number, command: string)}
  {#if n > 0}
    <li><button class="more" onclick={() => view(command)}>{t("todayView.more", { n })}</button></li>
  {/if}
{/snippet}

<div class="view">
  <ViewHeader title={t("view.today")} total={dayLine} />
  <div class="body">
    <div class="list">
      {#if nothing}
        <ViewEmpty>{t("todayView.empty")} {t("todayView.emptyHint")}</ViewEmpty>
      {/if}
      {#if counts.cards_due > 0}
        <section>
          <header>
            <h3>{tn("todayView.cards", counts.cards_due)}</h3>
            <button class="go primary" onclick={() => view("view-review")}>{t("todayView.startReview")}</button>
          </header>
        </section>
      {/if}
      {#if rows && taskCount > 0}
        <section>
          <header>
            <h3>{t("todayView.tasks")}<span class="n">{taskCount}</span></h3>
            <button class="go" onclick={() => view("view-agenda")}>{t("view.agenda")} →</button>
          </header>
          {#if rows.overdue.length}
            <h4 class="late">{t("agenda.overdue")}</h4>
            <ul>
              {#each rows.overdue.slice(0, CAP) as r (r.key)}{@render taskRow(r, true)}{/each}
              {@render more(rows.overdue.length - CAP, "view-agenda")}
            </ul>
          {/if}
          {#if rows.dueToday.length}
            <h4>{t("agenda.today")}</h4>
            <ul>
              {#each rows.dueToday.slice(0, CAP) as r (r.key)}{@render taskRow(r, false)}{/each}
              {@render more(rows.dueToday.length - CAP, "view-agenda")}
            </ul>
          {/if}
        </section>
      {/if}
      {#if rows?.chapters.length}
        <section>
          <header>
            <h3>{tn("todayView.chapters", rows.chapters.length)}</h3>
          </header>
          <ul>
            {#each rows.chapters.slice(0, CAP) as h (h.note)}
              <li>
                <button class="row plain" onclick={() => void vault.openNote(h.note)}>
                  <span class="text">{h.note_title}</span>
                  <span class="when">{fieldOfLower(h, "status") ?? ""}</span>
                </button>
              </li>
            {/each}
            {#if rows.chapters.length > CAP}
              <li><span class="more still">{t("todayView.more", { n: rows.chapters.length - CAP })}</span></li>
            {/if}
          </ul>
        </section>
      {/if}
      {#if rows?.bareClaims.length}
        <section>
          <header>
            <h3>{tn("todayView.claims", rows.bareClaims.length)}</h3>
            <button class="go" onclick={() => view("view-claims")}>{t("view.claims")} →</button>
          </header>
          <ul>
            <!-- A user may write the same explicit ^id twice, so it cannot be a keyed-each key -->
            {#each rows.bareClaims.slice(0, CAP) as c, i (i)}
              <li>
                <button class="row plain" onclick={() => void open(c.hit)}>
                  <span class="text" use:cliptip={c.text}>{c.text}</span>
                  <span class="from">{c.hit.note_title}</span>
                </button>
              </li>
            {/each}
            {@render more(rows.bareClaims.length - CAP, "view-claims")}
          </ul>
        </section>
      {/if}
      {#if pending.blocks > 0}
        <section>
          <header>
            <h3>{tn("todayView.pending", pending.blocks)}</h3>
            <button class="go" onclick={() => view("provenance-review-start")}>{t("cmd.provenance-review-start.title")}</button>
          </header>
        </section>
      {/if}
      {#if counts.inbox > 0}
        <section>
          <header>
            <h3>{tn("todayView.inbox", counts.inbox)}</h3>
            <button class="go" onclick={fileInbox}>{skillTitleByName("tidy-inbox")}</button>
            <button class="go" onclick={() => void vault.openNote("inbox.md")}>{t("todayView.openInbox")}</button>
          </header>
        </section>
      {/if}
    </div>
  </div>
</div>

<style>
  .view {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    padding: 10px 20px 30px;
  }
  /* One column, narrower than a list view's: this is a page to take in at a glance, not a table to scan */
  .list {
    max-width: 46em;
    margin: 0 auto;
  }
  /* A section is a line of what waits and the way on; a list under it only where the things have names */
  section {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 10px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
  }
  h3 {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-md);
    font-weight: 600;
  }
  .n {
    margin-left: 8px;
    font-weight: 400;
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
  }
  h4 {
    margin: 8px 0 2px;
    padding: 0 8px;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--fg-muted);
  }
  h4.late {
    color: var(--danger);
  }
  .go {
    flex-shrink: 0;
    font-size: var(--fs-sm);
    color: var(--accent);
    padding: 3px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    white-space: nowrap;
  }
  .go:hover {
    border-color: var(--accent);
    background: var(--bg-hover);
  }
  /* The one filled button on the page: the thing that takes a minute and is gone if left */
  .go.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg);
  }
  .go.primary:hover {
    background: color-mix(in srgb, var(--accent) 88%, var(--fg));
  }
  ul {
    list-style: none;
    margin-top: 6px;
  }
  .row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 12em);
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: var(--fs-sm);
    line-height: 1.5;
    text-align: left;
    cursor: pointer;
  }
  .row.plain {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .row:hover {
    background: var(--bg-hover);
  }
  .check {
    padding: 2px;
    border-radius: 4px;
    display: inline-flex;
  }
  .check :global(svg) {
    width: 15px;
    height: 15px;
    display: block;
  }
  .check:hover {
    background: var(--bg-active);
  }
  .check:hover :global(.vstate) {
    color: var(--accent);
  }
  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: start;
  }
  .text.closed {
    color: var(--fg-muted);
    text-decoration: line-through;
  }
  .when,
  .from {
    font-size: var(--fs-xs);
    color: var(--fg-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .when.late {
    color: var(--danger);
  }
  .from {
    text-align: end;
  }
  .more {
    padding: 2px 8px;
    font-size: var(--fs-xs);
    color: var(--fg-muted);
  }
  button.more:hover {
    color: var(--accent);
  }
</style>
