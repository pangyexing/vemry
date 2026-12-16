---
name: daily-start
description: The morning start — what is overdue, due and waiting today, narrowed to three things
triggers: [start my day, today, this morning, what should I do, 今日启动, 今天做什么, 早上好, 今日の予定, 一日を始める, 하루 시작, 오늘 할 일, commencer ma journée, quoi faire aujourd'hui, Tagesstart, was steht heute an, empezar el día, qué hago hoy]
version: 3
---

# Daily start

## When

"Start my day", "what should I do today", the morning routine.

## Plan

None — a two-step routine needs no plan card.

## Inputs

All of these in one round of calls, not one at a time. Dates are read and
written as YYYY-MM-DD; today is the date in the turn context.

- The tasks: query_blocks with kind: task — task_state: todo and due_before:
  <today> for the overdue and due-today ones; task_state: doing for what is in
  progress. If the user attached a view (@ the Agenda), that is the table — do
  not query it again.
- Yesterday's journal note (journal/<yesterday>.md): anything it said would be
  done today. Read it only when list_notes on journal/ shows it — a day with no
  note is not an error to run into, and not something to mention.
- What else is waiting — the things the Today view counts, a count each:
  - cards due: aggregate_blocks with tag: card, field: "due < <tomorrow>" and
    group_by: note;
  - chapters not retold yet: query_blocks with tag: chapter and text:
    "#chapter", keeping the ones whose status is unread or reading;
  - captures not filed: query_blocks with note: inbox.md (counting its task and
    list_item blocks);
  - claims with nothing behind them: query_blocks with kind: claim and with
    kind: evidence — a claim whose id no evidence's supports: names (a decision
    is a claim too).

  A vault holds only some of these; an empty result is skipped, not reported.

## Do

- Propose three things for today. A thing is a task that already exists (cited
  as [[note#^id]]), a new one the journal promised, or a waiting item when it
  outweighs the tasks — "review the 12 cards due", "retell [[the chapter]]",
  "file the 9 captures", "[[the claim]] has nothing behind it yet". What the
  vault is for decides the mix: VEMRY.md and what was worked on yesterday say
  whether this is a day of reading, of research or of shipping. A waiting item
  is not listed just because it exists.
- Ask before adding more than three: a start is a focus, not a list of
  everything.
- When the user confirms, schedule the chosen tasks for today with update_task
  (scheduled: <today>); a new one goes into today's journal note with
  append_note as - [ ] text. A waiting item is not written anywhere: it is
  named in the reply with its link, and the user opens it.

## Landing

journal/<today>.md (created if missing) for a new task; a scheduled task stays in
its own note. Nothing else is written.

## Shape

The reply: the three items, one line each; then at most one line for whatever
else is waiting, as counts ("also waiting: 12 cards, 9 captures"). Nothing else.

## Never

- Marking a task done on the user's behalf.
- A date in any form but YYYY-MM-DD.
- Working from memory instead of the index.
- Reviewing the cards, retelling the chapter or settling the claim for the
  user: the start names what is waiting, and the work is theirs.
