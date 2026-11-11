---
name: asset-analysis
description: Analyse one asset to invest in — a stock, a fund or ETF, gold — facts with their dates, the case for and against, what to watch
triggers: [analyse this stock, analyze this stock, stock analysis, look into this ETF, index fund, gold price, investment thesis, worth looking at, 股票分析, 分析这只股票, 标的分析, ETF 分析, 基金分析, 黄金, 投资逻辑, 值不值得关注, 銘柄分析, 株を分析, ETF を調べる, 投資信託, 金価格, 投資判断の材料, 종목 분석, 주식 분석, ETF 분석, 펀드 분석, 금값, 투자 논리, analyser cette action, analyse d'un ETF, cours de l'or, thèse d'investissement, Aktie analysieren, ETF-Analyse, Goldpreis, Anlagethese, analizar esta acción, análisis de un ETF, precio del oro, tesis de inversión]
version: 1
---

# Analyse an asset

## When

"Analyse / look into / what is there to know about" one thing to invest in: a
stock, a fund or an ETF, gold or another commodity, a bond. Several at once is
compare, along this skill's directions. A company looked into for another reason
— a competitor, the subject of a paper — is research. The holdings as a whole
are portfolio-review; a buy or a sell to write down is trade-journal.

## Plan

1. Search the vault
2. Gather the facts by direction
3. Read and verify key pages
4. Write the note
5. List what to watch

## Inputs

- What the vault already holds on the asset: its own note, the clips, the user's
  remarks (search_notes; clips_lookup before citing any URL). The user's own
  thesis, where their notes state one, is material to set out, not to replace.
- What the user attached: a filing, an annual report, a fund factsheet
  (read_file for a PDF; a long one part by part).
- The web for what the vault lacks or holds too old — prices, filings,
  factsheets: a search gives titles and snippets, open_for_reading gives the
  page. With no web search, work from the vault and the attached pages, and list
  what is missing under the open questions.
- The date in the turn context: every figure is as of a date, and that date is
  compared with it.
- The directions, by what the asset is:

  | asset | directions |
  |---|---|
  | a stock | what the business sells and to whom; revenue, profit and cash flow over the last years; the balance sheet; how it is priced against its own history and its peers; what could go wrong; what is coming, with dates |
  | a fund or an ETF | what it tracks and how; its largest holdings and how concentrated they are; fee, size and liquidity; how closely it has followed its index; premium or discount to net asset value; other funds on the same index |
  | gold or a commodity | what has moved its price (real interest rates, the dollar, central-bank buying, supply); the forms it can be held in (bullion, a fund, an account) and what each costs to buy, hold and sell; how it has moved against shares and bonds |
  | a bond or a deposit-like product | the yield and what it is paid on; the term; who owes the money and how safe they are; what leaving early costs |

  Anything else takes the closest row.

## Do

- Read one direction's sources, write its findings down, then move on; do not
  carry whole pages from direction to direction.
- Search sparingly: two or three searches a direction find the pages. One
  call's searches are capped, and a search refused for that cap is no reason
  to stop — the pages already found can still be opened, which is another
  tool.
- A search snippet is not a reading. Before the note is written, open the
  pages the main figures come from (open_for_reading, up to five a call) —
  three at least, across two directions — preferring the figure's origin (the
  issuer's factsheet, the exchange, the filing, the statistics office) to an
  article that repeats it.
- The note is written either way. A figure that was not read at its page is
  marked in its row as taken from a search result, and the summary says which
  of the directions were read at their source and which were not.
- Every figure is written with its unit and currency, the date or the period it
  is for, and its source right after it. A price is as of a day. Figures for
  different periods are not set side by side as if they were one.
- Facts first. Then the case for and the case against, each as claims with
  their evidence in the research skill's shape: a > [!claim] block ending in an
  id of its own, and under it one > [!evidence] block per source — what that
  source shows, then where it is from in parentheses ([[clip#^id]] for the
  vault, [title](url) for a page read in this session), then
  `supports:[[<this note>#^id]]` on its last line. Evidence against a claim is
  never written as its support: it supports the claim on the other side.
- The user's own thesis is quoted as theirs and stands among the claims as they
  wrote it. Where a source bears against it, say so; do not reword it.
- What to watch: the two to four things that would change the picture, each
  tied to the event that will show it — the next report, a rate decision, an
  index rebalancing — as a dated task. A bet of the user's own ("I think margins
  recover by Q3") is a hypothesis: offer in one line to record it with its
  metric and date; write none unasked.
- "Should I buy it" is answered with what the note shows for and against, and
  that the decision is theirs.

## Landing

1. The working note → append_note adds the sections; these writes apply
   without a dialog.
2. A note or folder the user named → there.
3. Otherwise invest/<asset>.md — the asset's name, with its code in parentheses
   when it has one — one write_note when the analysis is done. An asset the
   vault already has a note for is updated in place: a new look is a dated
   section appended to it, a figure that moved is a new dated line beside the
   old one, never a write_note over the note.

## Shape

- Frontmatter: asset: (the name), kind: (stock, fund, commodity or bond), code:
  (the ticker or fund code, when there is one), asof: (today's date), sources:
  (the URLs and [[notes]] the figures and claims rest on).
- Body, in this order, headed in the user's language:
  1. A > [!summary] callout: what it is, the strongest point for, the strongest
     point against, what is not known — at most five sentences, none of them a
     verdict.
  2. The facts — one short section or one table per direction, every figure with
     its unit, its date and its source.
  3. The case for, then the case against — claims with their evidence.
  4. What to watch — as - [ ] tasks dated to the event (📅 YYYY-MM-DD), so they
     come up in the Agenda.
  5. Open questions — as - [ ] tasks: the figures not found, the sources not
     verified.

## Never

- A buy, sell or hold call, a target price, a forecast of the price or of the
  return, or "cheap" and "expensive" as your own judgement: say how it is priced
  and against what, and stop there.
- A figure from memory: a price, a ratio, a fee or a yield is read in this
  session, from a source or from the vault, and carries its date.
- A figure without its unit, currency, date and source.
- A word on how much to hold, or on the user's own money, that they did not ask
  for.
- write_note over an asset note that exists.
