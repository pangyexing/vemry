// What is waiting today in the open vault, as the three counts Rust keeps the rule for
// (vemry-core's waiting.rs): the cards due, the tasks that are today's work or late, the
// captures not filed. The activity bar's badges and the Today view's head read them. One
// IPC of three numbers per index change, a beat after the change (a burst of saves is one
// read), and once more when the calendar day turns: nothing has changed in the vault at
// midnight, yet tomorrow's cards are due.
import { api, type Waiting } from "$lib/api";
import { localDate } from "$lib/views/tasks";

const NONE: Waiting = { cards_due: 0, tasks_due: 0, inbox: 0 };

class WaitingStore {
  counts = $state<Waiting>(NONE);
  #timer: ReturnType<typeof setTimeout> | null = null;
  #seq = 0;
  #day = localDate();

  /** Read the counts again shortly (coalescing the calls of a burst); `root` null clears them. */
  schedule(root: string | null) {
    if (this.#timer) clearTimeout(this.#timer);
    if (!root) {
      this.#seq++;
      this.counts = NONE;
      return;
    }
    this.#timer = setTimeout(() => void this.#read(), 400);
  }

  /** Called on a slow tick: a new day reads again, anything else is nothing. */
  dayTick(root: string | null) {
    const day = localDate();
    if (day === this.#day) return;
    this.#day = day;
    this.schedule(root);
  }

  async #read() {
    const seq = ++this.#seq;
    try {
      const counts = await api.waitingCounts(localDate());
      if (seq === this.#seq) this.counts = counts;
    } catch {
      // No vault under the call (it closed meanwhile): the next schedule clears or reads
    }
  }
}

export const waiting = new WaitingStore();
