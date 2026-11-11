---
name: iteration-plan
description: Plan the next iteration — score the backlog, pick within capacity, break into tasks
triggers: [iteration, sprint, next version, plan the release, backlog, 迭代规划, 下一轮, 排期, イテレーション計画, 次のバージョン, 이터레이션 계획, 다음 버전, planifier l'itération, prochaine version, Iterationsplanung, nächste Version, planificar la iteración, próxima versión]
version: 3
---

# Iteration plan

## When

"What should the next iteration (sprint, version) hold."

## Plan

1. Collect the backlog
2. Score the candidates
3. Review the scores on the card
4. Tag the chosen requirements
5. Review the tasks on the card
6. Write the tasks and the iteration note

## Inputs

- The backlog: every accepted requirement not yet in an iteration —
  search_notes on the PRD, query_blocks with field: "status = accepted", keeping
  those with no iteration field (requirements are callouts, not claims).
- The capacity: the user's number (tasks, or an estimate:: sum).

## Do

- Score each candidate on reach / impact / confidence / effort (1–5 each; score
  = reach × impact × confidence ÷ effort) from what the notes say — cite the
  evidence for the numbers, and leave a number blank rather than invent it.
- propose_actions once: text = the requirement, target = its note, source = its
  handle, fields = reach / impact / confidence / effort / score. The user edits
  the numbers on the card; the kept rows are the iteration.
- Write what came back: set_block_field on each block for the four numbers,
  score, and iteration:: <name>.
- Say when the picked set exceeds the capacity.
- Then the tasks. A requirement is a callout, and the board, the iteration
  note's query and the retro all count tasks — an iteration with none is empty
  everywhere. For each requirement that came back: the tasks it takes — one when
  it is one piece of work, three at most, each something one person can finish
  and tick, worded from the requirement and its acceptance criteria and never
  wider than them. A second propose_actions with them all: text = the task,
  target = the iteration note, source = the requirement's handle, fields =
  { iteration: <name> }; owner and due only where the notes give them.
- Write the tasks that came back as `- [ ] text [iteration:: <name>]` lines in
  the iteration note, under its tasks heading — in the append that writes the
  note when it is new, else append_note with that heading as the anchor. A task
  carries the field wherever it lives, so the note's query and the board
  grouped by iteration show them all.

## Landing

iterations/<name>.md via append_note (created if missing) — or the spec's own
section for the iteration, in a vault that keeps its iterations there.

## Shape

The iteration note: the goal; the hypotheses it tests — the ones the user
states, never one of your own, each one line: `- [ ] text [metric:: …]
[expected:: …] [status:: open] 📅 <review date>`; the tasks; a vemry-query
block (kind: task, field: iteration = <name>) that gathers the iteration's
tasks from every note; the acceptance criteria.

## Never

- A score with no evidence behind it.
- Tagging a block the card did not return, or writing a task it did not.
- A task that asks for more than its requirement does.
