/**
 * Persists bot events so the analyst view can read what the chat widget wrote.
 * The storage is injected (anything with getItem/setItem/removeItem, e.g.
 * window.localStorage) so tests need no browser, and a real deployment could
 * swap in an API client without touching the engine.
 */

const DEFAULT_KEY = 'egain-bot-events';
const DEFAULT_MAX_EVENTS = 2000;

export class EventStore {
  #storage;
  #key;
  #maxEvents;

  /**
   * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} storage
   * @param {{ key?: string, maxEvents?: number }} [options]
   */
  constructor(storage, { key = DEFAULT_KEY, maxEvents = DEFAULT_MAX_EVENTS } = {}) {
    this.#storage = storage;
    this.#key = key;
    this.#maxEvents = maxEvents;
  }

  /** @param {import('../bot/events.js').BotEvent} event */
  append(event) {
    this.replace([...this.all(), event]);
  }

  /** Keeps only the newest events so the log can't grow without bound. */
  replace(events) {
    try {
      this.#storage.setItem(this.#key, JSON.stringify(events.slice(-this.#maxEvents)));
    } catch {
      // Storage full or unavailable (private mode): logging is best-effort.
    }
  }

  /** @returns {import('../bot/events.js').BotEvent[]} Empty if nothing is stored or the data is corrupt. */
  all() {
    try {
      const parsed = JSON.parse(this.#storage.getItem(this.#key) ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  clear() {
    this.#storage.removeItem(this.#key);
  }
}
