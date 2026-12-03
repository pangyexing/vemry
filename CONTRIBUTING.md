# Contributing

vemry is developed by one person with limited time: **external pull requests are
closed for now**, and the repository does not have an issue tracker. Bug reports
and questions go through [Discussions](https://github.com/pangyexing/vemry/discussions); security reports
follow [SECURITY.md](.github/SECURITY.md).

If you want to work on something — a fix you have already tested on your platform,
a locale — say so in Discussions first. Pull requests are opened for
collaborators case by case, and the licensing of your contribution is settled
there before any code moves. The rest of this document is the map of the codebase
that a collaborator (or a curious reader) needs; **most of it does not require
writing Rust**.

## The architecture in five minutes

Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The one-sentence version:

> Markdown on disk is the single source of truth → `vemry-core` parses it into a
> block-level index → every interface, every script and every AI tool is a
> projection queried out of that one index.

| You want to change… | Go here | Stack |
|---|---|---|
| UI / views / interaction | `src/` | Svelte 5 + TS |
| A new command | `src/lib/commands/registry.ts` + `App.svelte` | TS |
| Editor behaviour | `src/lib/editor/` | CodeMirror 6 |
| AI tools / prompts / skills | `crates/vemry-agent/src/{tools,prompt,skills}.rs` + the built-in skills in `crates/vemry-agent/skills/` | Rust |
| LLM transport (Chat Completions; the Messages shape — DeepSeek's Anthropic-format line + search, and Anthropic's own API; the Responses API of OpenAI, xAI and Meta) | `crates/vemry-agent/src/{client,anthropic,responses}.rs` | Rust |
| Providers and models (your own providers, what each vendor and model takes, vemry hosted's catalog, the current model and its pickers) | `crates/vemry-agent/src/provider.rs` + `src-tauri/src/settings.rs` + `src/lib/models.ts` + `src/lib/components/settings/AiPage.svelte` | Rust + Svelte |
| The hosted account (sign-in, the device token, the entitlement snapshot, relay errors) | `src-tauri/src/account.rs` + `src/lib/components/AccountPanel.svelte` + `src/lib/stores/account.svelte.ts` | Rust + Svelte |
| Script sandbox / `vemry.*` API / workflows | `crates/vemry-script/src/` | Rust |
| Clipping (extraction / html→md / frontmatter) | `crates/vemry-clip/src/` | Rust |
| Browser tabs and panel / detached window / clip commands / ad blocking | `src-tauri/src/browser/` + `src/lib/components/BrowserPanel.svelte` | Rust + TS |
| The detached AI chat window (creation / handoff / close handshake / relay) | `src-tauri/src/agent_window.rs` + `src/AgentWindow.svelte` + `src/lib/host.ts` | Rust + TS |
| The quick capture window (the global shortcut / show and hide / the landing relay) | `src-tauri/src/capture_window.rs` + `src/CaptureWindow.svelte` + `src/lib/components/CaptureComposer.svelte` + `src/lib/capture.ts` | Rust + TS |
| Feedback (the dialog, its diagnostics, the request and its mail fallback) | `src-tauri/src/feedback.rs` + `src/lib/components/FeedbackDialog.svelte` + `src/lib/stores/feedback.svelte.ts` | Rust + Svelte |
| The phone inbox (the pull loop, the landing vault and the direct landing, the ledger, pairing) | `src-tauri/src/inbox.rs` + the phone section of `src/lib/components/settings/CapturePage.svelte` | Rust + TS |
| The resident state (the close button hides the main window, the menu bar / tray icon) | `src-tauri/src/tray.rs` + the close hooks in `src-tauri/src/lib.rs` | Rust |
| Parsing / indexing / search | `crates/vemry-core/src/` | Rust |
| Note history (what a write replaced, and restoring it) | `crates/vemry-core/src/history.rs` + `src/lib/components/HistoryDialog.svelte` | Rust + Svelte |
| A setting (its row, its words, where search and "go to setting" find it) | `src/lib/settings/index.ts` (the id, page and catalog keys) + the page in `src/lib/components/settings/` + `src-tauri/src/settings.rs` | TS + Rust |
| IPC commands | `src-tauri/src/commands.rs` + `src/lib/api.ts` | Rust + TS (change both together) |
| Interface copy / adding a language | `scripts/gen-locales.py` → `locales/*.json` | Python + JSON (new terms go through `docs/GLOSSARY.md` first) |

Automating your own vault needs no change to vemry itself: drop a `.js` file into
the vault's `.vemry/scripts/` (see the `vemry.*` API in the README's scripting
section and ARCHITECTURE's "Programmability").

## Development environment

```bash
rustup toolchain install stable
pnpm install            # pnpm only: the lockfile and the supply-chain settings in pnpm-workspace.yaml are pnpm's
pnpm tauri dev          # needs `source ~/.cargo/env` first
```

## Before you commit

```bash
cargo test --workspace   # Rust tests (core/agent/script carry the highest density — keep it that way)
cargo clippy --workspace -- -D warnings   # zero warnings, as CI enforces
cargo test -p vemry-agent --test evals   # offline agent evals: each tests/evals/*.json replays scripted model output through the real runner
python3 scripts/gen-locales.py           # regenerate locales/*.json; CI fails if a committed catalog differs from the generator's output
python3 scripts/gen-notices.py           # after a dependency change: regenerate THIRD-PARTY-NOTICES.txt; CI fails if the committed file differs
pnpm check               # the ink check (check:ink: every text ink ≥ its contrast on every ground, both themes; no data-theme selectors), then svelte-check clean (also the gatekeeper for missing catalog keys)
pnpm build               # the frontend builds
```

The evals are part of `cargo test --workspace` as well; the separate line runs
only them after a change to prompts, tools or skills.

### Live API integration test (optional, skipped by default)

After touching the agent layer, run one real end-to-end turn (it costs a very
small number of tokens):

```bash
VEMRY_TEST_API_KEY=sk-... cargo test -p vemry-agent --test live -- --ignored

# print the system prompt a vault gets (what the model is sent; the UI and the session log show none of it)
VEMRY_PROMPT_VAULT=/path/to/vault cargo test -p vemry-agent print_system_prompt -- --ignored --nocapture
# optional: VEMRY_TEST_BASE_URL / VEMRY_TEST_MODEL (defaults to DeepSeek deepseek-flash; any
# vendor the settings page offers runs the first test through the transport the app picks)
# one session across two vendors and back: VEMRY_TEST_NEXT_BASE_URL / _MODEL / _API_KEY
VEMRY_TEST_API_KEY=sk-... VEMRY_TEST_NEXT_BASE_URL=https://api.anthropic.com \
  VEMRY_TEST_NEXT_MODEL=claude-sonnet-5-5 VEMRY_TEST_NEXT_API_KEY=sk-ant-... \
  cargo test -p vemry-agent --test live live_a_session_moves_across_vendors -- --ignored
```

### In-app probe (optional, debug builds only)

A probe drives the real app through one feature — its stores, IPC and DOM, in both
windows — and prints a PASS/FAIL line per check to the terminal (`src/lib/probe/`,
`src-tauri/src/probe.rs`). `models` covers the provider list, the current model and its
pickers, the detached window following a switch, the translation model, and — when the
first provider is DeepSeek with a key — two real turns that change model mid-session.
It works in a scratch vault and puts the settings back before it ends; `exit` quits
the app with the tally as its status, and `VEMRY_PROBE_SHOTS` collects a screenshot of
each step (macOS).

```bash
VEMRY_PROBE=models,exit VEMRY_PROBE_SHOTS=/tmp/vemry-shots pnpm tauri dev
```

`feedback` drives the feedback dialog — from the palette and the settings page, its kind,
its draft, its diagnostics against what a send attaches — and sends nothing. Add
`feedback-send` to send one, with `VEMRY_API_BASE` pointing at a local vemry-api (never at
the real service), or `feedback-offline`, with it pointing at a port nobody listens on, to
check the failure path and its mail fallback.

`table` drives a table in a note: `/table` and a sized `/table2x4` from the slash menu,
Tab, Shift-Tab and Enter in its source, the rendered table's add bars, the Table entries
of the context menu on a rendered cell, and the palette's table commands — in a scratch
vault, going back to yours before it ends.

`notetable` drives embedded note tables end to end in a scratch research vault:
the starter live table over `references/`, multi-value tag grouping and folding,
column sorting, toolbar Group and Columns popovers (including adding a custom
column), inline multi-tag / text / state cell editing persisted to YAML
frontmatter, inline `+ New entry` and per-group `+` creation, toolbar `Fill with AI`
handoff to `/catalog-sources`, `/notetable` slash insertion, and the
`insert-note-table` command.

`onboarding` drives what a first launch meets: the welcome page's way into the example
vault, the new-vault dialog's templates, a vault created for product work (its starter
note, its block types, the methods the research panel leads with, the model setup when
nothing can be sent to), and a rename in the file tree taking its links along and giving
them back on undo. The welcome page is part of the pass only on a profile with no vault
yet, which is what the fresh profile below gives.

`readme` takes the README's four pictures (`docs/assets/`): the chapter under study, the
Board, the Graph and the write gate, staged in the example vault with the window's clock
pinned to the day the example's story is told from, the interface in English and the
light palette. The write gate's picture is a staged request — a real diff of the
example's own note in the real dialog, no model turn. It captures the window at the
display's scale; the files in the repository are 1280 × 820, which is the size a fresh
profile's window opens at on the display they were taken on.

```bash
VEMRY_PROBE=readme,exit VEMRY_PROBE_SHOTS=/tmp/vemry-readme pnpm tauri dev --config '{"identifier":"app.vemry.devprobe"}'
for f in hero kanban graph permission-diff; do sips -z 820 1280 /tmp/vemry-readme/$f.png --out docs/assets/$f.png; done
```

`skills` runs real turns through the built-in skills against the model the profile has
configured, each in a scratch vault seeded for the case: an asset analysed from a clipped
factsheet, the holdings reviewed and the allocation block the model wrote then run in the
editor, a trade recorded, a short drama outlined (the open choices asked first), an
episode written and a seeded contradiction found, claims, a comparison, a hypothesis,
a meeting's actions and decisions, an iteration with its two cards, a PRD from scattered
input, the decisions with nothing behind them and one superseded, release notes alone,
the morning start in the example vault, the week's review, and three plain messages with
no skill (a section that is the user's to write, a task they say is done, a summary they
ask for). The gates are answered as a user who agrees would answer them, and each case
checks what reached the vault. The offline evals show that the tool calls a skill
prescribes work; this shows whether a model given the skill makes them. It spends
tokens. `skills-invest`, `skills-drama`, `skills-research`, `skills-product`,
`skills-daily` and `skills-chat` name the groups to run instead of all six;
`skills-web` (an asset analysed from a search) and `skills-webresearch` (a topic
researched) are the two that search the web and run only when named. A profile of its
own needs the provider and its key copied into its `settings.json` first; with only
those in it, no vault of yours is opened.

```bash
VEMRY_PROBE=skills,exit VEMRY_PROBE_SHOTS=/tmp/vemry-skills pnpm tauri dev --config '{"identifier":"app.vemry.devprobe"}'
```

A debug build shares the app-config directory with an installed vemry, so back up its
`settings.json` first if you go back and forth between the two — and its `account.json`
before pointing `VEMRY_API_BASE` anywhere: a server that does not know the device token
answers 401, and the app then forgets the sign-in. Or give the debug build a profile of
its own: the config directory follows the bundle identifier, so another identifier is a
fresh install that never touches the real one.

```bash
VEMRY_PROBE=onboarding,exit pnpm tauri dev --config '{"identifier":"app.vemry.devprobe"}'
```

## Principles (a PR is reviewed against these)

1. **Disk is the single source of truth**: no database; the index must be fully
   rebuildable from the files.
2. **No lock-in**: new syntax lands in [docs/SYNTAX.md](docs/SYNTAX.md) (with
   [SYNTAX.zh-CN.md](docs/SYNTAX.zh-CN.md) updated alongside) and degrades
   gracefully in a standard Markdown renderer that has never heard of it. No
   private formats.
3. **The permission boundary lives in Rust**: every AI write path goes through
   `PermissionGate`; the frontend only renders the decision.
4. **Offline first**: exactly six controlled network exits — the LLM channel
   (server-side search included), a browser window the user opened, a
   blocking-rule download, the image proxy for the reader, the clipper and the
   remote images the user loads in a note (`vemry-asset://`), the update check and download (user-triggered by
   default), and the hosted account and relay (only after signing in — feedback the user
   sends aside — and for model requests only while a vemry hosted model is chosen; see
   ARCHITECTURE's "The network-exit list"). No
   other network calls, and no telemetry.
5. **Everything is a command**: a new capability registers in the command
   registry, not just as a button somewhere.
6. **Core depends on neither UI nor AI**: `vemry-core` stays free of Tauri and
   agent dependencies so it can be reused on its own; `vemry-script` depends only
   on core.
7. **Copy has a single source**: user-visible strings live in `locales/*.json`
   (English and Chinese in `scripts/gen-locales.py`, the other languages as
   overlays in `locales/src/`; regenerate after either), never hardcoded in a
   component or a command; new terms go through [docs/GLOSSARY.md](docs/GLOSSARY.md)
   before they reach a catalog; the two READMEs mirror each other section for
   section, and are the only two — other languages get the website, not a README.
   Copy that goes to the model (prompt envelopes, tool errors) and errors from the
   script API are two different audiences — both are English, and neither belongs
   in the catalog.
8. **Arbitrary code never runs by itself**: every script and code-block execution
   path starts from an explicit user action (a command, a run button, a trigger
   the user installed). The agent gets no tool that can execute arbitrary code.
9. **The user stays the author**: an AI feature is reviewed by what the user
   understands, keeps or decides after it runs, not by what it produces. The
   chores (clipping, translating, filing, tracing sources, making cards) may be
   done for the user; the reading, the retelling and the decisions are never done
   instead of them. Outward copy says what the reader gets, never what they must
   do (the fixed phrasings in the glossary).
10. **The interface language is data**: dates and numbers are shown through
   `Intl` with `i18n.locale`, names sort through `compareNames`, fonts and line
   breaking follow the `lang` attribute. What is written to disk never follows the
   interface language — ISO dates, `every 2 weeks`, `3d2h`, callout type names,
   the `/` commands — so a note is the same file on a Japanese and a German
   machine. No `Ctrl+Alt+<letter>` shortcut: on French, German and Spanish layouts AltGr
   is Ctrl+Alt, so such a binding steals a character key.

## Writing

Everything written in this repository is in English — commit messages, PR text,
code comments and documentation. `README.zh-CN.md`, `docs/GETTING-STARTED.zh-CN.md`
and `docs/SYNTAX.zh-CN.md` are the three deliberate exceptions: user-facing
translations that mirror their English originals and change with them. See
CLAUDE.md for the full convention, including the rule against naming other products.

## License

[FSL-1.1-ALv2](LICENSE): source-available, any use except a competing commercial
product, each version converting to Apache-2.0 two years after release. Because
pull requests are not open, there is no contributor agreement to sign up front;
a contributor grants the licensor the rights to their contribution as part of
becoming a collaborator (see the top of this document).
