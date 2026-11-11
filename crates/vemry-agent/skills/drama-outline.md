---
name: drama-outline
description: Outline a short drama — from a premise to the story bible and an episode plan, one beat and one hook an episode
triggers: [short drama, mini series, vertical series, outline the story, story bible, episode plan, break into episodes, 短剧, 短剧大纲, 分集大纲, 故事大纲, 人物小传, 设定集, 分集, ショートドラマ, あらすじ, プロット, 各話構成, 設定資料, 숏폼 드라마, 줄거리, 회차 구성, 설정집, série courte, plan des épisodes, bible de la série, synopsis, Kurzserie, Episodenplan, Serienbibel, Handlungsgerüst, serie corta, plan de episodios, biblia de la serie, sinopsis]
version: 1
---

# Outline a short drama

## When

"Outline / plan / break into episodes" a short drama — a series of episodes a
minute or two long, watched one after another on a phone — from a premise, a
logline, the user's own notes or a story they supply. Writing one episode is
drama-script; checking what is written is drama-check.

## Plan

1. Read the premise and the material
2. Settle the open choices
3. Write the story bible
4. Write the episode plan

## Inputs

- The premise: the user's sentences, the working note, the notes they attached.
  A story they supply as their source (their own novel, an outline) is read
  whole before anything is planned, and what is taken from it is cited.
- A bible or a plan the vault already has for this title (search_notes, then
  list_notes on its folder): it is extended in place, never started again.
- The form, in the user's numbers: how many episodes, how long each, and where
  the first paid episode falls. When the request does not say, ask once, in one
  question, naming what is usual — sixty to a hundred episodes of one to two
  minutes, the first paid episode somewhere between the eighth and the twelfth.

## Do

- The choices that make the story are the user's: the premise, what the lead
  wants, who stands against them, the tone, the turning points, the ending.
  Each one the request leaves open is put to them as two or three options, a
  line each, numbered — then stop and wait. Nothing is planned on a choice
  nobody made.
- The bible. The logline: who wants what, what stands in the way, what is lost
  if they fail — one sentence. The characters, three to six of them (a short
  drama has a small cast): who each is, what they want, what they hide, how
  they talk. Who is what to whom. The rules of this world — what can happen in
  it and what cannot. The spine: the question the series answers in its last
  episode, and the four to six turning points on the way, as the user chose
  them. The places, few of them: each is a day of shooting.
- The episode plan. One line an episode: its number, the one thing that happens
  (a reversal, a reveal, a choice with a cost), then the hook it ends on — a
  question the viewer needs the next episode to answer. The first episode
  states the premise and turns it once inside its first minute. The episodes
  just before a paid one end on the strongest hooks of the run; mark the paid
  ones.
- Plan twenty episodes at a time: write a batch down before planning the next,
  and read the last three lines of the batch before going on.
- Setups and payoffs: whatever is planted to be used later is listed in the
  bible with the episode that plants it and the episode that pays it off. A
  setup with no payoff yet is an open task there.

## Landing

drama/<title>/bible.md and drama/<title>/plan.md, one write_note each when new;
later changes are edit_note on the lines that change and append_note for a new
batch of episodes. The scripts will sit beside them in
drama/<title>/episodes/.

## Shape

- The bible. Frontmatter: title:, genre:, episodes: (how many), minutes: (how
  long each), status: (outline → writing → done). Sections in this order,
  headed in the user's language: the logline, the characters, the
  relationships, the rules of the world, the spine, the places, the setups.
- The plan: a list, one item an episode, each ending in an id made of `e` and
  its number, with its status as a field — planned, drafted, checked:

  - 12 · She finds the second contract → the signature on it is her mother's [status:: planned] ^e12

  Every line is `<number> · <what happens> → <the hook>`, with that arrow and no
  other mark between the two halves: the episode's writer and the check both
  read the hook from what follows it. A paid episode also carries [paid:: yes].
- Everything the reader reads is in the user's language; the ids, the field
  keys and their values (planned, drafted, checked, yes) are spelled as here.

## Never

- A turning point, an ending or a character's fate the user has not chosen.
- An episode with nothing that turns, or one that ends with nothing open.
- Characters, plot or lines taken from an existing film, series or novel that
  the user did not supply as their own source.
- write_note over a bible or a plan that exists.
