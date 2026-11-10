//! What is waiting for the reader today, as three counts read off the index: the
//! flashcards due, the tasks that are today's work or late, and the captures not yet
//! filed. The activity bar's badges, the Today view's head and the tray's reminder
//! all read these, and the tray has to count while no window is open — which is why
//! the counting lives here and not in a view.
//!
//! Each count is the rule of the view it points at, restated once: a card is due as
//! the Review view queues it (`src/lib/views/cards.ts`, `isDue`), a task is counted as
//! the Agenda places it in Overdue or Today (`src/lib/views/tasks.ts`, `placeTask`).
//! A change to either rule changes it in both places; the tests below pin the cases.

use chrono::NaiveDate;
use unicode_normalization::UnicodeNormalization;

use crate::{BlockKind, BlockKindFilter, BlockQuery, TaskState, Vault};

/// The note quick captures land in by default, and the one "File the inbox" works on.
pub const INBOX_NOTE: &str = "inbox.md";

/// The tag a flashcard's own block carries.
const CARD_TAG: &str = "card";

/// Every block of a kind: the query API's default limit is a page, and a count wants them all.
const ALL: Option<usize> = Some(usize::MAX);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct Waiting {
    /// Flashcards due on or before the day, the never-graded among them.
    pub cards_due: usize,
    /// Open tasks that are the day's work or late.
    pub tasks_due: usize,
    /// Captures sitting in the inbox note (its list items and tasks).
    pub inbox: usize,
}

impl Waiting {
    pub fn is_empty(&self) -> bool {
        self.cards_due == 0 && self.tasks_due == 0 && self.inbox == 0
    }
}

impl Vault {
    /// What is waiting on `today` (the reader's local calendar day).
    pub fn waiting(&self, today: NaiveDate) -> Waiting {
        let index = self.index();
        let day = today.format("%Y-%m-%d").to_string();
        // The tag filter also answers for a note that carries the tag anywhere, so a deck
        // note's heading and its intro come back with its cards: a card is a block that
        // carries the tag itself
        let cards_due = index
            .query(&BlockQuery { tag: Some(CARD_TAG.into()), limit: ALL, ..Default::default() })
            .iter()
            .filter(|hit| hit.block.tags.iter().any(|t| t == CARD_TAG))
            .filter(|hit| card_due(hit.block.fields.iter().find(|f| f.key.eq_ignore_ascii_case("due")).map(|f| f.value.as_str()), &day))
            .count();
        let tasks_due = index
            .query(&BlockQuery { kind: Some(BlockKindFilter::Task), limit: ALL, ..Default::default() })
            .iter()
            .filter(|hit| task_due(&hit.block.kind, today))
            .count();
        let in_inbox = |kind| index.query(&BlockQuery { kind: Some(kind), note: Some(INBOX_NOTE.into()), limit: ALL, ..Default::default() }).len();
        Waiting { cards_due, tasks_due, inbox: in_inbox(BlockKindFilter::ListItem) + in_inbox(BlockKindFilter::Task) }
    }
}

/// A card with no readable due date has never been graded and is due; one with a date
/// is due on that day and after. The date is the `YYYY-MM-DD` text of the field (an
/// IME's full-width digits folded), compared as text — exactly what the Review view does.
fn card_due(due: Option<&str>, day: &str) -> bool {
    let Some(due) = due else { return true };
    let due: String = due.trim().nfkc().collect();
    let b = due.as_bytes();
    let iso = b.len() == 10 && b.iter().enumerate().all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() });
    !iso || due.as_str() <= day
}

/// A task is counted when it is open and its day has come: not before its start day,
/// then by its due day, then by the day it was scheduled for. A task with no date is
/// nobody's today.
fn task_due(kind: &BlockKind, today: NaiveDate) -> bool {
    let BlockKind::Task { state, due, scheduled, start, .. } = kind else { return false };
    if matches!(state, TaskState::Done | TaskState::Cancelled) || start.is_some_and(|s| s > today) {
        return false;
    }
    due.is_some_and(|d| d <= today) || scheduled.is_some_and(|d| d <= today)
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

    fn day(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn cards_are_due_as_the_review_view_queues_them() {
        let (_d, v) = vault_with(&[(
            "cards.md",
            "> [!card] due today\n> a\n> [due:: 2026-09-30] #card\n\n> [!card] overdue\n> a\n> [due:: 2026-09-01] #card\n\n> [!card] later\n> a\n> [due:: 2026-10-02] #card\n\n> [!card] never graded\n> a\n> #card\n\n> [!card] a date nobody can read\n> a\n> [due:: soon] #card\n\n> [!card] not a card: no tag\n> a\n\nA deck's own intro is not a card either.\n",
        )]);
        assert_eq!(v.waiting(day("2026-09-30")).cards_due, 4);
        assert_eq!(v.waiting(day("2026-10-02")).cards_due, 5);
    }

    #[test]
    fn tasks_are_counted_as_the_agenda_places_them_in_overdue_and_today() {
        let (_d, v) = vault_with(&[(
            "Tasks.md",
            "- [ ] late 📅 2026-09-28\n- [/] due today, in progress 📅 2026-09-30\n- [ ] scheduled for today, due later ⏳ 2026-09-30 📅 2026-10-05\n- [ ] scheduled earlier, still today's work ⏳ 2026-09-20\n- [ ] due tomorrow 📅 2026-10-01\n- [ ] no date\n- [x] done, was due 📅 2026-09-28\n- [-] cancelled, was due 📅 2026-09-28\n- [ ] late, but not to be started yet ⏩ 2026-10-03 📅 2026-09-29\n",
        )]);
        assert_eq!(v.waiting(day("2026-09-30")).tasks_due, 4);
    }

    #[test]
    fn the_inbox_counts_its_captures_and_a_vault_without_one_counts_none() {
        let (_d, v) = vault_with(&[("inbox.md", "# Inbox\n\n- one *(2026-09-30 09:12)*\n- two\n- [ ] three, a task\n\nA paragraph is not a capture.\n"), ("other.md", "- not in the inbox\n")]);
        let w = v.waiting(day("2026-09-30"));
        assert_eq!(w.inbox, 3);
        assert!(!w.is_empty());
        let (_d2, empty) = vault_with(&[("note.md", "nothing waiting\n")]);
        assert!(empty.waiting(day("2026-09-30")).is_empty());
    }
}
