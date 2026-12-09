/**
 * Analytics events the conversation engine can emit. The engine only *reports* what
 * happened; storing and summarising events is the job of src/analytics/.
 *
 * Privacy: customer text is redacted here, at the source, so personal data never
 * reaches a log, whatever the log is later used for.
 *
 * @typedef {Object} SessionStartEvent
 * @property {'session_start'} type
 * @property {string} sessionId
 * @property {string} at ISO timestamp
 *
 * @typedef {Object} TurnEvent One customer message and what the bot did with it.
 * @property {'turn'} type
 * @property {string} sessionId
 * @property {string} at ISO timestamp
 * @property {string} stateBefore State the customer was in when they typed.
 * @property {string} stateAfter State the bot moved to.
 * @property {string} input Redacted customer text.
 * @property {keyof typeof Outcome} outcome
 * @property {number} strikes Consecutive misses after this turn.
 * @property {string|null} handoffReason Set when the turn ended in a handoff.
 *
 * @typedef {SessionStartEvent | TurnEvent} BotEvent
 */

/** What the engine did with one customer message. */
export const Outcome = Object.freeze({
  ADVANCED: 'ADVANCED', // understood; moved to the next state
  STAYED: 'STAYED', // answered without moving (a question, for example)
  STRIKE: 'STRIKE', // could not use the input; re-prompted
  ESCALATED_AUTO: 'ESCALATED_AUTO', // third miss: handed off automatically
  AGENT_REQUESTED: 'AGENT_REQUESTED', // customer asked for a person
  FRUSTRATED: 'FRUSTRATED', // customer voiced frustration
  HELP: 'HELP',
  RESTARTED: 'RESTARTED',
  REJECTED: 'REJECTED', // empty or too long; no penalty
});

const MAX_LOGGED_INPUT = 80;

/** Ordered: the tracking-number rule must run before the generic digit rules. */
const REDACTIONS = [
  [/EG[\s-]?\d{9}[\s-]?[A-Z]{2}/gi, '[tracking number]'],
  [/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]'],
  [/\d[\d\s().-]{5,}\d/g, '[number]'], // phone numbers and other long digit runs
  [/\b\d{5}\b/g, '[zip]'],
];

/** Removes tracking numbers, emails, phone numbers and ZIP codes, and caps the length. */
export function redact(input) {
  const cleaned = REDACTIONS.reduce((text, [pattern, label]) => text.replace(pattern, label), input);
  return cleaned.length > MAX_LOGGED_INPUT ? `${cleaned.slice(0, MAX_LOGGED_INPUT)}…` : cleaned;
}
