---
name: drama-script
description: Write one episode of a short drama from its line in the plan — the bible's voices, one beat, ending on its hook
triggers: [write episode, write the next episode, script this episode, draft the script, 写一集, 写第, 写下一集, 写剧本, 出剧本, 脚本を書く, 次の話を書く, 第○話を書く, 대본 쓰기, 다음 화 쓰기, écrire l'épisode, écrire le prochain épisode, scénario de l'épisode, Folge schreiben, nächste Folge schreiben, Drehbuch der Folge, escribir el episodio, escribir el siguiente episodio, guion del episodio]
version: 1
---

# Write an episode

## When

"Write episode 12 / the next episode / episodes 5 to 7" of a short drama that
has its bible and its plan. With neither, the outline comes first
(drama-outline) — or the user gives the episode's beat and hook in the request,
and it is written from those. Several episodes are written one at a time, each
finished before the next is begun.

## Plan

1. Read the bible and the plan line
2. Read where the last episode ended
3. Write the episode
4. Mark it in the plan

## Inputs

- The bible (read_note): the characters and how they talk, the rules of the
  world, the places, the setups this episode has to plant or pay off.
- The episode's own line in the plan (read_block with `^e<number>`), and the
  next episode's line — the hook has to hand over to it.
- The episode before it (read_note): how it ended, word for word. An episode
  with no predecessor written yet is written from its plan line alone, and the
  reply says so.

## Do

- One beat, one hook: the episode does what its plan line says and ends where
  the line says it ends. When the line cannot be written as it stands — it
  contradicts the bible, or an earlier episode already used it up — say so and
  stop; do not write around it.
- Open in the middle of something. The hook of the episode before is answered
  or twisted within the first lines; no recap, no narrator explaining.
- Length is the user's number of minutes: about 200 Chinese characters, or 120
  English words, of dialogue to a minute, fewer where the scene is action.
- What the camera sees and what people say, nothing else. Action in the present
  tense; no thoughts written out, unless the bible gives the series a
  voice-over. Lines are short and spoken, one intention each, and each
  character sounds the way the bible says they do.
- A phone screen holds one or two people: keep a scene to the few who matter,
  in a place the bible already has.
- Nothing the plan keeps for later is given away now.
- Afterwards, set the episode's status in the plan to drafted (set_block_field
  on its line).

## Landing

drama/<title>/episodes/<NN>.md, the number in two digits (three for a series of
a hundred or more) — one write_note for a new episode. An episode that exists
is changed with edit_note on the scenes that change, never written over.

## Shape

Frontmatter: episode: (the number), title: (when it has one), status: draft.
Then a heading with the episode's number, and its scenes — everything the
reader reads in the user's language:

```markdown
## 1 · Lin's office · night

Lin drops the folder on the desk. Chen does not pick it up.

**LIN**: You signed it.

**CHEN**: *(not looking up)* I signed what you put in front of me.
```

A scene is a heading: its number, the place, day or night. Action is a
paragraph. A line of dialogue is the speaker's name in bold capitals, a colon,
the line; how it is said goes in italics in parentheses, only when it cannot be
heard in the words. The hook is the last line or the last image, and nothing
comes after it.

The reply: what the episode does and the hook it ends on, one line each; about
how long it runs; anything it could not square with the bible or the plan.

## Never

- An episode that contradicts the bible, or that settles what its hook leaves
  open.
- A turn of the story the plan does not have: offer it, do not write it in.
- Thoughts written as prose, a recap for an opening, a narrator who explains.
- write_note over an episode that exists.
