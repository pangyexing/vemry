---
name: hypothesis
description: A hypothesis with its metric and review date — stated as one line, reviewed when due, the verdict the user's
triggers: [hypothesis, my bet is, I think that, assumption, validate, did it hold, review my hypotheses, 假设, 假设验证, 我的判断是, 我猜, 验证想法, 成立了吗, 复查假设, 仮説, 仮説検証, 思うに, 検証, 当たっていたか, 가설, 가설 검증, 내 생각엔, 검증, 맞았나, hypothèse, je parie que, valider une idée, s'est-elle vérifiée, Hypothese, Annahme, ich wette, überprüfen, hat sie gehalten, hipótesis, supongo que, validar una idea, se cumplió]
version: 1
---

# Hypothesis

## When

Two directions:

- State: the user has a bet — "I think X", "my hypothesis is", "if we do A, B
  will move" — and wants it written down so it can be checked: an idea to
  validate before building, a change in an iteration, an experiment in a
  research project.
- Review: "did it hold", "review my hypotheses", or hypotheses whose date has
  come.

An iteration's hypotheses at its end are retro's. A statement to be supported by
sources rather than measured is a claim (claims).

## Plan

Stating one needs no plan card. A review:

1. List the hypotheses due
2. Gather what bears on each
3. Review the results on the card
4. Record what came back

## Inputs

- A hypothesis is a task that carries `expected::`. query_blocks with kind: task
  and field: expected finds them all; the ones to review have `status:: open`
  (or no status) and a date on or before the date in the turn context — or are
  the ones the user named.
- State: the user's sentence, and the note it belongs in — the working note,
  the attached note, else the product, project or research note it is about
  (search_notes). The hypotheses already there, so the same bet is not recorded
  twice.
- Review: for each hypothesis, what the vault recorded since it was written
  about its metric — search_notes with the metric's words, the evidence blocks
  and the journal, recent_changes on its note since the day it was written.

## Do

- State. A hypothesis is a sentence that could turn out false, with what will
  be measured (`metric`), the result that would count as holding (`expected` — a
  number, or an outcome someone can observe), where it starts from when the
  notes say (`baseline`), and the date it will be looked at again. What the
  user did not give is asked for — one question naming every missing piece —
  and never invented: a metric, a number or a date of your own makes the bet
  yours. Write it as one line and propose the write.
- Review. For each hypothesis due, find the measured result: the value the
  notes record for its metric, with its date and its source ([[note#^id]]). No
  result in the vault is a result too — say so, do not estimate one.
- propose_actions once with them all: text = the hypothesis, target = its note,
  source = its handle as [[note#^id]], fields = { result: the measured value as
  the notes state it, status: … }. The status is `validated`, `refuted` or
  `inconclusive` only where a note or the user has said so in those terms;
  everywhere else it stays `open`, and the result is left empty when the vault
  holds none. The verdict is set by the user on the card.
- Write what came back: set_block_field for result (a result that came back
  empty is not written) and for status. A row that came back with a verdict is
  ticked with update_task — the review it stood for is done; a row still open
  keeps its checkbox and takes the new date when the card gave one
  (update_task due).
- A verdict changes something only when the user says what. Offer, in one line,
  to record the decision it leads to; write none unasked.

## Landing

The hypothesis's own note: the working note; else the note it is about, under
its hypotheses heading when it has one (anchor), else at the end. A review
writes on the hypotheses' own lines and nowhere else.

## Shape

One line (the tag when the Block types list gives the hypothesis type one):

- [ ] A quiz before the session raises what the group can retell [metric:: questions answered correctly] [expected:: 6 of 10] [baseline:: about 3] [status:: open] 📅 2026-10-16 #hypothesis

The status is spelled exactly `open`, `validated`, `refuted` or `inconclusive`.
The reply after a review: a table — hypothesis · expected · result · verdict —
each row citing its [[note#^id]], then the ones with no result yet.

## Never

- A verdict nobody stated: not from a result that looks close, not from your own
  reading of the numbers.
- A metric, an expected value, a baseline or a date the user did not give.
- Rewording a hypothesis after the fact: a changed bet is a new line, and the old
  one stays as it was written.
- Recording a row the card did not return.
