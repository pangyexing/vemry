//! Link rewriting when a note or a file moves: the references that pointed at the
//! old place are rewritten to the new one, in the spelling the author used (a bare
//! name stays a bare name while it still resolves uniquely, a path stays a path,
//! an encoded Markdown target stays encoded), everything else byte for byte, code
//! fences untouched. Pure planning: nothing here writes — the caller shows the plan
//! as a diff and lands it (the agent's move tools, behind the permission gate) or
//! lands it with the rename (`Vault::rename_path_relinking`, the user's own move in
//! the file tree).

use std::collections::{HashMap, HashSet};

use crate::attach_migrate::encode_target;
use crate::parser::{is_fence_close, parse_fence_open, parse_note, scan_inline};
use crate::{NoteId, Vault};

/// One note whose text changes because something it linked to moved.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Relink {
    pub path: String,
    /// How many link occurrences change in this note.
    pub links: usize,
    #[serde(skip)]
    pub old: String,
    #[serde(skip)]
    pub new: String,
}

/// What a move's link rewrite landed: the notes whose text changed (by the path
/// they have after the move), and how many links changed in them. A note edited
/// between the plan and the write is left alone and counted in `skipped`.
#[derive(Clone, Debug, Default, PartialEq, serde::Serialize)]
pub struct Relinked {
    pub notes: Vec<NoteId>,
    pub links: usize,
    pub skipped: usize,
}

/// Where a moved note is linked to after the move: its path without the
/// extension, its stem, and whether the stem alone still names it.
struct MoveTarget {
    path: String,
    stem: String,
    bare_ok: bool,
}

impl Vault {
    /// The notes whose wikilinks must change when `from` becomes `to`: every
    /// `[[…]]` that resolves to `from` (its heading, block ref and alias kept) is
    /// respelled — the new stem when a bare name would still resolve to the moved
    /// note uniquely, otherwise the new path. The moved note itself is included
    /// (a link to its own old name). Notes the index does not hold are not read.
    pub fn plan_note_move_links(&self, from: &NoteId, to: &NoteId) -> Vec<Relink> {
        let to_path = to.as_str().strip_suffix(".md").unwrap_or(to.as_str()).to_string();
        let to_stem = to.stem().to_string();
        // A bare name resolves through the name table: it is unambiguous only when no
        // other note (the moved one excluded) already answers to the new stem
        let bare_ok = !self.index().ids().any(|id| id != from && id != to && id.stem().eq_ignore_ascii_case(&to_stem));
        let mut sources: Vec<NoteId> = self.index().backlinks_of(from);
        if !sources.contains(from) {
            sources.push(from.clone());
        }
        let mut out = self.respell_wikilinks(&sources, |src, l| {
            if l.target.is_empty() || self.index().resolve_target(&l.target, src).as_ref() != Some(from) {
                return None;
            }
            let mut inner = if l.target.contains('/') || !bare_ok { to_path.clone() } else { to_stem.clone() };
            if let Some(h) = &l.heading {
                inner.push('#');
                inner.push_str(h);
            } else if let Some(id) = &l.block_ref {
                inner.push_str("#^");
                inner.push_str(id);
            }
            if let Some(a) = &l.alias {
                inner.push('|');
                inner.push_str(a);
            }
            Some(inner)
        });
        // The moved note's own text is keyed by its new path: the caller writes it after the rename
        let from_path = from.to_string();
        for r in out.iter_mut().filter(|r| r.path == from_path) {
            r.path = to.to_string();
        }
        out
    }

    /// The walk the wikilink planners share: read each source note, ask `respell`
    /// what each link should become (None leaves it alone) and splice the answers
    /// in. Private blocks are skipped: the agent's moves show this plan as a diff. A
    /// note whose text does not actually change is dropped, so `links > 0` always
    /// means bytes moved.
    fn respell_wikilinks(&self, sources: &[NoteId], mut respell: impl FnMut(&NoteId, &crate::WikiLink) -> Option<String>) -> Vec<Relink> {
        let mut out = Vec::new();
        for src in sources {
            let Ok(raw) = self.read_note(src) else { continue };
            if let Some((new, links)) = respell_note(&raw, false, |l| respell(src, l)) {
                out.push(Relink { path: src.to_string(), links, old: raw, new });
            }
        }
        out
    }

    /// The notes whose links to specific blocks must change when those blocks move
    /// from `from` to `to`: every `[[…#^id]]` whose note part resolves to `from` and
    /// whose id is one of `ids` is respelled with the destination's name (a bare
    /// name when it still resolves uniquely, else the path), heading and alias kept.
    pub fn plan_block_move_links(&self, from: &NoteId, to: &NoteId, ids: &[String]) -> Vec<Relink> {
        if ids.is_empty() {
            return vec![];
        }
        let to_path = to.as_str().strip_suffix(".md").unwrap_or(to.as_str()).to_string();
        let to_stem = to.stem().to_string();
        let bare_ok = !self.index().ids().any(|id| id != to && id.stem().eq_ignore_ascii_case(&to_stem));
        let mut sources: Vec<NoteId> = self.index().backlinks_of(from);
        for extra in [from, to] {
            if !sources.contains(extra) {
                sources.push(extra.clone());
            }
        }
        self.respell_wikilinks(&sources, |src, l| {
            let id = l.block_ref.as_ref()?;
            if !ids.iter().any(|x| x == id) {
                return None;
            }
            // an empty note part inside the source note means "this note"
            let resolved = if l.target.is_empty() { Some(src.clone()) } else { self.index().resolve_target(&l.target, src) };
            if resolved.as_ref() != Some(from) {
                return None;
            }
            let target = if l.target.contains('/') || !bare_ok { to_path.clone() } else { to_stem.clone() };
            let mut inner = format!("{target}#^{id}");
            if let Some(a) = &l.alias {
                inner.push('|');
                inner.push_str(a);
            }
            Some(inner)
        })
    }

    /// The notes whose references to a non-note file must change when it moves from
    /// `from_rel` to `to_rel`: Markdown links and embeds (`](path)`, raw and
    /// encoded), angle-bracket autolinks and wikilink embeds (`[[path`), plus the
    /// bare-filename form (`![[img.png]]`) when the file name changes and the old
    /// name was unique among the vault's files. Code fences are skipped.
    pub fn plan_file_move_links(&self, from_rel: &str, to_rel: &str) -> Vec<Relink> {
        let pairs = self.file_move_pairs(from_rel, to_rel);
        let mut out = Vec::new();
        for s in self.index().summaries() {
            let Ok(raw) = self.read_note(&s.id) else { continue };
            let (new, count) = replace_outside_fences(&raw, &pairs);
            if count > 0 {
                out.push(Relink { path: s.id.to_string(), links: count, old: raw, new });
            }
        }
        out
    }

    /// The literal spellings of a reference to the file at `from_rel`, each with
    /// what it becomes at `to_rel`.
    fn file_move_pairs(&self, from_rel: &str, to_rel: &str) -> Vec<(String, String)> {
        let from_name = from_rel.rsplit('/').next().unwrap_or(from_rel);
        let to_name = to_rel.rsplit('/').next().unwrap_or(to_rel);
        let mut pairs: Vec<(String, String)> = vec![
            (format!("]({from_rel})"), format!("]({to_rel})")),
            (format!("]({})", encode_target(from_rel)), format!("]({})", encode_target(to_rel))),
            (format!("<{from_rel}>"), format!("<{to_rel}>")),
            (format!("[[{from_rel}]]"), format!("[[{to_rel}]]")),
            (format!("[[{from_rel}|"), format!("[[{to_rel}|")),
        ];
        if from_name != to_name {
            // A bare file name resolves by shortest path: rewrite it only when it named this file alone
            let same_name = self.list_files().iter().filter(|f| f.rsplit('/').next() == Some(from_name)).count();
            if same_name <= 1 {
                pairs.push((format!("[[{from_name}]]"), format!("[[{to_name}]]")));
                pairs.push((format!("[[{from_name}|"), format!("[[{to_name}|")));
                pairs.push((format!("]({from_name})"), format!("]({to_name})")));
                pairs.push((format!("]({})", encode_target(from_name)), format!("]({})", encode_target(to_name))));
            }
        }
        pairs
    }

    /// The notes whose links must change when the user moves or renames the note,
    /// file or folder at `from_rel` to `to_rel` — everything under a folder moves
    /// with it. One plan for both kinds of reference: wikilinks that resolve to a
    /// moved note are respelled as `plan_note_move_links` respells them (a link
    /// whose spelling still names the note is left byte for byte), and the path
    /// forms (`](path)`, `<path>`, `[[path`) follow as `plan_file_move_links`
    /// rewrites them. This is the user's own move, so the links inside private
    /// blocks follow too. A moved note's own text is keyed by the path it has
    /// after the move. Planned against the index as it stands: call it before the
    /// rename.
    pub fn plan_path_move_links(&self, from_rel: &str, to_rel: &str) -> Vec<Relink> {
        let is_dir = self.root().join(from_rel).is_dir();
        let from_dir = format!("{from_rel}/");
        let dest = |p: &str| -> Option<String> {
            if p == from_rel {
                Some(to_rel.to_string())
            } else if is_dir {
                p.strip_prefix(&from_dir).map(|rest| format!("{to_rel}/{rest}"))
            } else {
                None
            }
        };
        // How many notes answer to each stem: a bare name is unambiguous only when
        // the moved note is the one note that will carry it
        let mut stems: HashMap<String, usize> = HashMap::new();
        for id in self.index().ids() {
            *stems.entry(id.stem().to_ascii_lowercase()).or_default() += 1;
        }
        let mut targets: HashMap<NoteId, MoveTarget> = HashMap::new();
        for id in self.index().ids() {
            let Some(to) = dest(id.as_str()).filter(|t| t.ends_with(".md")).map(|t| NoteId::new(&t)) else { continue };
            let stem = to.stem().to_string();
            let key = stem.to_ascii_lowercase();
            let others = stems.get(&key).copied().unwrap_or(0) - usize::from(id.stem().to_ascii_lowercase() == key);
            let path = to.as_str().strip_suffix(".md").unwrap_or(to.as_str()).to_string();
            targets.insert(id.clone(), MoveTarget { path, stem, bare_ok: others == 0 });
        }
        let mut sources: HashSet<NoteId> = targets.keys().cloned().collect();
        for id in targets.keys() {
            sources.extend(self.index().backlinks_of(id));
        }
        // The path forms: a file is named whole, a folder by its prefix
        let pairs = if is_dir {
            let to_dir = format!("{to_rel}/");
            let mut p = vec![
                (format!("]({from_dir}"), format!("]({to_dir}")),
                (format!("]({}", encode_target(&from_dir)), format!("]({}", encode_target(&to_dir))),
                (format!("[[{from_dir}"), format!("[[{to_dir}")),
            ];
            p.dedup();
            p
        } else {
            self.file_move_pairs(from_rel, to_rel)
        };
        // An autolink to a file under a moved folder is rewritten by what it names,
        // not by its prefix: `<notes/` would also match a tag of a folder's name
        let moved_files: HashSet<String> = if is_dir { self.list_files().into_iter().filter(|f| f.starts_with(&from_dir)).collect() } else { HashSet::new() };
        let mut out = Vec::new();
        for s in self.index().summaries() {
            let Ok(raw) = self.read_note(&s.id) else { continue };
            let mut links = 0;
            let mut text = std::borrow::Cow::Borrowed(raw.as_str());
            // A private block's links are in no index: a note holding one is walked whether or not the link graph names it
            if !targets.is_empty() && (sources.contains(&s.id) || contains_ignore_ascii_case(&raw, "[!private")) {
                let respelled = respell_note(&raw, true, |l| {
                    if l.target.is_empty() {
                        return None;
                    }
                    let t = targets.get(&self.index().resolve_target(&l.target, &s.id)?)?;
                    let target = if l.target.contains('/') || !t.bare_ok { &t.path } else { &t.stem };
                    // The author's spelling already names the note where it now is
                    if *target == l.target {
                        return None;
                    }
                    let mut inner = target.clone();
                    if let Some(h) = &l.heading {
                        inner.push('#');
                        inner.push_str(h);
                    } else if let Some(id) = &l.block_ref {
                        inner.push_str("#^");
                        inner.push_str(id);
                    }
                    if let Some(a) = &l.alias {
                        inner.push('|');
                        inner.push_str(a);
                    }
                    Some(inner)
                });
                if let Some((new, n)) = respelled {
                    text = std::borrow::Cow::Owned(new);
                    links += n;
                }
            }
            let (new, n) = rewrite_outside_fences(&text, |line| {
                let (line, n) = replace_pairs(line, &pairs);
                if moved_files.is_empty() {
                    return (line, n);
                }
                match replace_autolinks(&line, &from_dir, |rel| moved_files.contains(rel).then(|| format!("{to_rel}/{}", &rel[from_dir.len()..]))) {
                    (_, 0) => (line, n),
                    (rewritten, m) => (std::borrow::Cow::Owned(rewritten.into_owned()), n + m),
                }
            });
            links += n;
            if links > 0 && new != raw {
                let path = dest(s.id.as_str()).unwrap_or_else(|| s.id.to_string());
                out.push(Relink { path, links, old: raw, new });
            }
        }
        out
    }
}

/// One note's wikilinks respelled: `respell` says what the inside of each `[[…]]`
/// becomes (None leaves it alone). With `private`, the links inside private blocks
/// are walked too — the parser keeps those out of the index, so they are scanned
/// here. Returns the new text and how many links changed, or None when none did.
fn respell_note(raw: &str, private: bool, mut respell: impl FnMut(&crate::WikiLink) -> Option<String>) -> Option<(String, usize)> {
    let parsed = parse_note(raw);
    let mut edits: Vec<(std::ops::Range<usize>, String)> = Vec::new();
    for b in &parsed.blocks {
        let scanned;
        let links = if matches!(b.kind, crate::BlockKind::Private) {
            if !private {
                continue;
            }
            scanned = scan_inline(&raw[b.span.clone()], b.span.start).0;
            &scanned
        } else {
            &b.links
        };
        for l in links {
            if let Some(inner) = respell(l) {
                edits.push((l.span.clone(), format!("[[{inner}]]")));
            }
        }
    }
    if edits.is_empty() {
        return None;
    }
    edits.sort_by_key(|(r, _)| r.start);
    let mut new = String::with_capacity(raw.len());
    let mut pos = 0;
    for (r, rep) in &edits {
        if r.start < pos {
            continue; // overlapping spans never happen; defensive
        }
        new.push_str(&raw[pos..r.start]);
        new.push_str(rep);
        pos = r.end;
    }
    new.push_str(&raw[pos..]);
    (new != raw).then_some((new, edits.len()))
}

fn contains_ignore_ascii_case(haystack: &str, needle: &str) -> bool {
    let (h, n) = (haystack.as_bytes(), needle.as_bytes());
    h.len() >= n.len() && h.windows(n.len()).any(|w| w.eq_ignore_ascii_case(n))
}

/// The literal substitutions of one line; a line with no match is borrowed as it is.
fn replace_pairs<'a>(line: &'a str, pairs: &[(String, String)]) -> (std::borrow::Cow<'a, str>, usize) {
    let mut cur = std::borrow::Cow::Borrowed(line);
    let mut count = 0;
    for (old, new) in pairs {
        let n = cur.matches(old.as_str()).count();
        if n > 0 {
            cur = std::borrow::Cow::Owned(cur.replace(old.as_str(), new.as_str()));
            count += n;
        }
    }
    (cur, count)
}

/// Rewrite the `<prefix…>` autolinks of one line: `moved` is asked about the text
/// between the brackets and answers with what it becomes (None leaves it alone).
fn replace_autolinks<'a>(line: &'a str, prefix: &str, moved: impl Fn(&str) -> Option<String>) -> (std::borrow::Cow<'a, str>, usize) {
    let open = format!("<{prefix}");
    if !line.contains(open.as_str()) {
        return (std::borrow::Cow::Borrowed(line), 0);
    }
    let mut out = String::with_capacity(line.len());
    let mut count = 0;
    let mut rest = line;
    while let Some(at) = rest.find(open.as_str()) {
        let inner_start = at + 1;
        let Some(len) = rest[inner_start..].find('>') else { break };
        out.push_str(&rest[..inner_start]);
        let inner = &rest[inner_start..inner_start + len];
        match moved(inner) {
            Some(to) => {
                out.push_str(&to);
                count += 1;
            }
            None => out.push_str(inner),
        }
        rest = &rest[inner_start + len..];
    }
    out.push_str(rest);
    (std::borrow::Cow::Owned(out), count)
}

/// Literal substitutions applied to every line outside code fences; returns the
/// new text and how many replacements were made.
pub(crate) fn replace_outside_fences(content: &str, pairs: &[(String, String)]) -> (String, usize) {
    rewrite_outside_fences(content, |line| replace_pairs(line, pairs))
}

/// Every line outside code fences passed through `rewrite`, which answers with the
/// line as it should be and how many references it changed. The one fence state
/// machine the link rewriters share (the attachment migrator's bucket rename is
/// another caller) — it reuses the parser's `parse_fence_open`/`is_fence_close`, so
/// the rewriters and the indexer give the same answer to "where is the code".
fn rewrite_outside_fences<'a>(content: &'a str, rewrite: impl Fn(&'a str) -> (std::borrow::Cow<'a, str>, usize)) -> (String, usize) {
    let mut out = String::with_capacity(content.len());
    let mut count = 0;
    let mut fence: Option<(char, usize)> = None;
    for line in content.split_inclusive('\n') {
        let trimmed = line.trim_start();
        if let Some((ch, len)) = fence {
            if is_fence_close(trimmed, ch, len) {
                fence = None;
            }
            out.push_str(line);
            continue;
        }
        if let Some((ch, len, _)) = parse_fence_open(trimmed) {
            fence = Some((ch, len));
            out.push_str(line);
            continue;
        }
        let (new, n) = rewrite(line);
        count += n;
        out.push_str(&new);
    }
    (out, count)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vault_with(files: &[(&str, &str)]) -> (tempfile::TempDir, Vault) {
        let dir = tempfile::tempdir().unwrap();
        for (p, c) in files {
            let abs = dir.path().join(p);
            std::fs::create_dir_all(abs.parent().unwrap()).unwrap();
            std::fs::write(abs, c).unwrap();
        }
        let v = Vault::open(dir.path()).unwrap();
        (dir, v)
    }

    #[test]
    fn note_move_respells_links_in_the_authors_form() {
        let (_d, v) = vault_with(&[
            ("inbox/Idea.md", "# Idea\n\nsee [[Idea#Top|me]] ^k1\n\n## Top\n"),
            ("A.md", "bare [[Idea]] and path [[inbox/Idea#^k1]] and ![[Idea]] and alias [[inbox/Idea|the idea]]\n```\n[[Idea]] in code\n```\n"),
            ("B.md", "unrelated [[Other]]\n"),
        ]);
        let from = NoteId::new("inbox/Idea.md");
        let to = NoteId::new("projects/Idea Two.md");
        let plan = v.plan_note_move_links(&from, &to);
        let a = plan.iter().find(|r| r.path == "A.md").unwrap();
        assert_eq!(a.links, 4);
        assert_eq!(a.new, "bare [[Idea Two]] and path [[projects/Idea Two#^k1]] and ![[Idea Two]] and alias [[projects/Idea Two|the idea]]\n```\n[[Idea]] in code\n```\n");
        let own = plan.iter().find(|r| r.path == "projects/Idea Two.md").unwrap();
        assert_eq!(own.new, "# Idea\n\nsee [[Idea Two#Top|me]] ^k1\n\n## Top\n");
        assert!(!plan.iter().any(|r| r.path == "B.md"));
    }

    #[test]
    fn note_move_uses_the_path_when_the_new_name_is_taken() {
        let (_d, v) = vault_with(&[("Idea.md", "# Idea\n"), ("archive/Plan.md", "# Plan\n"), ("A.md", "[[Idea]]\n")]);
        let plan = v.plan_note_move_links(&NoteId::new("Idea.md"), &NoteId::new("new/Plan.md"));
        assert_eq!(plan[0].new, "[[new/Plan]]\n");
    }

    #[test]
    fn block_move_respells_only_the_moved_ids() {
        let (_d, v) = vault_with(&[
            ("Src.md", "# Src\n\nkeep ^k1\n\ngo ^g1\n"),
            ("Dst.md", "# Dst\n"),
            ("Ref.md", "[[Src#^g1]] and [[Src#^k1]] and [[Src#^g1|alias]]\n"),
        ]);
        let plan = v.plan_block_move_links(&NoteId::new("Src.md"), &NoteId::new("Dst.md"), &["g1".into()]);
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].links, 2);
        assert_eq!(plan[0].new, "[[Dst#^g1]] and [[Src#^k1]] and [[Dst#^g1|alias]]\n");
    }

    #[test]
    fn file_move_rewrites_embeds_and_links_outside_fences() {
        let (_d, v) = vault_with(&[
            ("A.md", "![[shot.png]] and ![](attachments/A/shot.png) and [x](attachments/A/shot%20two.png) <attachments/A/shot.png>\n```\n![[shot.png]]\n```\n"),
        ]);
        std::fs::create_dir_all(v.root().join("attachments/A")).unwrap();
        std::fs::write(v.root().join("attachments/A/shot.png"), b"x").unwrap();
        let plan = v.plan_file_move_links("attachments/A/shot.png", "assets/gw/shot-1.png");
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].links, 3);
        assert_eq!(plan[0].new, "![[shot-1.png]] and ![](assets/gw/shot-1.png) and [x](attachments/A/shot%20two.png) <assets/gw/shot-1.png>\n```\n![[shot.png]]\n```\n");
    }

    #[test]
    fn path_move_of_a_note_follows_in_every_spelling() {
        let (_d, v) = vault_with(&[
            ("inbox/Idea.md", "# Idea\n\nsee [[Idea#Top|me]]\n\n## Top\n"),
            (
                "A.md",
                "bare [[Idea]] path [[inbox/Idea#^k1]] md [x](inbox/Idea.md)\n\n> [!private]\n> hidden [[Idea]]\n\n```\n[[Idea]] in code\n```\n",
            ),
            ("B.md", "unrelated [[Other]]\n"),
        ]);
        let plan = v.plan_path_move_links("inbox/Idea.md", "projects/Idea Two.md");
        let a = plan.iter().find(|r| r.path == "A.md").unwrap();
        assert_eq!(
            a.new,
            "bare [[Idea Two]] path [[projects/Idea Two#^k1]] md [x](projects/Idea Two.md)\n\n> [!private]\n> hidden [[Idea Two]]\n\n```\n[[Idea]] in code\n```\n"
        );
        assert_eq!(a.links, 4);
        // the moved note's own link, keyed by where the note lands
        let own = plan.iter().find(|r| r.path == "projects/Idea Two.md").unwrap();
        assert_eq!(own.new, "# Idea\n\nsee [[Idea Two#Top|me]]\n\n## Top\n");
        assert_eq!(plan.len(), 2);
    }

    #[test]
    fn path_move_that_keeps_the_name_leaves_bare_links_alone() {
        let (_d, v) = vault_with(&[("inbox/Idea.md", "# Idea\n"), ("A.md", "bare [[Idea]] and [[ Idea |spaced]]\n"), ("B.md", "path [[inbox/Idea]]\n")]);
        let plan = v.plan_path_move_links("inbox/Idea.md", "projects/Idea.md");
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].path, "B.md");
        assert_eq!(plan[0].new, "path [[projects/Idea]]\n");
    }

    #[test]
    fn path_move_of_a_folder_follows_everything_under_it() {
        let (_d, v) = vault_with(&[
            ("lab/One.md", "# One\n\nnext [[lab/Two]] and ![](lab/img/plot.png)\n"),
            ("lab/Two.md", "# Two\n"),
            ("Hub.md", "[[One]] [[lab/Two|two]] ![[lab/img/plot.png]] <lab/img/plot.png> <lab/> <lab/missing.png>\n"),
        ]);
        std::fs::create_dir_all(v.root().join("lab/img")).unwrap();
        std::fs::write(v.root().join("lab/img/plot.png"), b"x").unwrap();
        let plan = v.plan_path_move_links("lab", "archive/lab 2026");
        let hub = plan.iter().find(|r| r.path == "Hub.md").unwrap();
        assert_eq!(
            hub.new,
            "[[One]] [[archive/lab 2026/Two|two]] ![[archive/lab 2026/img/plot.png]] <archive/lab 2026/img/plot.png> <lab/> <lab/missing.png>\n"
        );
        assert_eq!(hub.links, 3);
        let one = plan.iter().find(|r| r.path == "archive/lab 2026/One.md").unwrap();
        assert_eq!(one.new, "# One\n\nnext [[archive/lab 2026/Two]] and ![](archive/lab 2026/img/plot.png)\n");
        assert_eq!(plan.len(), 2);
    }

    #[test]
    fn path_move_pins_a_bare_link_when_the_new_name_is_shared() {
        let (_d, v) = vault_with(&[("Idea.md", "# Idea\n"), ("archive/Plan.md", "# Plan\n"), ("A.md", "[[Idea]]\n")]);
        let plan = v.plan_path_move_links("Idea.md", "new/Plan.md");
        assert_eq!(plan[0].new, "[[new/Plan]]\n");
    }

    #[test]
    fn rename_with_links_lands_the_plan_and_renaming_back_restores_the_text() {
        let a = "bare [[Idea]] and [[inbox/Idea|alias]]\n";
        let (_d, mut v) = vault_with(&[("inbox/Idea.md", "# Idea\n\nself [[Idea]]\n"), ("A.md", a), ("B.md", "none\n")]);
        let (rel, done) = v.rename_path_relinking("inbox/Idea.md", "projects/Idea Two.md").unwrap();
        assert_eq!(rel, "projects/Idea Two.md");
        assert_eq!((done.links, done.skipped), (3, 0));
        let mut notes: Vec<&str> = done.notes.iter().map(|n| n.as_str()).collect();
        notes.sort();
        assert_eq!(notes, ["A.md", "projects/Idea Two.md"]);
        assert_eq!(v.read_note(&NoteId::new("A.md")).unwrap(), "bare [[Idea Two]] and [[projects/Idea Two|alias]]\n");
        assert_eq!(v.read_note(&NoteId::new("projects/Idea Two.md")).unwrap(), "# Idea\n\nself [[Idea Two]]\n");
        // the index follows: the link resolves again, from the new spelling
        assert_eq!(v.index().backlinks_of(&NoteId::new("projects/Idea Two.md")), [NoteId::new("A.md")]);
        let (_, back) = v.rename_path_relinking("projects/Idea Two.md", "inbox/Idea.md").unwrap();
        assert_eq!(back.links, 3);
        assert_eq!(v.read_note(&NoteId::new("A.md")).unwrap(), a);
        assert_eq!(v.read_note(&NoteId::new("inbox/Idea.md")).unwrap(), "# Idea\n\nself [[Idea]]\n");
    }
}
