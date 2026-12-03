//! vemry-core — the vault engine.
//!
//! Layering contract: this crate has zero UI/AI/Tauri dependencies. It owns
//! the single source of truth (a folder of Markdown files) and the single
//! semantic layer (a block-level index). Every surface — UI views, scripts,
//! AI agent tools — consumes the same `query`/`search`/`links` APIs.

pub mod attach_migrate;
pub mod audit;
pub mod bibtex;
pub mod block;
pub mod blockid;
pub mod blocktimes;
pub mod event;
pub mod format;
pub mod history;
pub mod index;
pub mod insert;
pub mod lang;
pub mod locate;
pub mod note;
pub mod parser;
pub mod privacy;
pub mod provenance;
pub mod query;
pub mod relink;
pub mod restructure;
pub mod search;
pub mod segment;
pub mod repeat;
pub mod taskattrs;
pub mod taskedit;
pub mod types;
pub mod vault;
pub mod waiting;
pub mod watcher;
pub mod weburl;

pub use attach_migrate::{in_attachments, MigrationReport};
pub use block::{Block, BlockKind, Field, Priority, TaskState, WikiLink};
pub use blockid::{plan_block_id, BlockIdInsert, BlockIdPlan, BlockSelector, PlanTarget};
pub use event::VaultEvent;
pub use format::{format_fragment, format_markdown, FormatOptions};
pub use history::{Snapshot, Writer};
pub use index::{BlockIndex, FieldStat, GraphData, GraphEdge, GraphNode, NoteField, NoteSummary, ResolvedLink};
pub use note::{Frontmatter, Note, NoteId, VemryMeta};
pub use privacy::{
    apply_redacted_edit, blank_private_blocks, has_private_blocks, private_blocks_preserved, private_spans,
    redact_private_blocks, PrivacyScope, Redacted,
};
pub use provenance::{
    added_blocks, stamps_of, BlockProvenance, BlockStamp, Hunk, InsertOrigin, Origin, ProvenanceEntry,
    ProvenanceLedger, Replacement, RevertPlan,
};
pub use relink::{Relink, Relinked};
pub use restructure::{block_diff, BlockDiff, OutlineSection};
pub use query::{
    parse_field_filter, BlockHit, BlockKindFilter, BlockQuery, FieldFilter, FieldFilterError, FieldOp, NoteHit,
    NoteQuery,
};
pub use parser::{set_frontmatter_disabled, set_frontmatter_key, FrontmatterValue};
pub use search::{InMemorySearch, SearchHit, SearchProvider};
pub use segment::{segment_markdown, segment_pages, SegKind, Segment, Segmented};
pub use types::{
    list_block_types, parse_block_type, type_skeleton, BlockType, FieldSpec, BOOK_TYPE_TEMPLATE,
    TYPES_SUBDIR,
};
pub use waiting::{Waiting, INBOX_NOTE};
pub use weburl::normalize_url;
pub use vault::{is_meta_id, sanitize_filename, BacklinkEntry, InsertLanded, RefHit, RefResolution, RefTarget, Vault};

#[derive(thiserror::Error, Debug)]
pub enum VemryError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("note not found: {0}")]
    NoteNotFound(String),
    #[error("{reason}: {path}")]
    InvalidPath { reason: PathReject, path: String },
    #[error("yaml error: {0}")]
    Yaml(#[from] serde_yaml::Error),
    #[error("watch error: {0}")]
    Watch(String),
    #[error("no block {local_id}")]
    BlockNotFound { local_id: String },
    #[error("block {local_id} changed since it was read")]
    BlockChanged { local_id: String },
    #[error("a code block, table or rule cannot carry a block id")]
    BlockNotIdable,
}

/// Why a path was rejected. Typed rather than pre-formatted so the glue layer
/// can render it in the user's language — core carries no copy and knows no
/// language. `Display` is the English fallback, which is also what the script
/// API (a developer-facing surface) shows verbatim.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PathReject {
    NotFound,
    NotAFile,
    NotADirectory,
    TooLarge,
    NotUtf8,
    Exists,
    AttachmentIsMd,
    MdNeedsNoteApi,
    MetaNotANote,
    IsTheVaultItself,
    FolderIntoItself,
    ReservedName,
    Escapes,
    Symlink,
    Empty,
}

impl PathReject {
    /// Catalog key (`locales/*.json`) for the localized wording.
    pub fn key(self) -> &'static str {
        match self {
            PathReject::NotFound => "err.notFound",
            PathReject::NotAFile => "err.notAFile",
            PathReject::NotADirectory => "err.notADirectory",
            PathReject::TooLarge => "err.tooLarge",
            PathReject::NotUtf8 => "err.notUtf8",
            PathReject::Exists => "err.exists",
            PathReject::AttachmentIsMd => "err.attachmentIsMd",
            PathReject::MdNeedsNoteApi => "err.mdNeedsNoteApi",
            PathReject::MetaNotANote => "err.metaNotANote",
            PathReject::IsTheVaultItself => "err.isTheVaultItself",
            PathReject::FolderIntoItself => "err.folderIntoItself",
            PathReject::ReservedName => "err.reservedName",
            PathReject::Escapes => "err.escapes",
            PathReject::Symlink => "err.symlink",
            PathReject::Empty => "err.empty",
        }
    }
}

impl std::fmt::Display for PathReject {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            PathReject::NotFound => "does not exist",
            PathReject::NotAFile => "not a file",
            PathReject::NotADirectory => "not a directory",
            PathReject::TooLarge => "file too large",
            PathReject::NotUtf8 => "not UTF-8 text",
            PathReject::Exists => "already exists",
            PathReject::AttachmentIsMd => "an attachment cannot be .md",
            PathReject::MdNeedsNoteApi => ".md must be written through the note API",
            PathReject::MetaNotANote => "a file under .vemry/ is configuration, not a note",
            PathReject::IsTheVaultItself => "cannot import the vault itself",
            PathReject::FolderIntoItself => "cannot copy a folder into itself",
            PathReject::ReservedName => "the name uses characters or a reserved word Windows forbids",
            PathReject::Escapes => "path escapes the vault",
            PathReject::Symlink => "path goes through a symbolic link, which the vault does not follow",
            PathReject::Empty => "empty",
        })
    }
}

/// Shorthand for the common `Err(InvalidPath { .. })`.
pub fn reject(reason: PathReject, path: impl Into<String>) -> VemryError {
    VemryError::InvalidPath { reason, path: path.into() }
}

pub type Result<T> = std::result::Result<T, VemryError>;
