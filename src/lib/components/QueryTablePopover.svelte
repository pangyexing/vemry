<!-- Anchored popover for an embedded note table's toolbar controls:
  - `group`: pick None, folder, tags, or any frontmatter field to group rows by
  - `columns`: toggle visible columns, reorder them, or add a new frontmatter column
  - `add-column`: quick single-input popover triggered from the table header's `+` button
  Every pick rewrites the underlying `vemry-query` fence cleanly via `onpatch`. -->
<script lang="ts">
  import { t } from "$lib/i18n/i18n.svelte";
  import { isImeKeydown } from "$lib/ime";
  import { clampToViewport, dismissOn } from "$lib/popmenu";
  import { isValidFieldKey, type QuerySourcePatch } from "$lib/views/queryrows";

  interface Props {
    x: number;
    y: number;
    kind: "group" | "columns" | "add-column";
    /** Currently active group key string (`null` = ungrouped). */
    currentGroup: string | null;
    /** Currently active columns in display order. */
    columns: string[];
    /** Candidate column/field keys discovered from the table and vault. */
    availableKeys: string[];
    onpatch: (patch: QuerySourcePatch, keepOpen?: boolean) => void;
    onclose: () => void;
  }
  let { x, y, kind, currentGroup, columns, availableKeys, onpatch, onclose }: Props = $props();

  let el = $state<HTMLElement | null>(null);
  let newColInput = $state<HTMLInputElement | null>(null);
  let clamped = $state({ x: 0, y: 0 });
  let newCol = $state("");
  let colError = $state("");
  // Keep live local copy while toggling/reordering columns inside the open popover
  let activeCols = $state<string[]>([]);
  let seeded = false;
  $effect(() => {
    if (seeded) return;
    seeded = true;
    activeCols = [...columns];
  });

  const groupOptions = $derived.by(() => {
    const out: { key: string; label: string }[] = [
      { key: "folder", label: t("noteTable.colFolder") },
      { key: "tags", label: "tags" },
    ];
    const seen = new Set(["folder", "tags"]);
    for (const k of [...activeCols, ...availableKeys]) {
      const lower = k.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push({ key: k, label: k });
    }
    return out;
  });

  const extraKeys = $derived.by(() => {
    const active = new Set(activeCols.map((c) => c.toLowerCase()));
    return availableKeys.filter((k) => !active.has(k.toLowerCase()));
  });

  $effect(() => {
    clamped = { x, y };
    queueMicrotask(() => {
      if (el) clamped = clampToViewport(el, x, y);
    });
  });
  const dismiss = dismissOn(() => el, () => onclose());
  $effect(() => {
    if (kind === "add-column") newColInput?.focus();
  });

  function commitColumns(next: string[]) {
    activeCols = next;
    onpatch({ columns: next.length ? next : null }, true);
  }

  function toggleCol(key: string) {
    const lower = key.toLowerCase();
    if (activeCols.some((c) => c.toLowerCase() === lower)) {
      commitColumns(activeCols.filter((c) => c.toLowerCase() !== lower));
    } else {
      commitColumns([...activeCols, key]);
    }
  }

  function moveCol(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= activeCols.length) return;
    const next = [...activeCols];
    [next[index], next[to]] = [next[to], next[index]];
    commitColumns(next);
  }

  function addCustomColumn() {
    const k = newCol.trim();
    if (!k) return;
    if (!isValidFieldKey(k)) {
      colError = t("noteTable.badColumnKey");
      return;
    }
    const currentKind = kind;
    colError = "";
    newCol = "";
    const lower = k.toLowerCase();
    if (!activeCols.some((c) => c.toLowerCase() === lower)) {
      const next = [...activeCols, k];
      activeCols = next;
      // When currentKind === "add-column", keepOpen is false so onpatch closes the popover itself.
      onpatch({ columns: next }, currentKind === "columns");
    } else if (currentKind === "add-column") {
      onclose();
    }
  }
</script>

<svelte:window onpointerdowncapture={dismiss.onpointerdowncapture} onkeydowncapture={dismiss.onkeydowncapture} />

<div class="pop" bind:this={el} style:left="{clamped.x}px" style:top="{clamped.y}px" role="dialog" tabindex="-1">
  {#if kind === "group"}
    <div class="pop-title">{t("noteTable.groupBy")}</div>
    <button type="button" class="item" class:current={!currentGroup} onclick={() => onpatch({ group: null }, false)}>
      <span class="check">{!currentGroup ? "✓" : ""}</span>
      <span>{t("noteTable.noGroup")}</span>
    </button>
    <div class="sep"></div>
    <div class="list">
      {#each groupOptions as opt (opt.key)}
        {@const active = currentGroup?.toLowerCase() === opt.key.toLowerCase()}
        <button type="button" class="item" class:current={active} onclick={() => onpatch({ group: opt.key }, false)}>
          <span class="check">{active ? "✓" : ""}</span>
          <span class="lbl">{opt.label}</span>
        </button>
      {/each}
    </div>
  {:else if kind === "columns"}
    <div class="pop-title">{t("noteTable.columns")}</div>
    <div class="list">
      {#each activeCols as col, i (col)}
        <div class="col-row">
          <button type="button" class="item col-toggle current" onclick={() => toggleCol(col)}>
            <span class="check">✓</span>
            <span class="lbl">{col}</span>
          </button>
          <span class="col-move">
            <button type="button" class="mini" disabled={i === 0} aria-label={t("noteTable.moveLeft")} onclick={() => moveCol(i, -1)}>↑</button>
            <button type="button" class="mini" disabled={i === activeCols.length - 1} aria-label={t("noteTable.moveRight")} onclick={() => moveCol(i, 1)}>↓</button>
          </span>
        </div>
      {/each}
      {#if extraKeys.length}
        <div class="sep"></div>
        {#each extraKeys as col (col)}
          <button type="button" class="item" onclick={() => toggleCol(col)}>
            <span class="check"></span>
            <span class="lbl">{col}</span>
          </button>
        {/each}
      {/if}
    </div>
    <div class="sep"></div>
    <div class="add-row">
      <input
        bind:this={newColInput}
        type="text"
        bind:value={newCol}
        placeholder={t("noteTable.addColumnPlaceholder")}
        onkeydown={(e) => {
          if (e.key === "Enter" && !isImeKeydown(e)) {
            e.preventDefault();
            addCustomColumn();
          }
        }}
      />
      <button type="button" class="add-btn" onclick={addCustomColumn}>+</button>
    </div>
    {#if colError}<div class="err">{colError}</div>{/if}
  {:else}
    <div class="pop-title">{t("noteTable.addColumn")}</div>
    <div class="add-row">
      <input
        bind:this={newColInput}
        type="text"
        bind:value={newCol}
        placeholder={t("noteTable.addColumnPlaceholder")}
        onkeydown={(e) => {
          if (e.key === "Enter" && !isImeKeydown(e)) {
            e.preventDefault();
            addCustomColumn();
          }
        }}
      />
      <button type="button" class="add-btn" onclick={addCustomColumn}>{t("common.ok")}</button>
    </div>
    {#if colError}<div class="err">{colError}</div>{/if}
    {#if extraKeys.length}
      <div class="sep"></div>
      <div class="list">
        {#each extraKeys.slice(0, 8) as col (col)}
          <button
            type="button"
            class="item"
            onclick={() => {
              onpatch({ columns: [...activeCols, col] }, false);
            }}
          >
            <span class="check">+</span>
            <span class="lbl">{col}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .pop {
    position: fixed;
    z-index: 250;
    min-width: 190px;
    max-width: 280px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .pop-title {
    font-size: var(--fs-xs);
    color: var(--fg-muted);
    padding: 2px 6px 4px;
    font-weight: 500;
  }
  .list {
    display: flex;
    flex-direction: column;
    max-height: 260px;
    overflow-y: auto;
    padding-bottom: 2px;
  }
  .col-row {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .col-toggle {
    flex: 1;
    min-width: 0;
  }
  .col-move {
    display: inline-flex;
    gap: 1px;
    flex-shrink: 0;
  }
  .mini {
    width: 20px;
    height: 20px;
    border-radius: 4px;
    font-size: var(--fs-xs);
    color: var(--fg-muted);
    display: inline-grid;
    place-items: center;
  }
  .mini:hover:not(:disabled) {
    background: var(--bg-hover);
    color: var(--fg);
  }
  .mini:disabled {
    opacity: 0.3;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 6px;
    text-align: left;
    padding: 5px 8px;
    border-radius: 5px;
    font-size: var(--fs-sm);
    color: var(--fg);
  }
  .item:hover {
    background: var(--bg-hover);
  }
  .item.current {
    color: var(--accent);
  }
  .check {
    width: 12px;
    flex-shrink: 0;
    font-size: var(--fs-xs);
  }
  .lbl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sep {
    height: 1px;
    background: var(--border);
    margin: 3px 2px;
  }
  .add-row {
    display: flex;
    gap: 4px;
    padding: 2px 2px 0;
  }
  .add-row input {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    font-size: var(--fs-xs);
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg);
    color: var(--fg);
  }
  .add-row input:focus {
    outline: none;
    border-color: var(--accent);
  }
  .add-btn {
    padding: 4px 8px;
    border-radius: 5px;
    font-size: var(--fs-xs);
    color: var(--accent);
    font-weight: 600;
    border: 1px solid var(--border);
    background: var(--bg);
  }
  .add-btn:hover {
    background: var(--bg-hover);
  }
  .err {
    font-size: var(--fs-xs);
    color: var(--danger);
    padding: 2px 4px 0;
  }
</style>
