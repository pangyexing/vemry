//! The example vault, carried inside the app: every file of `examples/demo-vault`
//! (build.rs lists them, leaving out the state the app itself writes into a vault).
//! "Open the example vault" writes them into a folder the user picks, so a first
//! launch has something to look at without a clone of the repository, an account or
//! the network. The copy is an ordinary vault from then on: nothing ties it back to
//! the app, and editing or deleting it is the user's own business.

use std::path::Path;

include!(concat!(env!("OUT_DIR"), "/example_vault.rs"));

/// The note the example opens on.
pub const START_NOTE: &str = "Start Here.md";

/// Write every file of the example vault under `dir` (created if missing). The
/// caller has checked that `dir` holds nothing yet.
pub fn write_to(dir: &Path) -> std::io::Result<()> {
    for (rel, bytes) in FILES {
        let path = dir.join(rel);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(path, bytes)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_example_carries_its_notes_and_none_of_the_app_state() {
        let has = |p: &str| FILES.iter().any(|(rel, _)| *rel == p);
        assert!(has(START_NOTE));
        assert!(has("VEMRY.md"));
        assert!(has(".vemry/privacy"));
        assert!(has(".vemry/types/card.md"));
        assert!(FILES.iter().any(|(rel, _)| rel.starts_with(".vemry/sessions/") && rel.ends_with(".jsonl")));
        for (rel, _) in FILES {
            assert!(!rel.ends_with(".history.json") && !rel.starts_with(".vemry/history/"), "{rel}");
            assert!(!matches!(*rel, ".vemry/config.json" | ".vemry/provenance.jsonl" | ".vemry/block-times.json"), "{rel}");
        }
    }

    #[test]
    fn the_example_opens_as_a_vault() {
        let dir = std::env::temp_dir().join(format!("vemry-example-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        write_to(&dir).unwrap();
        let vault = vemry_core::Vault::open(&dir).unwrap();
        assert!(vault.index().note_count() > 20);
        assert!(vault.read_note(&vemry_core::NoteId::new(START_NOTE)).is_ok());
        drop(vault);
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The example is what a first launch is shown: every link in it leads somewhere,
    /// and each of the three kinds of work it holds is wired the way its views read it.
    #[test]
    fn the_example_is_whole() {
        use vemry_core::{parse_field_filter, BlockKindFilter, BlockQuery};
        let dir = std::env::temp_dir().join(format!("vemry-example-whole-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        write_to(&dir).unwrap();
        let vault = vemry_core::Vault::open(&dir).unwrap();
        let audit = vault.audit_links(None);
        assert!(audit.unresolved.is_empty(), "{:?}", audit.unresolved);
        assert!(audit.dangling_supports.is_empty(), "{:?}", audit.dangling_supports);
        assert!(audit.dangling_anchors.is_empty(), "{:?}", audit.dangling_anchors);
        let count = |q: BlockQuery| vault.index().query(&q).len();
        let of = |kind, note: &str| BlockQuery { kind: Some(kind), note: Some(note.into()), ..Default::default() };
        // study: the paper's deck; research: claims with evidence pointing at them
        assert!(count(BlockQuery { tag: Some("card".into()), ..Default::default() }) >= 3);
        assert_eq!(count(of(BlockKindFilter::Claim, "research/Is attention explanation.md")), 4);
        // product: three decisions (indexed as claims), the feedback behind two of them, one iteration's tasks
        assert_eq!(count(of(BlockKindFilter::Claim, "product/Group Quiz.md")), 3);
        assert_eq!(count(of(BlockKindFilter::Evidence, "product/feedback/Reading group 2026-09-25.md")), 3);
        let iteration = BlockQuery { kind: Some(BlockKindFilter::Task), field: vec![parse_field_filter("iteration = v0.1").unwrap()], ..Default::default() };
        assert_eq!(count(iteration), 6);
        drop(vault);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
