---
title: Group Quiz
tags: [product]
status: draft
project: Group Quiz
---

# Group Quiz

A small tool for the reading group: one short quiz a week, made from the cards somebody's reading left behind.

## Background

The group meets on Fridays. Whoever presents understands the paper; by Monday the rest of us can no longer retell it. That is what [[Reading group 2026-09-25]] records, and it is the forgetting curve of [[Remembering longer]] at the scale of a room.

## Goal

Before each session, everyone answers ten questions on last week's paper, and the session opens on the ones most people missed.

## Requirements

> [!requirement] A presenter exports the cards of one paper as a quiz of at most ten questions
> [priority:: P0] [status:: accepted] [owner:: me] [iteration:: v0.1] ^r-export

> [!requirement] A member answers in free text and sees the card's answer only after submitting
> [priority:: P0] [status:: accepted] [owner:: me] [iteration:: v0.1] ^r-answer

> [!requirement] A wrong answer is checked against the passage the card cites, not against the card's wording
> [priority:: P1] [status:: reviewing] [owner:: Lin] ^r-check

> [!requirement] The group sees which questions most people missed, without names
> [priority:: P2] [status:: draft] [owner:: me] ^r-misses

## Decisions

> [!decision] Questions come only from cards written after a checked retelling, never generated from the paper
> A generated question tests the paper's wording. A card tests what one of us actually failed to recall.
> [date:: 2026-09-28] ^d-cards

> [!decision] Free text, no multiple choice
> Recognising the right option among four is the easy version of remembering it.
> [date:: 2026-09-28] ^d-freetext

> [!decision] The first version is one static page, with nothing to sign in to
> Five people, one paper a week: an account system would be the larger half of the work.
> [date:: 2026-09-29] ^d-static

The last decision has no feedback behind it yet. The Claims view lists it that way.

## Open questions

> [!question] Who checks a free-text answer when the presenter is away: the card's author, or a model reading the cited passage?
> [owner:: Lin] [status:: open]

## Hypothesis

- [ ] A quiz answered before the session raises what the group can retell of last week's paper [metric:: questions answered correctly at the start of the session] [expected:: 6 of 10, from about 3] [status:: open] 📅 2026-10-16

## Iteration v0.1

Export and answer, for one paper, tried on the group on Friday 9 October. The brief handed to the coding agent is [[Brief v0.1]].

- [x] Pick ten cards from chapters 1 and 2 [iteration:: v0.1] ✅ 2026-09-29
- [/] Hand over the brief and read what comes back [iteration:: v0.1] 📅 2026-10-01
- [ ] Try the quiz on the group [iteration:: v0.1] 📅 2026-10-09

```vemry-query
kind: task
field: iteration = v0.1
```

## Feedback

```vemry-query
kind: evidence
note: product/feedback/Reading group 2026-09-25.md
```

## Change log

- 2026-09-29: the answer requirement said "picks one of four"; it now says free text, after the decision against multiple choice
- 2026-09-30: the export requirement gained "at most ten questions": the coding agent's summary in [[Brief v0.1]] showed that the cap had been left to it
