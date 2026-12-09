/**
 * Turns the raw event log into what a support analyst needs:
 *  - how many chats the bot resolved on its own (containment)
 *  - why chats reached a person
 *  - where customers get stuck, by step
 *  - a ranked "tuning backlog" of messages the bot could not use, each with a cause
 *
 * Pure functions of the events: no storage, no DOM.
 */
import { Outcome } from '../bot/events.js';
import { StateId } from '../bot/protocol.js';

/** Reaching either state means the customer finished the conversation themselves. */
const RESOLVED_STATES = new Set([StateId.FEEDBACK, StateId.ENDED]);

export const SessionStatus = Object.freeze({
  RESOLVED: 'RESOLVED',
  HANDED_OFF: 'HANDED_OFF',
  OPEN: 'OPEN', // left mid-conversation, or still going
});

/** Why a message was a miss. Each cause points to a different owner and a different fix. */
export const MissCause = Object.freeze({
  PHRASING: 'PHRASING', // wording the bot doesn't recognise → conversation design
  FORMAT: 'FORMAT', // an ID typed in the wrong shape → parser or format hint
  DATA: 'DATA', // looked valid but matched no record → carrier feed or customer error
});

export const STATE_LABELS = Object.freeze({
  [StateId.WELCOME]: 'Welcome',
  [StateId.ASK_TRACKING]: 'Asking for tracking number',
  [StateId.TRANSIT_FOLLOW_UP]: 'In-transit follow-up',
  [StateId.ALERT_CHANNEL]: 'Choosing alert channel',
  [StateId.DELIVERY_CHECK]: 'Checking delivery',
  [StateId.SEARCH_TIPS]: 'Search tips',
  [StateId.DELAYED_OPTIONS]: 'Delayed-package options',
  [StateId.CLAIM_VERIFY]: 'Verifying ZIP',
  [StateId.CLAIM_RESOLUTION]: 'Choosing replacement or refund',
  [StateId.CLAIM_CONFIRM]: 'Confirming claim',
  [StateId.ANYTHING_ELSE]: 'Anything else?',
  [StateId.FEEDBACK]: 'Feedback',
  [StateId.HANDOFF]: 'Handoff to a person',
  [StateId.ENDED]: 'Ended',
});

export const stateLabel = (state) => STATE_LABELS[state] ?? state;

/**
 * @param {string} stateBefore
 * @param {string} input Redacted customer text (numbers already replaced by placeholders).
 */
export function classifyMiss(stateBefore, input) {
  const looksValid =
    (stateBefore === StateId.ASK_TRACKING && input.includes('[tracking number]')) ||
    (stateBefore === StateId.CLAIM_VERIFY && input.includes('[zip]'));
  if (looksValid) return MissCause.DATA;
  if (stateBefore === StateId.ASK_TRACKING && /^eg|\d/i.test(input)) return MissCause.FORMAT;
  return MissCause.PHRASING;
}

/** Groups events by session and works out how each one ended. */
function toSessions(events) {
  const byId = new Map();
  for (const event of events) {
    if (!byId.has(event.sessionId)) {
      byId.set(event.sessionId, { id: event.sessionId, turns: [], status: SessionStatus.OPEN, handoffOutcome: null });
    }
    const session = byId.get(event.sessionId);
    if (event.type !== 'turn') continue;
    session.turns.push(event);
    if (event.stateAfter === StateId.HANDOFF) {
      session.status = SessionStatus.HANDED_OFF;
      session.handoffOutcome ??= event.outcome;
    } else if (RESOLVED_STATES.has(event.stateAfter) && session.status === SessionStatus.OPEN) {
      session.status = SessionStatus.RESOLVED;
    }
  }
  // Opening the page starts a session; only chats where the customer typed something count.
  return [...byId.values()].filter((session) => session.turns.length > 0);
}

const HANDOFF_REASONS = Object.freeze({
  [Outcome.ESCALATED_AUTO]: 'Bot could not understand (3 misses)',
  [Outcome.AGENT_REQUESTED]: 'Customer asked for a person',
});

const countBy = (items, keyOf) => {
  const counts = new Map();
  for (const item of items) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  return counts;
};

const isMiss = (turn) => turn.outcome === Outcome.STRIKE || turn.outcome === Outcome.ESCALATED_AUTO;

function rankMisses(sessions) {
  const groups = new Map();
  for (const session of sessions) {
    session.turns.forEach((turn, index) => {
      if (!isMiss(turn)) return;
      const key = `${turn.stateBefore}|${turn.input.toLowerCase()}`;
      const group = groups.get(key) ?? {
        state: turn.stateBefore,
        input: turn.input,
        cause: classifyMiss(turn.stateBefore, turn.input),
        count: 0,
        escalations: 0,
        // How to get there again: what the customer typed earlier in the first chat that hit it.
        example: { sessionId: session.id, trail: session.turns.slice(0, index).map((t) => t.input) },
      };
      group.count += 1;
      if (turn.outcome === Outcome.ESCALATED_AUTO) group.escalations += 1;
      groups.set(key, group);
    });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.escalations - a.escalations);
}

function stateFriction(sessions) {
  const turns = sessions.flatMap((session) => session.turns);
  const totals = countBy(turns, (turn) => turn.stateBefore);
  const misses = countBy(turns.filter(isMiss), (turn) => turn.stateBefore);
  return [...totals]
    .map(([state, total]) => ({ state, turns: total, misses: misses.get(state) ?? 0 }))
    .map((row) => ({ ...row, missRate: row.misses / row.turns }))
    .filter((row) => row.misses > 0)
    .sort((a, b) => b.misses - a.misses || b.missRate - a.missRate);
}

/**
 * @param {import('../bot/events.js').BotEvent[]} events
 */
export function summarize(events) {
  const sessions = toSessions(events);
  const withStatus = (status) => sessions.filter((session) => session.status === status);
  const resolved = withStatus(SessionStatus.RESOLVED).length;
  const handedOff = withStatus(SessionStatus.HANDED_OFF);
  const finished = resolved + handedOff.length;

  return {
    sessions: sessions.length,
    customerMessages: sessions.reduce((sum, session) => sum + session.turns.length, 0),
    resolved,
    handedOff: handedOff.length,
    open: withStatus(SessionStatus.OPEN).length,
    /** Of the chats that finished, the share the bot resolved without a person. Null until one finishes. */
    containmentRate: finished === 0 ? null : resolved / finished,
    handoffReasons: [...countBy(handedOff, (session) => HANDOFF_REASONS[session.handoffOutcome] ?? 'Other')]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    friction: stateFriction(sessions),
    misses: rankMisses(sessions),
  };
}
