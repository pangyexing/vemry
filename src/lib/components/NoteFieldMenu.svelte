<!-- Inline frontmatter cell editor for embedded note tables: supports both
  multi-tag lists (chips with ×, instant add/toggle, live filter) and scalar text
  fields (single-line or multiline text, vault suggestions, one-click switch to
  multi-tag mode). Shares popmenu.ts viewport clamping and dismiss rules with
  FieldValueMenu and TaskDateMenu. -->
<script lang="ts">
  import { t } from "$lib/i18n/i18n.svelte";
  import { isImeKeydown } from "$lib/ime";
  import { clampToViewport, dismissOn } from "$lib/popmenu";
  import type { FrontmatterValue } from "$lib/api";

  interface Props {
    x: number;
    y: number;
    key: string;
    values: string[];
    multi: boolean;
    /** Candidate values seen in the table and across the vault for this key. */
    suggestions: string[];
    number?: boolean;
    /** Save the new frontmatter value (`null` removes the key). `keepOpen` stays open in multi-tag mode. */
    onsave: (value: FrontmatterValue | null, keepOpen?: boolean) => void;
    onclose: () => void;
  }
  let { x, y, key, values, multi, suggestions, number = false, onsave, onclose }: Props = $props();

  let el = $state<HTMLElement | null>(null);
  let input = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  let clamped = $state({ x: 0, y: 0 });
  // Local working state synced from props on mount
  let multiMode = $state(false);
  let selected = $state<string[]>([]);
  let draft = $state("");
  let initialized = false;
  $effect(() => {
    if (initialized) return;
    initialized = true;
    multiMode = multi;
    selected = [...values];
    draft = multi ? "" : (values[0] ?? "");
  });

  const isLongText = $derived(!multiMode && !number && (key.toLowerCase() === "takeaway" || key.toLowerCase() === "summary" || key.toLowerCase() === "notes" || draft.length > 48));

  const filteredSuggestions = $derived.by(() => {
    const q = draft.trim().toLowerCase();
    const pool = [...new Set([...suggestions, ...selected])];
    if (!q) return pool.slice(0, 14);
    return pool.filter((s) => s.toLowerCase().includes(q)).slice(0, 14);
  });

  $effect(() => {
    clamped = { x, y };
    queueMicrotask(() => {
      if (el) clamped = clampToViewport(el, x, y);
    });
  });
  const dismiss = dismissOn(() => el, () => onclose());
  $effect(() => {
    input?.focus();
    if (!multiMode && input && "select" in input) input.select();
  });

  function hasTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return selected.some((v) => v.toLowerCase() === lower);
  }

  function emitTags(next: string[]) {
    selected = next;
    onsave(next.length ? next : null, true);
  }

  function toggleTag(tag: string) {
    const lower = tag.toLowerCase();
    const exists = selected.some((v) => v.toLowerCase() === lower);
    const next = exists ? selected.filter((v) => v.toLowerCase() !== lower) : [...selected, tag];
    emitTags(next);
  }

  function addDraftTag() {
    const v = draft.trim();
    if (!v) return;
    draft = "";
    if (!hasTag(v)) emitTags([...selected, v]);
    else {
      // Exact existing tag typed again: keep selected, just clear input
      input?.focus();
    }
  }

  function commitScalar() {
    const v = draft.trim();
    if (v === "") onsave(null, false);
    else onsave(v, false);
  }

  function switchToMulti() {
    const cur = draft.trim();
    selected = cur ? cur.split(",").map((s) => s.trim()).filter(Boolean) : [...values];
    draft = "";
    multiMode = true;
    queueMicrotask(() => input?.focus());
  }
</script>

<svelte:window onpointerdowncapture={dismiss.onpointerdowncapture} onkeydowncapture={dismiss.onkeydowncapture} />

<div class="menu" bind:this={el} style:left="{clamped.x}px" style:top="{clamped.y}px" role="dialog" aria-label={key} tabindex="-1">
  <div class="menu-head">
    <span class="menu-title">{key}</span>
    {#if !multiMode && !number}
      <button type="button" class="mode-btn" onclick={switchToMulti}>{t("noteTable.asTags")}</button>
    {/if}
  </div>

  {#if multiMode}
    {#if selected.length}
      <div class="selected-tags">
        {#each selected as tag (tag)}
          <span class="sel-chip">
            <span>{tag}</span>
            <button type="button" class="sel-x" aria-label={t("noteTable.removeTag", { tag })} onclick={() => toggleTag(tag)}>×</button>
          </span>
        {/each}
      </div>
    {/if}
    <input
      bind:this={input}
      type="text"
      bind:value={draft}
      placeholder={t("noteTable.addTag")}
      onkeydown={(e) => {
        if (isImeKeydown(e)) return;
        if (e.key === "Enter") {
          e.preventDefault();
          addDraftTag();
        } else if (e.key === "Backspace" && !draft && selected.length) {
          emitTags(selected.slice(0, -1));
        }
      }}
    />
    {#if draft.trim() && !hasTag(draft.trim())}
      <button type="button" class="item create-tag" onclick={addDraftTag}>
        {t("noteTable.createTag", { value: draft.trim() })}
      </button>
    {/if}
    {#if filteredSuggestions.length}
      <div class="list">
        {#each filteredSuggestions as v (v)}
          {@const active = hasTag(v)}
          <button type="button" class="item" class:current={active} onclick={() => toggleTag(v)}>
            <span class="check">{active ? "✓" : ""}</span>
            <span class="item-label">{v}</span>
          </button>
        {/each}
      </div>
    {/if}
  {:else}
    {#if isLongText}
      <textarea
        bind:this={input}
        rows="3"
        bind:value={draft}
        placeholder={t("field.enterValue")}
        onkeydown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !isImeKeydown(e)) {
            e.preventDefault();
            commitScalar();
          }
        }}
      ></textarea>
    {:else}
      <input
        bind:this={input}
        type={number ? "number" : "text"}
        step="any"
        bind:value={draft}
        placeholder={t("field.enterValue")}
        onkeydown={(e) => {
          if (e.key === "Enter" && !isImeKeydown(e)) {
            e.preventDefault();
            commitScalar();
          }
        }}
      />
    {/if}
    {#if filteredSuggestions.length && !isLongText}
      <div class="list">
        {#each filteredSuggestions.slice(0, 10) as v (v)}
          <button type="button" class="item" class:current={v === values[0]} onclick={() => onsave(v, false)}>
            <span class="item-label">{v}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <div class="menu-sep"></div>
  <div class="menu-foot">
    {#if !multiMode}
      <button type="button" class="save-btn" onclick={commitScalar}>{t("common.ok")}</button>
    {:else}
      <button type="button" class="save-btn" onclick={onclose}>{t("common.close")}</button>
    {/if}
    <button type="button" class="danger-btn" onclick={() => onsave(null, false)}>{t("field.remove")}</button>
  </div>
</div>

<style>
  .menu {
    position: fixed;
    z-index: 250;
    min-width: 210px;
    max-width: 340px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .menu-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 4px;
  }
  .menu-title {
    font-size: var(--fs-xs);
    color: var(--fg-muted);
    font-family: var(--font-mono);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mode-btn {
    font-size: var(--fs-xs);
    color: var(--accent);
    padding: 1px 5px;
    border-radius: 4px;
    flex-shrink: 0;
  }
  .mode-btn:hover {
    background: var(--bg-hover);
  }
  .selected-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 2px 4px;
  }
  .sel-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--bg-active);
    color: var(--fg);
    font-size: var(--fs-xs);
  }
  .sel-x {
    color: var(--fg-muted);
    padding: 0 1px;
    line-height: 1;
    font-size: var(--fs-xs);
  }
  .sel-x:hover {
    color: var(--danger);
  }
  .menu input,
  .menu textarea {
    width: 100%;
    padding: 5px 8px;
    font-size: var(--fs-sm);
    font-family: inherit;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg);
    color: var(--fg);
    resize: vertical;
  }
  .menu input:focus,
  .menu textarea:focus {
    outline: none;
    border-color: var(--accent);
  }
  .list {
    display: flex;
    flex-direction: column;
    max-height: 200px;
    overflow-y: auto;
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
  .create-tag {
    color: var(--accent);
    font-weight: 500;
  }
  .check {
    width: 12px;
    flex-shrink: 0;
    font-size: var(--fs-xs);
  }
  .item-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .menu-sep {
    height: 1px;
    background: var(--border);
    margin: 2px 2px;
  }
  .menu-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .save-btn,
  .danger-btn {
    padding: 4px 8px;
    border-radius: 5px;
    font-size: var(--fs-xs);
  }
  .save-btn {
    color: var(--accent);
    font-weight: 500;
  }
  .save-btn:hover,
  .danger-btn:hover {
    background: var(--bg-hover);
  }
  .danger-btn {
    color: var(--danger);
  }
</style>
