<script lang="ts">
  // A diff laid out for reading (views/prosediff.ts): the note's own text in the reading
  // face, a changed line shown once with the words that went struck and the words that
  // came in the accent, whole new and whole removed lines on their tinted grounds, and a
  // gap where lines were left out. The marks are DiffLines' own — the same ink on the same
  // grounds — so "added" and "removed" look alike wherever a diff is read; what differs is
  // that nothing here is a patch's syntax. Inside the caller's scroller, like DiffLines.
  import type { ProseLine } from "$lib/views/prosediff";

  let { lines }: { lines: ProseLine[] } = $props();
</script>

<div class="pd">
  {#each lines as line, i (i)}
    {#if line.kind === "gap"}
      <div class="gap" aria-hidden="true">⋯</div>
    {:else if line.kind === "mod"}
      <!-- The newline is part of each line, so a copied selection comes out as the text it is -->
      <div class="ln mod">{#each line.segs as seg, j (j)}{#if seg.mark === "add"}<ins>{seg.text}</ins>{:else if seg.mark === "del"}<del>{seg.text}</del>{:else}{seg.text}{/if}{/each}{"\n"}</div>
    {:else}
      <div class="ln {line.kind}">{line.text + "\n"}</div>
    {/if}
  {/each}
</div>

<style>
  .pd {
    padding: 6px 0;
    font-size: var(--fs-sm);
    line-height: 1.65;
  }
  .ln {
    padding: 0 12px 0 10px;
    border-left: 2px solid transparent;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    /* An empty line keeps its height: a paragraph break is part of what is being read */
    min-height: 1.65em;
  }
  .ctx {
    color: var(--fg-muted);
  }
  /* A whole line: the ground says which way it goes, the bar at its edge says it again for a glance down the margin */
  .add {
    background: var(--diff-add-bg);
    color: var(--accent);
    border-left-color: var(--accent);
  }
  .del {
    background: var(--diff-del-bg);
    color: var(--fg);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--danger) 70%, transparent);
    border-left-color: color-mix(in srgb, var(--danger) 70%, transparent);
  }
  /* A changed line reads in the body ink; only the words that moved carry a mark */
  .mod {
    color: var(--fg);
    border-left-color: var(--accent);
  }
  ins {
    background: var(--diff-add-bg);
    color: var(--accent);
    text-decoration: none;
    border-radius: 2px;
  }
  del {
    background: var(--diff-del-bg);
    color: var(--fg);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--danger) 70%, transparent);
    border-radius: 2px;
  }
  .gap {
    text-align: center;
    color: var(--fg-muted);
    font-size: var(--fs-xs);
    line-height: 1.4;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
