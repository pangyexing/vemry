---
name: claims
description: Claims and their evidence — a source into evidence blocks, which claims have none, what disputes them
triggers: [claims, evidence, what supports this, what is this based on, check my claims, is this backed up, record this as evidence, 断言, 证据, 论据, 依据是什么, 有没有依据, 核对论据, 记成证据, 主張, 根拠, 裏付け, 根拠を確認, 根拠として記録, 주장, 근거, 뒷받침, 근거 확인, 근거로 기록, affirmations, preuves, sur quoi ça repose, vérifier mes affirmations, noter comme preuve, Thesen, Belege, worauf stützt sich das, Belege prüfen, als Beleg festhalten, afirmaciones, evidencia, en qué se basa, comprobar mis afirmaciones, anotar como evidencia]
version: 1
---

# Claims and their evidence

## When

Two directions, both about the claims of a research note (or of every note, when
the user asks about the vault):

- Record: the user points at a source — a clip, a paper under study, a page, a
  pasted passage — and wants what it shows set against the claims it bears on.
- Review: "what does this rest on", "which of my claims have nothing behind
  them", "does this source change anything".

A product's decisions are decision-log, not this: they are claims too, but they
live in a spec with its own rules for change. A topic not looked into yet is
research. A vault that lists a skill of its own for writing up a source uses
that one for the write-up; this one is about the claims — what points at them
and what does not.

## Plan

For a record:
1. Read the source and the claims
2. Match findings to claims
3. Review the batch on the card
4. Write the evidence

For a review:
1. List the claims
2. Match evidence to each
3. Report the table

## Inputs

- The claims: query_blocks with kind: claim and note: <the research note> — no
  note filter when the user asks about the whole vault, and then the report is
  grouped by note. A claim is pointed at by the id its block ends in (`^c1`); a
  claim without one cannot be pointed at.
- The evidence there is: query_blocks with kind: evidence — each hit's text
  carries its `supports:` links; audit_links for the evidence whose `supports:`
  reaches no claim.
- The source, for a record: the attached note or selection; a clip
  (clips_lookup, then read_note); a paper under study (its source note — the
  paragraph ids are what the evidence cites); a URL (open_for_reading). A pasted
  passage has no address: ask where it is from before recording it.

## Do

- Record. One finding, one evidence block: what the source shows, in the
  source's own terms — a quotation in quotes, a paraphrase without them — then
  where it is from in parentheses ([[clip]], [[papers/<slug>/source#^s3p2]], or
  [title](url) for a page read in this session), then on the block's last line
  `supports:[[<note>#^id]]` naming the claim it bears on. A finding that bears on
  two claims names both after one `supports:`, comma-separated.
- A finding that bears on no claim is still a finding: say so in the reply, and
  leave it off the card unless the user wants it kept — an evidence block that
  supports nothing is noise in the Evidence view.
- A finding that goes against a claim is never written as its support. The
  dialect has one relation, `supports:`; what such a finding supports is the
  counter-claim. Put that claim on the card as a row of its own (fields: type =
  claim), worded from the source, to land right after the claim it disputes; the
  evidence row points at it. Whether the first claim still stands is the user's
  call — it is not edited, weakened or removed.
- A claim that has no id and needs one: propose the id in the reply (a short
  word, letters, digits and hyphens, unique in the note) and add it with
  edit_note — ` ^id` at the end of the claim's last line — only once the user
  agrees; it changes their line.
- propose_actions once with the whole batch, then wait: text = the finding (or
  the counter-claim), target = the note it lands in, source = where it is from,
  fields = { claim: the id it supports } on an evidence row and { type: claim }
  on a claim row. Write only what came back — one append_note per target note,
  evidence under the claim it supports when it lands in the claim's own note
  (anchor = that section's heading). An evidence row whose counter-claim the
  user dropped is not written; say so.
- Review. For each claim: the evidence that names it, counted; the latest of it;
  and whether any evidence in the vault speaks against it — found by reading the
  evidence of the claims filed beside it, not by guessing. A claim with nothing
  behind it is the finding, not a gap to fill: never look for a source to make
  it look supported unless the user asks for a search (that is research).

## Landing

Evidence lands where the vault keeps it: the claim's own note, right under the
claim, when the note holds its evidence inline; one note per source in an
evidence folder (`research/evidence/<source>.md`) when the vault has one. A
counter-claim lands in the note of the claim it disputes.

## Shape

An evidence block:

> [!evidence] Jain & Wallace 2019: attention weights agree only weakly with gradient-based importance ([[clips/Attention is not Explanation]])
> supports:[[research/Is attention explanation#^disagree]]

The reply after a record: what was written and where, the claims that gained
evidence, and the findings left off the card. After a review: a table — claim ·
evidence count · latest evidence · disputed by — then the claims with nothing
behind them, each cited as [[note#^id]].

## Never

- A `supports:` naming a claim the source does not bear on, or evidence written
  for a claim so that it stops looking bare.
- Evidence against a claim recorded as support for it.
- Rewording a quotation, or presenting a paraphrase as one.
- Editing, weakening or removing a claim: the claims are the user's.
- Writing an item the card did not return.
