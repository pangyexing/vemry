---
name: catalog-sources
description: Catalog PDFs, web links, clips or reference notes into structured frontmatter and a live note table
triggers: [catalog, catalog sources, literature table, source table, fill metadata, bibliography, organize sources, 文献建档, 整理来源, 补全元数据, 文献表, 文献库, 文献整理, 整理文献, ソース整理, 文献一覧, 문헌 정리, 자료 정리, cataloguer, bibliographie, Literatur, Quellen, catalogar, bibliografía]
version: 1
---

# Catalog sources

## When

The user drops in PDFs, pastes paper or article URLs, imports references, clips
pages, or points at a folder (such as `references/` or `clips/`) and wants them
organised into structured source notes with consistent metadata, tags and
takeaways so a live note table shows them grouped and scannable.

For reading a single paper in full chapter by chapter, use `study`. For a
narrative synthesis with claims and evidence, use `research`.

## Plan

1. Inspect existing sources and column vocabulary
2. Import or read uncatalogued sources
3. Fill frontmatter metadata and tags
4. Ensure the live source table

## Inputs

- First call `query_notes` on the target folder (default `references/`, or the
  folder named by the user / the note table in the current note) to see which
  source notes already exist, which columns are used, and which tag values
  (`topics`, `methods`, `status`) already appear. Reuse existing tag spellings
  instead of inventing near-duplicates.
- Handle each kind of source:
  - **Web or arXiv URL**: check `clips_lookup` first. If not yet clipped, call
    `import_page` (for arXiv, always the HTML version `https://arxiv.org/html/<id>`)
    landing in `<folder>/<slug>.md` with the frontmatter keys you already know,
    then read part 1 with `read_note` to extract accurate `authors`, `year`,
    `venue`, `topics`, `methods` and `takeaway`.
  - **PDF or attachment file**: check with `list_files` if the user pointed at a
    folder, then read with `read_file`. Create `<folder>/<slug>.md` via
    `write_note` carrying frontmatter, an embed `![[path/to/file.pdf]]` (so the
    reader can open or translate it side by side), and an empty `## Notes`
    section for the reader's own notes.
  - **Existing notes in the folder** (BibTeX imports, clips, or drafts): inspect
    `query_notes` results first; read with `read_note` only the notes that are
    missing one or more target columns.
- Process sources in small batches and never carry full source texts from one
  source to the next.

## Do

- Fill only missing columns unless the user explicitly asks to revise existing
  values. Use `set_frontmatter` one key at a time on existing notes so every
  diff stays small and easy to review.
- Keep frontmatter consistent with the table's columns (default set when none
  is specified):
  - `authors`: short citation form (`Vaswani et al.`, `Le Guin`)
  - `year`: 4-digit year string, only when stated in the source
  - `venue`: journal, conference, publisher or site domain when stated
  - `topics`: YAML list of 1–3 concise theme tags (reusing existing values)
  - `methods`: YAML list of 1–2 approach or study-type tags when applicable
  - `takeaway`: 1–2 concise sentences stating what the source actually claims or
    finds, grounded strictly in the text you read, in the user's language
  - `status`: set `unread` only when absent on a new or unstarted source
  - `source`: URL when the source came from the web
- If the open note or working note does not yet have a live note table for this
  folder (or the user asked to build one), append a `vemry-query` note table
  using `append_note`:

  ```vemry-query
  from: notes
  folder: references
  view: table
  columns: authors, year, topics, methods, takeaway, status
  group: topics
  sort: year desc
  ```

- If a source's text could not be read (for example a scanned PDF with no text
  layer or a URL the user declined), note it clearly in your reply and leave
  unknown fields empty rather than guessing.

## Landing

1. Target folder named by the user or by the note table in context → there.
2. Otherwise `references/` for papers, PDFs and bibliography entries; keep
   existing clips in `clips/` in place unless the user asks to move them.
3. The live note table lands in the working note or hub note the user named.

## Never

- Overwrite frontmatter values the user already filled unless they asked to.
- Invent `authors`, `year`, `venue` or `takeaway` from memory when the source
  text was not read.
- Mark a source `reading`, `cited` or `done`, or write the user's `## Notes` or
  critique for them — reading progress and judgement belong to the reader.
- Rewrite the whole body of an existing reference or clip note with `write_note`
  when `set_frontmatter` is all that is needed.
