use std::fmt::Write as _;
use std::path::{Path, PathBuf};

fn main() {
    embed_example_vault();
    tauri_build::build()
}

/// The example vault's files, compiled into the app so "Open the example vault" needs
/// no clone and no network: `$OUT_DIR/example_vault.rs` holds one `(path, bytes)` row
/// per file of `examples/demo-vault`. Left out is the state the app writes into that
/// folder once someone opens it from a clone — the same list .gitignore keeps out of
/// the repository — so a build from a working copy ships what a build from a fresh
/// checkout ships.
fn embed_example_vault() {
    let root = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap()).join("../examples/demo-vault");
    let root = root.canonicalize().expect("examples/demo-vault is part of the source tree");
    let mut files = Vec::new();
    collect(&root, &root, &mut files);
    files.sort();
    let mut out = String::from("pub const FILES: &[(&str, &[u8])] = &[\n");
    for rel in &files {
        let abs = root.join(rel);
        writeln!(out, "    ({rel:?}, include_bytes!({:?})),", abs.to_string_lossy()).unwrap();
        println!("cargo:rerun-if-changed={}", abs.display());
    }
    out.push_str("];\n");
    let dest = PathBuf::from(std::env::var("OUT_DIR").unwrap()).join("example_vault.rs");
    std::fs::write(dest, out).unwrap();
}

/// App state under `.vemry/`, by path relative to the vault (see .gitignore).
fn is_app_state(rel: &str) -> bool {
    matches!(
        rel,
        ".vemry/config.json" | ".vemry/script-log.jsonl" | ".vemry/scripts.json" | ".vemry/block-times.json" | ".vemry/inbox-seen.json" | ".vemry/provenance.jsonl"
    ) || rel.starts_with(".vemry/history/")
        || rel.starts_with(".vemry/cache/")
        || (rel.starts_with(".vemry/sessions/") && rel.ends_with(".history.json"))
}

fn collect(root: &Path, dir: &Path, files: &mut Vec<String>) {
    // A file added to or removed from a folder changes the folder, not any file already listed
    println!("cargo:rerun-if-changed={}", dir.display());
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if name == ".DS_Store" || name.eq_ignore_ascii_case("thumbs.db") || name.eq_ignore_ascii_case("desktop.ini") {
            continue;
        }
        let rel = path.strip_prefix(root).unwrap().to_string_lossy().replace('\\', "/");
        if path.is_dir() {
            if !is_app_state(&format!("{rel}/")) {
                collect(root, &path, files);
            }
        } else if !is_app_state(&rel) {
            files.push(rel);
        }
    }
}
