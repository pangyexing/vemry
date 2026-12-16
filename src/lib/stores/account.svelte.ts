// The in-process mirror of the hosted account (Rust's account.rs is the single source
// of truth; account.json on disk is its file). Every surface that shows the account —
// the settings page's account tab, the provider toggle's model list, the status bar's
// quota chip — reads this one object, and it is kept in step by the account event
// Rust emits on every change (a sign-in, a refresh after a hosted turn, a token
// revoked and noticed by any request). App loads it once at startup.
import { api, onAccountChanged, type AccountStatus } from "$lib/api";

/** What the hosted service gives a new account on its first sign-in from the desktop
 *  app (README, "Get started"). The one place the app states it: before sign-in there is
 *  no entitlement snapshot to read it from, and the copy that mentions it takes the
 *  numbers from here. */
export const HOSTED_TRIAL = { credits: 600, days: 14 } as const;

const GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether a server date (`YYYY-MM-DD` or RFC 3339) has passed at `nowMs`.
 *  Mirrors account.rs::date_passed: a date-only string holds through that UTC calendar day. */
export function datePassed(s: string | null | undefined, nowMs = Date.now()): boolean {
  if (!s) return false;
  if (s.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
    return s < todayUtc;
  }
  const ms = Date.parse(s);
  return !Number.isNaN(ms) && ms <= nowMs;
}

class AccountStore {
  status = $state<AccountStatus | null>(null);
  /** True while a `/v1/me` refresh is in flight (startup, panel open, or manual click). */
  refreshing = $state(false);
  /** In-flight refresh promise so concurrent callers share one request. */
  private inflight: Promise<void> | null = null;
  /** The `fetched_at` of the last snapshot that triggered a deadline-crossing background
   *  refresh in `tick()`, so an offline machine tries once rather than every minute. */
  private tickRefreshedAt: string | null = null;

  get loggedIn(): boolean {
    return this.status?.logged_in ?? false;
  }
  get me() {
    return this.status?.me ?? null;
  }
  /** Hosted requests may go out right now (signed in, hosted access, within grace, plan active or pack remaining). */
  get hostedOk(): boolean {
    return this.status?.hosted_ok ?? false;
  }
  /** The paid or trial plan in `me` has ended (past its end date, or hosted access is off on that plan). */
  get planExpired(): boolean {
    return this.status?.plan_expired ?? false;
  }
  /** `me.quota` still applies right now (not expired, not past reset/end, hosted on). */
  get quotaActive(): boolean {
    return this.status?.quota_active ?? false;
  }
  /** The cached snapshot is older than ten minutes or crossed a plan/quota deadline since it was fetched. */
  get needsRefresh(): boolean {
    return this.status?.needs_refresh ?? false;
  }
  /** The hosted model catalog (empty while signed out). */
  get models() {
    return this.status?.me?.models ?? [];
  }

  /** Read the status once (startup) and follow every change from then on. If signed in
   *  with a snapshot that is stale or past a plan/quota deadline, refresh silently in the
   *  background so the status bar and account panel do not show expired credits. */
  async init() {
    try {
      this.status = await api.accountStatus();
    } catch {
      // No IPC yet (or an old backend): stays signed out until an event arrives
    }
    void onAccountChanged((s) => (this.status = s));
    if (this.status?.logged_in && this.status.needs_refresh) {
      void this.refreshSilent();
    }
  }

  /** Re-evaluate the cached snapshot in Rust against the current clock (no network). */
  async sync(): Promise<void> {
    try {
      this.status = await api.accountStatus();
    } catch {
      // No IPC yet
    }
  }

  /** The snapshot fetched again; concurrent callers coalesce onto one request, and a
   *  failure keeps the current snapshot (Rust reports it and clears on 401). */
  refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.refreshing = true;
    const p = api
      .accountRefresh()
      .then((s) => {
        this.status = s;
      })
      .finally(() => {
        this.inflight = null;
        this.refreshing = false;
      });
    this.inflight = p;
    return p;
  }

  /** Refresh without surfacing a network error (returns false when it failed while still signed in). */
  async refreshSilent(): Promise<boolean> {
    try {
      await this.refresh();
      return true;
    } catch {
      return false;
    }
  }

  /** Periodic check for an app left open overnight: if a plan/quota deadline or the 7-day
   *  grace boundary crossed since the last read, recompute local state immediately (no
   *  network) and refresh once when a plan or quota deadline just passed. */
  tick(): void {
    const st = this.status;
    if (!st?.logged_in) return;
    const now = Date.now();
    const me = st.me;
    const fetchedMs = st.fetched_at ? Date.parse(st.fetched_at) : NaN;
    const graceJustExpired = st.freshness !== "expired" && (Number.isNaN(fetchedMs) || now - fetchedMs > GRACE_MS);
    const proCrossed = !!me?.pro_until && datePassed(me.pro_until, now) && (Number.isNaN(fetchedMs) || !datePassed(me.pro_until, fetchedMs));
    const quotaCrossed = !!me?.quota?.resets_at && datePassed(me.quota.resets_at, now) && (Number.isNaN(fetchedMs) || !datePassed(me.quota.resets_at, fetchedMs));
    const deadlineUncaught = (proCrossed && !st.plan_expired) || (quotaCrossed && st.quota_active);
    if (graceJustExpired || deadlineUncaught) {
      void this.sync();
    }
    const key = st.fetched_at ?? "";
    if ((proCrossed || quotaCrossed) && this.tickRefreshedAt !== key) {
      this.tickRefreshedAt = key;
      void this.refreshSilent();
    }
  }
}

export const account = new AccountStore();
