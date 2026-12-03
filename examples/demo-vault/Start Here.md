---
title: Start Here
tags: [meta]
---

# Start Here

This is one learner's vault, the week of 24 to 30 September 2026. They are reading *Attention Is All You Need* a chapter at a time, rebuilding its attention block before presenting it at Friday's group meeting, keeping what they learn on cards, following one sceptical thread, whether attention weights explain anything, and sketching a small tool for the reading group out of those cards. Every file is plain Markdown; open the folder in any editor and it is all there.

The dates read from Wednesday 30 September.

## What is where

If you are here to study:

- [[Attention Is All You Need]]: the paper under study, as *Study a paper* leaves it. The source in blocks, three chapters at three stages, two experiments you can run, and [[papers/vaswani-2017/cards|the cards]] made from the gaps in a retelling
- [[Remembering longer]]: why the cards work, with a passage clipped from [[Ebbinghaus 1885, Chapter 7]] and a handout read in translation, [[遗忘曲线与间隔重复]]
- [[Reading Queue]]: what is read, what is in progress, what waits

If you are here to research:

- [[Is attention explanation]]: a research thread. Claims, and the evidence notes that point at them; one claim has nothing behind it yet
- [[Open Questions]]: what the paper and the thread leave open

If you are here to build a product:

- [[Group Quiz]]: a small product's spec. Requirements, decisions and an open question as typed blocks, a hypothesis with its review date, and one iteration's tasks
- [[Reading group 2026-09-25]]: the feedback behind its decisions, as evidence pointing at them
- [[Brief v0.1]]: the brief handed to a coding agent, and what came back from it

And every day:

- [[Reproducing the Transformer]]: the project. Its tasks fill Agenda and the Board; its decision and its hypothesis are typed blocks
- [[inbox]]: quick captures from the desktop and from a phone, not filed yet
- [[2026-09-30]]: today's journal
- `private/`: a privacy zone. You can read it; the AI cannot see it at all

## Try this

1. Open [[2026-09-30]], go to the empty line at the end and type `/`. Type `call` and press Enter, then `qu` and Enter: a question callout
2. Press ⌘P (Ctrl+P on Windows and Linux) and type `translate`. Every command in the app is in that list, this vault's two scripts included
3. Press ⌥⇧Space (Alt+Shift+Space) in any app, type a line and press Enter: it lands at the end of [[inbox]]. With an AI set up, pick *File the inbox* and approve where each capture goes
4. Ask the AI to list every note in this vault. `private/` is not in the answer, and nothing in the answer says a folder is missing
5. Open [[遗忘曲线与间隔重复]], a handout a lab mate shared in Chinese, and press ⌘⇧T: each paragraph's translation sits beside it. [[papers/vaswani-2017/source]] translates the other way
6. Open the source link of [[Ebbinghaus 1885, Chapter 7]] in the built-in browser, select a sentence and press *Selection → note*
7. Open [[01 Scaled dot-product attention]] and press Run on the experiment: drag $d_k$ with the scale off and watch the weights collapse onto one key. Then ask the AI to check the retelling under *In my words*
8. Open the Review view: five cards are due, two of them left by that check
9. Open the Board and tick a task: the line in [[Reproducing the Transformer]] changes with it
10. Open Session Replay: a retelling checked and turned into cards, an edit refused at the gate that never reached the file, and the inbox being filed
11. Open the Claims view: the decisions of [[Group Quiz]] stand beside the research claims, two with the group's feedback behind them and one with nothing yet. Then open the Board and group it by `iteration`
12. Try the live note table below (or in [[Is attention explanation]]): switch *Group* from `topics` to `status`, click a cell to edit a field or add a tag, or click *+ New entry* to create a source note in place — every edit writes straight back to YAML frontmatter

## Where to look

Every view is a query over the same files, and nothing is stored twice. What is due by today, across the whole vault:

```vemry-query
kind: task
task_state: todo
due_before: today
```

And the sources behind [[Is attention explanation]], shown as an embedded note table over `research/evidence/`:

```vemry-query
from: notes
folder: research/evidence
view: table
columns: authors, year, topics, takeaway, status
group: topics
```
