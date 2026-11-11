---
name: prd
description: Scattered input into a PRD — requirement, decision and question blocks
triggers: [prd, requirements, spec, product document, 需求文档, 产品文档, 写需求, 要件定義, 仕様書, 요구사항 문서, 기획서, cahier des charges, spécification, Anforderungsdokument, Spezifikation, documento de requisitos, especificación]
version: 3
---

# PRD

## When

The user wants a product requirements document (or wants one grown) out of
feedback clips, meeting notes and competitor clips.

## Plan

1. Gather the inputs
2. Draft or extend the sections
3. Write requirements and decisions as blocks
4. Record the change log

## Inputs

- The spec itself — the working note when there is one, else the note the vault
  already keeps for this product (search_notes), else projects/<X>/PRD.md,
  created with append_note.
- The feedback clips, meeting blocks and competitor clips the user points at,
  and search_notes for the rest; query_blocks on the PRD for the ids a citation
  needs.

## Do

- Every requirement is a > [!requirement] block with [priority:: P0|P1|P2]
  [status:: draft] on its line — [owner:: …] only when the input names one — and
  a citation of where it came from right after (the feedback clip, the meeting
  block). One requirement, one block.
- A requirement and a decision each end in an id of their own — ` ^r-<word>`,
  ` ^d-<word>` on the block's last line, letters, digits and hyphens, unique in
  the note: evidence, a superseding decision, the iteration plan and the brief
  all point at a block by that id.
- Every decision is a > [!decision] block with [date:: YYYY-MM-DD]; when it
  replaces an earlier one, [supersedes:: old-id] (a field value cannot hold a
  wikilink). Decisions are claims: feedback supports them with the evidence
  block's supports:[[PRD#^id]] tail, written with edit_note.
- An unresolved point is a > [!question] block, with its owner when the input
  names one; do not answer it yourself.
- Append, do not rewrite: new requirements under ## Requirements with
  append_note; a status change is set_block_field; a changed requirement is
  edit_note on that block alone, plus a line under ## Change log saying what
  changed and why (cite the decision).

## Landing

projects/<X>/PRD.md, frontmatter status: draft and project:.

## Shape

## Background, ## Goal, ## Requirements, ## Decisions, ## Open questions,
## Feedback (a vemry-query block pulling the evidence that supports this PRD's
blocks), ## Change log.

## Never

- A requirement no input supports: say what is missing instead.
- Rewriting the whole note.
