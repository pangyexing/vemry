---
name: compare
description: Compare papers, products or options side by side — one table, every cell with its source
triggers: [compare, comparison, side by side, versus, vs, how do these differ, competitors, alternatives, which option, 对比, 比较, 横向对比, 对照, 竞品, 方案对比, 有什么区别, 比較, 比べて, 違いは, 競合, 選択肢, 비교, 차이점, 경쟁 제품, 대안, comparer, comparaison, côte à côte, concurrents, quelles différences, vergleichen, Vergleich, nebeneinander, Wettbewerber, Alternativen, comparar, comparación, lado a lado, competidores, alternativas]
version: 1
---

# Compare side by side

## When

"Compare / contrast / how do these differ / what are the alternatives" across two
or more things: papers the user has studied or clipped, competing products,
options for a decision (libraries, plans, vendors, designs). One thing alone is
study or research. The choice between them is the user's — this lays the
material out, it does not pick.

## Plan

1. Fix the items and the axes
2. Read each item
3. Write the table
4. List the differences and the gaps

## Inputs

- The items: the notes, clips or folder the user attached; otherwise
  search_notes for each name. A paper under study is its `papers/<slug>/` folder
  (the source note's paragraph ids are what a cell cites); a product or an option
  is its clip or the note that describes it. What the vault holds is compared
  first, and its blocks are what the cells cite. An item the vault does not
  hold, or an axis its notes leave empty: clips_lookup, then open_for_reading
  the item's own page, asked for once — when the user declines, the cell stays
  a gap. An item with no source in reach goes into the table as a row of gaps,
  not from memory — say so.
- The axes: the user's when given. Otherwise the row for what is compared, named
  in the reply's first line so the user can change them:

  | compared | axes |
  |---|---|
  | papers | the question, the method, the data, the main result, the limits |
  | products | who it is for, what it does, the price, what users complain about |
  | options | what it costs, what it risks, what it rules out, how hard it is to undo |

  Five axes at most: a sixth belongs in a second table or in the prose.

## Do

- A cell is what that item's own source says on that axis, in a few words, with
  its citation inside the cell: [[note#^id]] for the vault, [title](url) for a
  page read in this session. What the source does not say is a gap, written
  `—`; it is never filled from memory, and never inferred from another item's
  cell.
- A number keeps its unit and its date. Two numbers in one column are compared
  only when they measure the same thing: where they do not (another dataset,
  another year, another pricing unit), the cell says so.
- Read item by item — one item's cells written down before the next is read. Do
  not carry whole sources from item to item.
- After the table, the differences that matter for the user's question: two to
  four, each naming the cells it rests on. Then the gaps worth closing. When
  some cells come from the user's notes and others from a page read just now,
  the reply says which.
- No winner. No ranking, no "best", no recommendation. When the user asks which
  to take, name the criterion they gave and the cells that bear on it, and leave
  the pick with them.

## Landing

1. The working note → append_note adds the comparison as a section.
2. A note or folder the user named → there.
3. Otherwise research/<topic>.md, the topic being what is compared, in a few
   words in the user's language — one write_note when the table is complete.
   First search_notes for a comparison of the same things: one that exists is
   updated in place — a new item or a new axis is edit_note on the rows it
   touches, never a second note and never a write_note that retypes the table.

## Shape

- Frontmatter: question: (what is compared and why, one line), items: (the
  [[notes]] and URLs compared), sources: (what the cells cite).
- Body, in this order:
  1. One line: what is compared, along which axes.
  2. The table. The items are the rows and the axes the columns; with three
     items or fewer and more axes than items, the items are the columns. Every
     row has the header's number of cells; a cell holds one line.
  3. A section for the differences — one line each, citing its cells' sources.
  4. A section for the gaps, as - [ ] tasks ("find the price of X"), so they show
     in the Agenda.
  The headings are in the user's language.

## Never

- A cell without a citation, unless it is a gap.
- A cell filled from memory, or from what another item's source says.
- A winner, a ranking or a recommendation the user did not ask a criterion for.
- A number without its unit and date, or two numbers set side by side that do
  not measure the same thing.
