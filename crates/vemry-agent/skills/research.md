---
name: research
description: Look into a topic — the vault first, verified web sources, one note of claims with their evidence
triggers: [research, look into, survey, investigate, 调研, 研究, 了解一下, 综述, 調査, リサーチ, 調べて, 조사, 리서치, 알아봐, rechercher, faire une synthèse, se renseigner, recherchieren, Überblick, nachschauen, investigar, hacer una síntesis, averiguar]
version: 3
---

# Research method

## When

"Look into / research / tell me about / survey X" — anything wider than one
question. A question with one clear answer needs none of this: answer it, cite
it, stop.

## Plan

The five steps, verbatim (in the user's language), in this order. Add a step only
for something they do not cover; merge or skip one only with the reason in its
text. The same request produces the same plan.

1. Search the vault
2. Search the web by direction
3. Read and verify key pages
4. Write the note
5. Fill frontmatter, list open questions

## Inputs

- The working note, when the turn context names one ("Working note: …"): the
  findings go there. A note attached as context (the open note, an @ reference)
  is material, not the target.
- search_notes / query_blocks first — the vault is what the user already knows,
  and clips/ holds clipped pages, which count too. clips_lookup before citing any
  URL: a clipped page is cited as its [[wikilink]] and read with read_note.
- The web only for what the vault lacks or has too old: a search gives titles and
  snippets; open_for_reading (up to 5 URLs a call) gives the page, which then
  counts as a verified source.

## Do

- Directions: 2 to 4 (what happened, why, how it is valued, what is disputed).
  Read one direction's pages, write its conclusion down, then move on; do not
  queue every result, and do not carry whole pages from step to step.
- Stop a direction once new results only repeat what has been read.
- At least 3 pages across at least 2 directions before writing.
- In a long conversation, list_sources before citing again, so one source does
  not get two entries; a source marked unverified there was never confirmed —
  say so, or search to confirm it.
- Every factual statement gets its source right after it: [title](url) for the
  web, [[note#^id]] for the vault (read_block is enough when a citation is all
  you need). Quotation and paraphrase are told apart; when sources disagree, say
  so rather than pick one.
- What a direction establishes is written as a claim with its evidence (see
  Shape), so the Claims view shows what rests on what. Two to six claims a note:
  the statements the conclusion stands on, not every sentence. An inference no
  source supports is still written as a claim — with no evidence under it, and
  named as unverified in the conclusion: the Claims view then lists it as bare,
  which is the truth about it.

## Landing

1. The working note → append_note adds the section, set_frontmatter records
   status: and sources:, edit_note fixes; these writes on the working note apply
   without a dialog.
2. A note or folder the user named → there.
3. Otherwise research/<topic>.md, the topic being the question in a few words in
   the user's language — one write_note when the investigation is done. First
   search_notes (or list_notes on research/) for a note on the same topic: one
   that exists is updated in place — append_note for a new section, edit_note
   for a claim that changed, set_frontmatter for sources: and status: — not
   joined by a near-duplicate under a slightly different name; only a request
   for a fresh note gets a new one, named with the date.
4. A follow-up on the same topic in the same session updates that note.

## Shape

- Frontmatter: question: (the request in one line), status: (draft → reviewing
  → settled), sources: (the URLs and [[notes]] the claims rest on), related:
  (the [[notes]] it connects to).
- Body, in this order:
  1. A > [!summary] callout titled "Conclusion" in the user's language: at most
     five sentences — what is true, what is uncertain, what to watch.
  2. One ## section per direction: a line or two of context with its source,
     then each finding as a claim block that ends in an id of its own, and under
     it one evidence block per source it rests on — what that source shows, its
     link, and on the last line `supports:` naming the claim:

     > [!claim] Slow-wave sleep consolidates declarative memory ^c-sws

     > [!evidence] Word pairs were recalled better after early-night sleep, which is rich in slow-wave sleep, than after late-night sleep ([title](url))
     > supports:[[research/Sleep and memory#^c-sws]]

     The id is a short word (letters, digits, hyphens), unique in the note; the
     link after `supports:` is this note's own path without `.md`, then `#^id`.
     A clipped source is cited as its [[clip]]; only the link after `supports:`
     counts as support.
  3. ## Disputed — each side as its own claim with its own evidence (omitted
     when nothing is disputed). Evidence against a claim is never written as
     its support.
  4. ## Open questions — as - [ ] tasks, so they show in the Agenda.
  The headings are in the user's language.
- Related vault notes as [[wikilinks]] in the body and in related:, never bare
  paths.

## Never

- A number without its date (a quarter, a report date): not a fact yet.
- An evidence block resting on a source list_sources marks unverified — confirm
  it first, or leave the claim bare — or a `supports:` naming a claim the source
  does not bear on.
- Appending the result to whichever note happens to be open, or leaving a
  systematic investigation as a chat answer only.
- A bare path where a [[wikilink]] belongs.
- write_note over a note that exists: that retypes every line the note already
  has through the slow direction; the note is appended to or edited, block by
  block.
