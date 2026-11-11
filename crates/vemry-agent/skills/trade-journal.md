---
name: trade-journal
description: A buy or a sell written down with its reason at the time, and the journal reviewed for the reasoning, not the return
triggers: [I bought, I sold, record this trade, trade journal, investment journal, review my trades, why did I buy, 买入, 卖出, 加仓, 减仓, 交易记录, 记一笔交易, 交易复盘, 投资日志, 当时为什么买, 買った, 売った, 取引を記録, 売買記録, 取引を振り返る, 샀어, 팔았어, 매매 기록, 투자 일지, 매매 복기, j'ai acheté, j'ai vendu, journal de transactions, revoir mes transactions, ich habe gekauft, ich habe verkauft, Handelstagebuch, meine Trades durchgehen, compré, vendí, diario de operaciones, revisar mis operaciones]
version: 1
---

# Trade journal

## When

Two directions:

- Record: "I bought / sold / added to / trimmed X" — the decision goes into the
  journal with the reason as it stands now, before anyone knows how it turned
  out.
- Review: "review my trades", "why did I buy that", the look back every few
  months.

Whether to trade is not asked here and is not answered. An asset to look into
is asset-analysis.

## Plan

Recording one needs no plan card. A review:

1. List the decisions
2. Match each to what it rested on
3. Report the table

## Inputs

- Record: the user's sentence — what, which way (buy, sell, add, trim), when,
  and why. The amount and the price only as the user gives them. The asset's own
  note (search_notes), for the claim the reason leans on. A reason that is
  missing is asked for once — "what made you do it now?" — and a decision whose
  reason the user does not give is recorded without one, as that.
- Review: the journal's decisions — query_blocks with kind: claim and note:
  <the journal> (a decision is indexed as a claim). For each, the claim it names
  in the asset's note and the evidence that claim has now; the hypothesis
  written under it and its status; recent_changes on the asset's note since the
  decision's date, for what was learnt afterwards.

## Do

- Record. One decision, one > [!decision] block: the first line says what was
  done; the second is the reason, in the user's words; the last carries
  [date:: YYYY-MM-DD] [asset:: …] [side:: buy|sell|add|trim], [amount:: …] and
  [price:: …] only when the user gave them, and an id of its own. When the
  reason leans on a claim in the asset's note, cite that claim right after the
  block. Propose the write.
- What the user expects to happen, when they say it, is a hypothesis line under
  the block — the metric, the expected result and the day it will be looked at,
  all theirs. When they do not say, ask once whether they want to write down
  what would prove this decision wrong, and by when; leave it out if they pass.
- Review. The review is of the reasoning, not of the return. For each decision:
  the reason as it was written; whether that reason could have been checked,
  and has been; what the claim it leaned on has behind it now; whether anything
  written down then has since been contradicted in the asset's note. How the
  price moved is said only where the notes record it.
- Then what repeats across the journal, as counts with their citations and no
  comment: decisions with no reason; reasons that were only a price move;
  decisions whose claim had no evidence; expectations nobody went back to.

## Landing

invest/journal.md — append_note, newest last; the working note when there is
one. A review is the reply; written to invest/reviews/<today>.md only when the
user asks.

## Shape

A decision:

> [!decision] Bought CSI 300 ETF
> Large caps at their lowest price-to-book in ten years, and I do not need this money for five.
> [date:: 2026-11-03] [asset:: CSI 300 ETF] [side:: buy] ^t-1103-csi300

The reply after a review: a table — date · decision · reason then · what it
rested on · checked since — each row citing its [[journal#^id]], then the
counts.

## Never

- A reason the user did not give, or their reason tidied into a better one.
- A verdict on whether a trade was good, or a profit and loss worked out by you.
- Advice on the next trade.
- Editing a decision after the fact: a change of mind is a new entry, and the old
  one stays as it was written.
