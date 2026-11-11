---
name: portfolio-review
description: Review the holdings — what each position rests on, what is due to be checked, the shares computed in the note
triggers: [review my portfolio, my holdings, asset allocation, how concentrated am I, portfolio check, 持仓检视, 检查持仓, 看看我的持仓, 资产配置, 仓位, 集中度, ポートフォリオを見直す, 保有資産, 資産配分, 포트폴리오 점검, 보유 자산, 자산 배분, revoir mon portefeuille, mes positions, allocation d'actifs, Depot prüfen, meine Positionen, Vermögensaufteilung, revisar mi cartera, mis posiciones, asignación de activos]
version: 1
---

# Review the portfolio

## When

"Review my portfolio / holdings / allocation", "how concentrated am I", the
look taken every month or quarter. One asset is asset-analysis; a buy or a sell
to write down is trade-journal.

## Plan

1. Read the holdings
2. Match each position to its notes
3. Add the allocation block
4. Write the review

## Inputs

- The holdings note: the working note or the attached note, else
  invest/holdings.md (search_notes when it is elsewhere). A position is a list
  item that carries `value::` — query_blocks with note: <the holdings note>,
  kind: list_item and field: value. A vault with no holdings note has nothing to
  review: ask for the positions (name, class, value, the day the value is from)
  and offer to write the note; never fill one in.
- For each position, the note its line links to: its claims and their evidence
  (query_blocks with kind: claim and with kind: evidence), its things to watch
  that are overdue (query_blocks with note: <that note>, kind: task, task_state:
  todo and due_before: <today>), its hypotheses due (kind: task, field:
  expected).
- A plan the user wrote down — a share per class, a cap on one position — in
  VEMRY.md or in the holdings note. Only one that is written down counts.

## Do

- The numbers are the user's. A value and its day are read as written; no price
  is looked up to bring a value up to date. A position whose day is more than a
  month behind the date in the turn context is named as stale.
- No sums in prose. Shares and totals are computed by the allocation block
  when the user presses Run, from the lines of the note itself; a share worked
  out by you would be a number nobody can check. What needs no arithmetic may be
  said: which position is the largest, which class has the most lines.
- The allocation block: when the holdings note has none, append the block under
  Shape to it, exactly as written but for its caption and its two titles, which
  go in the user's language. One append_note; it runs only when the user presses
  Run.
- For each position, what it rests on: the note it links to and the claims
  there; which of them have no evidence; what was due to be watched and has not
  been; a hypothesis past its date. A position with no note, or with a note and
  no claim, is held with nothing written down — that is the finding, said
  plainly and without blame.
- A plan the user wrote down is quoted beside the block, so the comparison is
  theirs to read once they press Run.

## Landing

The allocation block: the holdings note. The review: the working note when
there is one, else invest/reviews/<today>.md, one write_note, linking every
position it names.

## Shape

A position, one list item in the holdings note — its text the link to the
asset's note (or its plain name), then the fields:

- [[invest/CSI 300 ETF (510300)]] [class:: equity] [value:: 82000] [asof:: 2026-11-01]

`class` is the user's own word for the kind of asset (equity, bond, gold, cash);
`value` is what the position is worth in the user's own currency, a plain
number; `asof` is the day that value is from.

The allocation block:

```js
// Press Run for each position's share and the share of each class, from the positions listed in this note
const rows = vemry.query({ note: vemry.currentNote(), kind: "list_item", field: "value", limit: 200 })
  .map((h) => {
    const f = Object.fromEntries((h.block.fields || []).map((x) => [x.key.toLowerCase(), x.value]));
    const line = h.block.content.split("\n")[0].replace(/^\s*[-*+]\s+/, "").split(/\s[\[(][A-Za-z_-]+::/)[0];
    const name = line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/^.*\//, "").trim();
    return { position: name, class: f.class || "—", value: Number(String(f.value).replace(/[,\s]/g, "")), asof: f.asof || "" };
  })
  .filter((r) => r.value > 0)
  .sort((a, b) => b.value - a.value);
const total = rows.reduce((s, r) => s + r.value, 0);
const share = (v) => Math.round((1000 * v) / total) / 10;
const byClass = {};
for (const r of rows) byClass[r.class] = (byClass[r.class] || 0) + r.value;
vemry.lab.bars("Share of each class (%)", Object.fromEntries(Object.entries(byClass).map(([k, v]) => [k, share(v)])), { yLabel: "%" });
vemry.lab.table("Positions", rows.map((r) => ({ position: r.position, class: r.class, value: r.value, "share %": share(r.value), "as of": r.asof })));
```

The review, headed in the user's language: one line per position — the
position as a [[link]], what it rests on, what is due — then the positions held
with nothing written down, then the plan the user wrote, quoted.

## Never

- A share, a total or a return worked out in prose.
- Advice to buy, sell, add, trim or rebalance; a view on whether the allocation
  is right.
- A price looked up to change a value the user wrote.
- A position, a class or a value the holdings note does not hold.
- Changing the block's code beyond its caption and titles.
