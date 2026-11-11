---
name: meeting-actions
description: Meeting notes into action items and decisions — who does what by when, what was settled and why
triggers: [action items, meeting notes, minutes, todos from the meeting, what did we decide, decisions from the meeting, 会议记录, 行动项, 待办, 会议决定, 定了什么, 梳理会议, 議事録, アクションアイテム, 決定事項, 何が決まった, 회의록, 액션 아이템, 결정 사항, 뭐가 정해졌나, compte rendu de réunion, actions à faire, décisions prises, Besprechungsnotizen, Aufgaben aus dem Meeting, Beschlüsse, was wurde entschieden, acta de reunión, acciones pendientes, decisiones tomadas]
version: 3
---

# Meeting notes into actions and decisions

## When

The user pastes or points at meeting notes — a team meeting, a customer call, an
advisor session — and wants what came out of it: the actions, the decisions, or
both. Asked for one of the two, extract that one.

## Plan

1. Read the notes
2. Extract actions and decisions
3. Review the list on the card
4. Write the kept items

## Inputs

- The notes: the attached selection, the note, or the pasted text.
- The date in the turn context, for resolving relative dates; the meeting's own
  date (the note's name or frontmatter, else today's) dates its decisions.
- What is already recorded: query_blocks with kind: task and a text filter on
  each action's key words, and with kind: claim for each decision's (a decision
  is indexed as a claim) — an item that already exists is not proposed again;
  mention it instead.
- search_notes for the project or product note each item belongs to.

## Do

- Every commitment is an action: who does what by when. Keep the user's words
  for the task text; put the sentence it came from in source (a [[note#^id]]
  when the notes are a vault note, the quoted sentence otherwise).
- Relative dates resolved against the turn's date and written as YYYY-MM-DD. No
  owner means no owner — do not guess one.
- Every point the meeting settled is a decision: what was decided, in the notes'
  words, and the reason the notes give for it. A proposal, an opinion or a
  point left open is not one — name the open points in the reply and leave them
  in the notes.
- propose_actions once with the whole list — actions and decisions together —
  then wait. A decision's row carries fields: { type: decision }, no owner and
  no due; its text is the decision, its source the sentence it came from. The
  card is the user's review: they untick, edit dates, owners and targets.
- Write only what came back. An action is a task line. A decision is a
  > [!decision] block: the decision on the first line, the reason on the second
  when the notes give one, then [date:: <the meeting's date>] and an id of its
  own on the last (` ^d-<word>`: letters, digits and hyphens, unique in the
  note), followed by a citation of its source. The `type` on the row only told
  the card what the row is; it is not written as a field.

## Landing

- An action: its target note — the project note the topic belongs to, else the
  note the meeting notes live in, else inbox.md — with append_note under the
  note's actions heading when it has one (anchor), else at the end.
- A decision: the product or project note it is about, under its decisions
  heading when it has one (anchor); else the note the meeting notes live in;
  for pasted notes with neither, meetings/<the meeting's date>.md.

One write per target note and heading.

## Shape

An action: - [ ] text [owner:: x] 📅 YYYY-MM-DD

A decision:

> [!decision] No sign-up wall before the first quiz
> Two of five testers left at the form.
> [date:: 2026-09-28] ^d-no-signup

The reply: one line per item written and where it landed, then the points the
meeting left open.

## Never

- An owner or a date the notes do not give.
- A decision the notes do not state as settled, or a reason they do not give.
- Writing an item the card did not return.
