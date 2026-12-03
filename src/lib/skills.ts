// What the UI says about a skill. A built-in skill's file is English (the model reads it),
// so its title and one-line description for the welcome, the / picker and Settings come
// from the catalog (`skill.<name>.title` / `.desc`); a vault's own skill shows the
// description its author wrote, and an override of a built-in shows its own description
// when it has one (it is the user's file) and the catalog's otherwise.
import { t, hasKey } from "$lib/i18n/i18n.svelte";
import type { SkillEntry } from "$lib/api";

/** The scenes the welcome groups the built-ins by; the names inside a scene are in the
 *  order of use, not alphabetical. A vault's own skills form a group of their own.
 *  Study (a text read until it is understood) and research (a question answered from
 *  sources) are two scenes: a vault for research or for a product leads with the second
 *  and has little use for the first. */
type Scene = "study" | "research" | "daily" | "product" | "tidy" | "invest" | "drama";
const SKILL_GROUPS: Record<Scene, string[]> = {
  study: ["study", "tutor"],
  research: ["research", "catalog-sources", "compare", "claims", "hypothesis"],
  tidy: ["tidy-note", "tidy", "tidy-inbox"],
  daily: ["daily-start", "daily-close", "weekly-report", "meeting-actions"],
  product: ["prd", "feedback-triage", "decision-log", "iteration-plan", "brief", "retro"],
  invest: ["asset-analysis", "portfolio-review", "trade-journal"],
  drama: ["drama-outline", "drama-script", "drama-check"],
};
/** What a vault is for, as `.vemry/config.json`'s `focus` spells it; "" is study, the default. */
export const VAULT_FOCUSES = ["", "research", "product", "invest", "drama"] as const;
/** Which scenes the welcome leads with, by what the vault is for (`prefs.vaultFocus`), and
 *  which it folds behind one "more" button: twenty-five methods at once is a wall, and
 *  the ones a vault is not for should not stand in front of the ones it is. The order
 *  within each list is the order shown. A product starts from what is known about its
 *  users and its alternatives, and an investment from what is known about the asset, so
 *  both lead with research as well; a drama is written and then put in order. */
const SCENE_ORDER: Record<string, { open: Scene[]; folded: Scene[] }> = {
  "": { open: ["study", "research", "tidy"], folded: ["daily", "product", "invest", "drama"] },
  research: { open: ["research", "study", "tidy"], folded: ["daily", "product", "invest", "drama"] },
  product: { open: ["product", "research"], folded: ["daily", "tidy", "study", "invest", "drama"] },
  invest: { open: ["invest", "research"], folded: ["daily", "tidy", "study", "product", "drama"] },
  drama: { open: ["drama", "tidy"], folded: ["daily", "research", "study", "product", "invest"] },
};

/** Which layer a row is, as the UI names it: a built-in, a vault's own skill, or a
 *  customised copy shadowing a built-in. Settings and the `/` picker must agree —
 *  "override" is exactly the distinction the customise/restore buttons act on. */
export function skillSourceLabel(s: SkillEntry): string {
  return t(s.source === "builtin" ? "settings.skillBuiltin" : s.source === "override" ? "settings.skillOverride" : "settings.skillCustom");
}

function catalogued(s: SkillEntry, part: "title" | "desc"): string | null {
  const key = `skill.${s.name}.${part}`;
  return s.source !== "vault" && hasKey(key) ? t(key) : null;
}

/** The short title a chip shows: the catalog's for a built-in, the name for a vault skill. */
export function skillTitle(s: SkillEntry): string {
  return catalogued(s, "title") ?? s.name;
}

/** A skill known by name alone — a chip, the status strip, a sent turn's reference: the
 *  catalog's title when the name is a built-in's (an override keeps it, the name is the
 *  built-in's), else the name itself. */
export function skillTitleByName(name: string): string {
  const key = `skill.${name}.title`;
  return hasKey(key) ? t(key) : name;
}

/** What the composer asks once the skill is on the row: the catalog's line for that method
 *  (a topic, a note to @, or nothing but Enter); null for a vault's own skill, which has none. */
export function skillAskByName(name: string): string | null {
  const key = `skill.${name}.ask`;
  return hasKey(key) ? t(key) : null;
}

/** The one-line description: the author's own for a vault skill or a customised copy that has one, else the catalog's. */
export function skillDesc(s: SkillEntry): string {
  if (s.source !== "builtin" && s.description) return s.description;
  return catalogued(s, "desc") ?? s.description;
}

/** The welcome's opening line for a vault with this focus: what to hand over first. */
export function welcomeBodyKey(focus = "") {
  switch (focus) {
    case "research":
      return "chat.welcomeBodyResearch" as const;
    case "product":
      return "chat.welcomeBodyProduct" as const;
    case "invest":
      return "chat.welcomeBodyInvest" as const;
    case "drama":
      return "chat.welcomeBodyDrama" as const;
    default:
      return "chat.welcomeBody" as const;
  }
}

/** The enabled skills by scene, for a vault with this focus: the built-in groups (skills
 *  still enabled, in the scene's order), then the vault's own under "this vault". A group
 *  with nothing in it is left out. */
export function groupSkills(skills: SkillEntry[], focus = ""): { label: string; skills: SkillEntry[]; secondary: boolean }[] {
  const byName = new Map(skills.map((s) => [s.name, s]));
  const placed = new Set<string>();
  const out: { label: string; skills: SkillEntry[]; secondary: boolean }[] = [];
  const order = SCENE_ORDER[focus] ?? SCENE_ORDER[""];
  const add = (scene: Scene, secondary: boolean) => {
    const members = SKILL_GROUPS[scene].flatMap((n) => {
      const s = byName.get(n);
      if (!s) return [];
      placed.add(n);
      return [s];
    });
    if (members.length) out.push({ label: t(`skillGroup.${scene}`), skills: members, secondary });
  };
  for (const scene of order.open) add(scene, false);
  const lead = out.length;
  for (const scene of order.folded) add(scene, true);
  // The vault's own stand with the scenes it leads with, ahead of the fold: they were written for this vault
  const rest = skills.filter((s) => !placed.has(s.name));
  if (rest.length) out.splice(lead, 0, { label: t("skillGroup.vault"), skills: rest, secondary: false });
  return out;
}
