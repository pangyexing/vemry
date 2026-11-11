---
name: drama-check
description: Check a short drama's episodes — contradictions, weak hooks, setups never paid off, every finding citing its lines
triggers: [continuity check, check the hooks, check the episodes, plot holes, pacing check, 连贯性检查, 钩子检查, 查剧本, 检查前后矛盾, 伏笔, 节奏检查, 整合性チェック, 矛盾を確認, 引きを確認, 伏線, 연속성 점검, 모순 확인, 훅 점검, 복선, vérifier la continuité, vérifier les accroches, incohérences, Kontinuität prüfen, Hooks prüfen, Logikfehler, comprobar la continuidad, comprobar los ganchos, incoherencias]
version: 1
---

# Check continuity and hooks

## When

"Check the continuity / the hooks / the pacing" of a short drama, after a batch
of episodes or before a shoot. It reports what does not hold together; it
rewrites nothing. Writing or rewriting an episode is drama-script.

## Plan

1. Read the bible and the plan
2. Read the episodes in order
3. Report the findings

## Inputs

- The bible and the plan (read_note): what is true in this story, and what each
  episode was meant to do.
- The episodes, in order (list_notes on the title's episodes folder): the range
  the user named, else all of them. Ten at a time — the findings of a batch are
  written down before the next is read, and only what later episodes can
  contradict is carried over: who knows what, who is where, what was promised.

## Do

Look for these, and report only what the notes themselves show:

- Continuity: a character knows what they have not yet learnt; a name, an age, a
  job or a relationship differs from the bible; the time of day or the order of
  days does not follow; an object or an injury appears or vanishes; a place the
  bible does not have.
- Plan against script: an episode that does not do its line's beat, or ends on
  another hook than the one planned.
- Hooks: an episode that ends with nothing open; an opening that does not pick
  up the hook before it; an episode before a paid one whose hook the viewer can
  already answer.
- Pacing: an episode in which nothing turns; three in a row that turn the same
  way; an episode well over its length (count the dialogue).
- Setups and payoffs: something planted and never used; something used that
  was never planted.
- Voice: a line that does not sound like its speaker as the bible describes
  them.

Each finding names its kind and the place that shows it — both places, when
two disagree — cited as [[note#^id]] or by the handle read_note showed, and
stops there: no line is rewritten and no fix is written into an episode.
Whether the story is good is not a finding.

The check ends with the report. Its last line offers, in a sentence, to list
the findings as tasks; no card is raised and nothing is written in the turn
that checks. When the user then says yes, the findings become one - [ ] line
each, citing its places and saying what is wrong, not how to fix it, appended
under a fixes heading in the plan (propose the write); and the episodes that
came through with no finding have their status in the plan set to checked
(set_block_field).

## Landing

The reply. The plan note only for the tasks and the statuses the user asked for.

## Shape

A table — episode · kind · what is wrong · where (the citations) — in the
order of the episodes, then the count of each kind, then the episodes with no
finding.

## Never

- A rewritten line, scene or ending.
- A finding with no place cited, a contradiction with only one of its two
  sides cited, or a finding about taste.
- Marking an episode checked that was not read in full.
- A card, a task or any write the user did not ask for after seeing the report.
