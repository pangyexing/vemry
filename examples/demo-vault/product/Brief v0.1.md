---
title: Brief v0.1
tags: [product, brief]
project: Group Quiz
---

# Brief v0.1

The brief for [[Group Quiz]]'s first iteration, as *Implementation brief* exported it for a coding agent on 29 September. Everything from **Context** to **Acceptance** was pasted into the agent as it stands: it needs nothing from this vault, so there is not a wikilink in it.

## Context

A reading group wants a quiz of at most ten questions made from the flashcards one member wrote while studying a paper. The cards are Markdown blockquotes that open with `> [!card]`: the first line is the question, the quoted lines after it are the answer, and the last line carries scheduling fields to ignore.

## Requirements

1. Read one Markdown file of cards, `papers/vaswani-2017/cards.md`, and write `quiz.html` with one text area per question.
2. A card's answer stays hidden until the reader presses Submit. Nothing is sent anywhere.

## Decisions that bind this

- Questions come only from the cards, never generated from the paper: a card tests what someone failed to recall.
- Free text, no multiple choice: recognising an answer is easier than remembering it.
- One static page, with nothing to sign in to.

## Acceptance

- [x] `quiz.html` opens from disk and makes no network request [iteration:: v0.1] ✅ 2026-09-30
- [x] No answer is in the page's visible text before Submit [iteration:: v0.1] ✅ 2026-09-30
- [ ] At most ten questions, chosen by the presenter [iteration:: v0.1] 📅 2026-10-02

## What came back

The agent's summary, pasted here on 30 September and filed by *Implementation brief*: the two finished criteria ticked above, the third left open, and one line added to the change log of [[Group Quiz]].

> Wrote `tools/quiz.py`. It parses the `> [!card]` blocks and emits one static `quiz.html`; answers sit in a `<template>` element and are shown on Submit. Not done: cards with images are skipped, and the cap takes the first ten cards of the file rather than a choice.
