//! What is waiting, kept in step with the vault while no window is asking: once a
//! minute the due cards are counted (`Vault::waiting`, three numbers read off the
//! index), the tray menu follows the count, and — when the reader has asked for it —
//! one notification a day says that cards are due.
//!
//! **The reminder** (`review_reminder`, Settings › General, off by default) is for the
//! app left running behind its tray icon: spaced repetition works only if the card
//! is seen on the day it falls due, and a hidden window has no badge to show. It
//! fires at most once per calendar day, after nine in the morning, and only while the
//! main window is not the one in front — a reader already looking at the app has the
//! badge on the Review icon and needs no second telling. The day of the last
//! reminder is kept in `reminder.json` beside the settings, so a restart does not
//! repeat it. The notification is the system's own, made on this computer: nothing
//! about it leaves the machine, and it is no network exit.

use std::sync::Mutex;
use std::time::Duration;

use chrono::{Local, NaiveDate, Timelike};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::{lock, AppState};

const STATE_FILE: &str = "reminder.json";
/// The first hour of the day a reminder may be shown in.
const FROM_HOUR: u32 = 9;
const TICK: Duration = Duration::from_secs(60);

#[derive(Default)]
pub struct ReminderState {
    /// The count the tray menu was last built for; None before the first tick.
    cards_due: Mutex<Option<usize>>,
}

/// The cards due as of the last tick (0 before the first one, or with no vault open).
pub fn cards_due(app: &AppHandle) -> usize {
    lock(&app.state::<AppState>().reminder.cards_due).unwrap_or(0)
}

#[derive(Default, Serialize, Deserialize)]
struct Stored {
    /// The local day a reminder was last shown on (`YYYY-MM-DD`).
    #[serde(default)]
    reminded_on: String,
}

/// One loop for the life of the app: a first count once the startup rush has passed,
/// then one a minute.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        loop {
            tick(&app);
            tokio::time::sleep(TICK).await;
        }
    });
}

/// Count, bring the tray menu in line, and remind if it is time to.
pub fn tick(app: &AppHandle) {
    let now = Local::now();
    let today = now.date_naive();
    let state = app.state::<AppState>();
    let due = lock(&state.vault).as_ref().map(|v| v.waiting(today).cards_due).unwrap_or(0);
    let changed = lock(&state.reminder.cards_due).replace(due) != Some(due);
    if changed {
        crate::tray::refresh(app);
    }
    if !crate::settings::load(app).review_reminder {
        return;
    }
    let in_front = crate::browser::window::main_window(app).is_some_and(|w| w.is_focused().unwrap_or(false));
    let stored: Stored = crate::config_store::read(app, STATE_FILE);
    if !should_remind(due, now.hour(), today, &stored.reminded_on, in_front) {
        return;
    }
    let lang = crate::i18n::current();
    let shown = app.notification().builder().title("vemry").body(crate::i18n::tn(lang, "todayView.cards", due)).show();
    if let Err(e) = &shown {
        eprintln!("review reminder: {e}");
    }
    // The day is recorded whether or not the system showed it: a refusal (notifications
    // switched off for the app) is tried again tomorrow, not every minute of today
    let _ = crate::config_store::save(app, STATE_FILE, &Stored { reminded_on: today.format("%Y-%m-%d").to_string() });
}

/// Whether this minute is the one to remind in: cards are due, the morning has come,
/// today has not had its reminder, and the reader is not already looking at the app.
fn should_remind(cards_due: usize, hour: u32, today: NaiveDate, reminded_on: &str, in_front: bool) -> bool {
    cards_due > 0 && hour >= FROM_HOUR && !in_front && reminded_on != today.format("%Y-%m-%d").to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reminder_is_shown_once_a_day_in_the_background_after_nine() {
        let day = NaiveDate::from_ymd_opt(2026, 9, 30).unwrap();
        assert!(should_remind(3, 9, day, "", false));
        assert!(should_remind(3, 21, day, "2026-09-29", false));
        // nothing due, too early, already said today, or the app is what the reader is looking at
        assert!(!should_remind(0, 12, day, "", false));
        assert!(!should_remind(3, 8, day, "", false));
        assert!(!should_remind(3, 12, day, "2026-09-30", false));
        assert!(!should_remind(3, 12, day, "", true));
    }
}
