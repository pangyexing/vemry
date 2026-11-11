---
name: weekly-report
description: The week's review — done, worked on, slipped, next week; a plain report to send on request
triggers: [weekly report, weekly review, this week, week in review, 周报, 周复盘, 本周总结, 週報, 今週のまとめ, 주간 보고, 이번 주 정리, rapport hebdomadaire, bilan de la semaine, Wochenbericht, Wochenrückblick, informe semanal, balance de la semana]
version: 3
---

# Weekly report

## When

"The week's report / review", "what happened this week", the Friday pass over
tasks, claims and loose ends.

## Plan

1. Collect done, slipped and open
2. Read this week's journal
3. Write the review

A report to send — the user asked for a report rather than a review, or said who
reads it — adds:

4. Write the plain version

## Inputs

- The week is Monday to the date in the turn context.
- recent_changes with since: <monday> and kind: done — what was finished;
  query_blocks with task_state: todo and due_before: <today> — what slipped;
  task_state: doing — what is open.
- recent_changes with since: <monday> and no kind, grouped by note — what was
  worked on besides tasks: chapters read, a research note grown, a spec changed.
  Name the notes, never list the blocks.
- query_blocks with kind: claim and with kind: evidence — the claims no
  evidence's supports: names (a research week has those; decisions count too).
- This week's journal notes (journal/<date>.md) — promises made and blockers
  named in prose. Read the ones list_notes on journal/ shows; a day with no
  note is skipped.

## Do

Write the review as one section and append it to the week's note; propose the
write. It is the user's own record, so it keeps its links and handles.

A report to send is a second version, in the reply itself, for the reader the
user named (a manager, an advisor, a team, the public): no wikilinks, no
handles, plain sentences — the user copies it. When nobody asked for one, end
with one line offering it and stop.

## Landing

journal/<year>-W<week>.md, created if missing, via append_note.

## Shape

Done (each task cited as [[note#^id]]) → Worked on (the notes, as [[links]]) →
Blocked / slipped → Next week. Each version under a page.

## Never

- Marking anything done on the user's behalf.
- Writing the plain-text version into the vault.
- Next week's items invented: they are the open tasks and what the journal
  promised, and the user picks among them.
