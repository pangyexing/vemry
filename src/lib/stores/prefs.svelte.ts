// The in-process mirror of behavioural preferences. Rust's settings.json is the single
// source of truth; this only caches the fields the editor's click path has to read
// synchronously (a click gesture cannot await an IPC round trip). App refreshes it once
// at startup, the settings dialog after every field it writes (settings/form.svelte.ts),
// a model picked anywhere after its write, and `listen` whenever Rust says the settings
// or the account changed — which is how a window keeps up with a change made in another.
import { api, onAccountChanged, onSettingsChanged, type CaptureTarget, type ModelGroup, type ModelRef, type ProviderKind, type SettingsView } from "$lib/api";
import { setAlwaysLoadRemote } from "$lib/editor/remoteimages";

/** settings.rs default_capture_hotkey, in the shortcut plugin's grammar; the settings page's "reset" puts it back. */
export const CAPTURE_HOTKEY_DEFAULT = "Alt+Shift+Space";

class PrefsStore {
  /** An ordinary click on a rendered link in the editor opens it; with it off, only
   *  ⌘/Ctrl+click does. The default matches Rust's default_true, so the behaviour is
   *  already right before the IPC returns. */
  clickOpensLinks = $state(true);
  /** The model id requests actually name (the composer's model chip) — Rust's active_model. */
  model = $state("");
  /** The current model as a choice (provider and model id): the checked row in every picker. */
  chatModel = $state<ModelRef>({ provider: "", model: "" });
  /** Every model the pickers offer, grouped by provider (vemry hosted first when signed in). */
  modelChoices = $state<ModelGroup[]>([]);
  /** Why the current model cannot be sent to yet, in the user's words; null when it can. */
  chatUnready = $state<string | null>(null);
  /** Whether the current model goes through vemry hosted; the status bar shows the hosted quota only then. */
  provider = $state<ProviderKind>("custom");
  /** The value of the "AI web search" switch — the composer's model menu and the settings page write the same field. */
  webSearchEnabled = $state(false);
  /** Whether the provider runs the search at all (the endpoint is DeepSeek) — derived on the Rust side, and the check is not reimplemented in the frontend; the menu item is disabled without it. */
  webSearchAvailable = $state(false);
  /** Whether search will really take effect (the switch is on and the provider runs it) — derived on the Rust side. */
  webSearchActive = $state(false);
  /** The note body's font size (px), applied through the --fs-note variable; Editor's effect uses it to trigger requestMeasure. */
  noteFontSize = $state(16);
  /** The readable-line-width switch; Editor's effect uses it to trigger requestMeasure. */
  readableLineWidth = $state(true);
  /** Whether AI blocks awaiting review show their amber bar in the editor. */
  provenanceMarks = $state(true);
  /** Rich-text pastes into the editor are converted to Markdown (the same switch as clip formatting). */
  formatClips = $state(true);
  /** The global default thinking level (none/low/high/max); the fallback value of the composer's quick-switch button. */
  reasoningEffort = $state("high");
  /** Whether the level really takes effect (the endpoint is DeepSeek) — derived on the Rust side, and the check is not reimplemented in the frontend. */
  reasoningEffortActive = $state(false);
  /** The selected model has no image understanding (DeepSeek's pro model): the
   *  composer warns once when an image is attached. Decided on the Rust side next to
   *  the other provider predicates; not reimplemented here. */
  imagesUnsupported = $state(false);
  /** Side-by-side translation's target language ("" = the interface language): the status bar's chip asks whether the open note is already in it. */
  translateTarget = $state("");
  /** Quick capture: the global shortcut in the plugin's grammar (the activity bar's
   *  hint and the palette row render it through capture.ts's hotkeyLabel), and where
   *  Enter lands a capture — read by the capture window at the moment of landing. */
  captureHotkey = $state(CAPTURE_HOTKEY_DEFAULT);
  captureTarget = $state<CaptureTarget>("inbox");
  captureAsTask = $state(true);
  capturePinnedPath = $state("");
  capturePinnedHeading = $state("");
  /** Which methods the research panel leads with in the open vault: "product", or "" for
   *  study and research. The vault's own (its .vemry/config.json), served with the settings. */
  vaultFocus = $state("");

  /** Returns the full settings it fetched, which the startup path consumes along the way (saving a second IPC). */
  async refresh(): Promise<SettingsView | undefined> {
    try {
      const s = await api.settingsGet();
      this.clickOpensLinks = s.click_opens_links;
      this.model = s.active_model;
      this.chatModel = s.chat_model;
      this.modelChoices = s.model_choices;
      this.chatUnready = s.chat_unready;
      this.provider = s.provider;
      this.webSearchEnabled = s.web_search_enabled;
      this.webSearchAvailable = s.web_search_available;
      this.webSearchActive = s.web_search_active;
      this.applyNoteFontSize(s.note_font_size);
      this.applyReadableLineWidth(s.readable_line_width);
      this.provenanceMarks = s.provenance_marks;
      this.formatClips = s.format_clips;
      // A note's remote images: the editor's placeholders read it there (remoteimages.ts)
      setAlwaysLoadRemote(s.note_remote_images);
      this.reasoningEffort = s.reasoning_effort;
      this.reasoningEffortActive = s.reasoning_effort_active;
      this.imagesUnsupported = s.images_unsupported;
      this.translateTarget = s.translate_target;
      this.captureHotkey = s.capture_hotkey;
      this.captureTarget = s.capture_target;
      this.captureAsTask = s.capture_as_task;
      this.capturePinnedPath = s.capture_pinned_path;
      this.capturePinnedHeading = s.capture_pinned_heading;
      this.vaultFocus = s.vault_focus;
      return s;
    } catch {
      // Failing to fetch keeps the current values
      return undefined;
    }
  }

  /** Apply the font size to :root's --fs-note, which the CSS of the editor and the
   *  reading projection picks up immediately.
   *  The clamp guards against a value edited out of range in settings.json (the same
   *  15-18 as settings_set). */
  applyNoteFontSize(px: number) {
    const v = Math.min(18, Math.max(15, Math.round(px) || 16));
    this.noteFontSize = v;
    document.documentElement.style.setProperty("--fs-note", `${v}px`);
  }

  /** Readable line width: on = remove the override and return to app.css's default
   *  column-width curve (that clamp is defined only there and is not copied out here);
   *  off = none, so max-width is unbounded and the editor and the reading projection
   *  fill the pane. */
  applyReadableLineWidth(on: boolean) {
    this.readableLineWidth = on;
    const st = document.documentElement.style;
    // The base width and every per-script override (app.css) read --content-width-off
    // first, so this one property switches every column off
    if (on) st.removeProperty("--content-width-off");
    else st.setProperty("--content-width-off", "none");
  }

  #external = new Set<(s: SettingsView) => void>();

  /** Be told of a read caused by a change made elsewhere (another window, the account):
   *  the open settings dialog takes it. Returns the unsubscribe. */
  onExternal(cb: (s: SettingsView) => void): () => void {
    this.#external.add(cb);
    return () => this.#external.delete(cb);
  }

  /** Follow every change of the settings or the account, wherever it was made: Rust emits
   *  settings://changed after each write and account://changed on sign-in, sign-out and
   *  refresh (which bring or take away the hosted models). Each window calls it once. */
  async listen(): Promise<() => void> {
    const again = async () => {
      const s = await this.refresh();
      if (s) for (const cb of this.#external) cb(s);
    };
    const offs = await Promise.all([onSettingsChanged(() => void again()), onAccountChanged(() => void again())]);
    return () => offs.forEach((off) => off());
  }
}

export const prefs = new PrefsStore();
