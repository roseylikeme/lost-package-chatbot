/**
 * Conversation engine: a small state machine with the safety nets every state shares.
 *
 *   send(input) ─► validate ─► global intents ─► current state's handler ─► Turn
 *
 * Safety nets (the "unexpected input" handling):
 *  - empty or over-long input is rejected without penalty
 *  - "start over", "agent", "help" and frustration work from any state
 *  - input a state cannot use is a "strike": re-prompt with options, offer a human
 *    on the second strike, and hand off automatically on the third
 *
 * Observability: an optional `onEvent` callback receives one redacted event per
 * customer message (see events.js). It can never break the chat.
 */
import { CHIPS, COPY } from './copy.js';
import { Outcome, redact } from './events.js';
import { Intent, is } from './intents.js';
import { StateId, go, retry, stay, text } from './protocol.js';
import { STATES } from './states.js';

export const MAX_STRIKES = 3;
export const MAX_INPUT_LENGTH = 300;

/** @returns {import('./protocol.js').Session} */
const createSession = () => ({
  state: StateId.WELCOME,
  strikes: 0,
  frustrated: false,
  shipment: null,
  resolution: null,
  claimId: null,
  handoffReason: null,
});

const defaultClaimId = () => `CLM-${Math.floor(100000 + Math.random() * 900000)}`;
const defaultSessionId = () => `S-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

/**
 * @param {Object} options
 * @param {import('./protocol.js').Deps['tracking']} options.tracking
 * @param {import('./protocol.js').Deps['now']} [options.now]
 * @param {import('./protocol.js').Deps['newClaimId']} [options.newClaimId]
 * @param {(event: import('./events.js').BotEvent) => void} [options.onEvent] Analytics hook.
 * @param {() => string} [options.newSessionId]
 */
export function createConversation({
  tracking,
  now = () => new Date(),
  newClaimId = defaultClaimId,
  onEvent = () => {},
  newSessionId = defaultSessionId,
}) {
  const deps = { tracking, now, newClaimId };
  const session = createSession();
  let sessionId = newSessionId();

  /** Reports an event. Analytics problems are swallowed so they never reach the customer. */
  function emit(event) {
    try {
      onEvent({ ...event, sessionId, at: now().toISOString() });
    } catch {
      // Intentionally ignored: logging is best-effort.
    }
  }

  function quickReplies() {
    const state = STATES[session.state];
    const chips = state.quickReplies(session);
    const wantsAgent = session.strikes > 0 || session.frustrated;
    return wantsAgent && state.offersAgent !== false && !chips.includes(CHIPS.AGENT)
      ? [...chips, CHIPS.AGENT]
      : chips;
  }

  /** @returns {import('./protocol.js').Turn} */
  function turn(messages) {
    return { messages, quickReplies: quickReplies(), placeholder: STATES[session.state].placeholder };
  }

  function transition({ next, messages, patch }) {
    Object.assign(session, patch, { state: next, strikes: 0 });
    return turn([...messages, ...STATES[next].enter(session, deps)]);
  }

  /** @returns {{ turn: import('./protocol.js').Turn, outcome: keyof typeof Outcome }} */
  function handleStrike(messages) {
    session.strikes += 1;
    if (session.strikes >= MAX_STRIKES) {
      const escalation = go(StateId.HANDOFF, {
        messages: [text(COPY.escalating)],
        patch: { handoffReason: COPY.reasons.repeatedErrors },
      });
      return { turn: transition(escalation), outcome: Outcome.ESCALATED_AUTO };
    }
    const reply = messages.length > 0 ? messages : [text(COPY.fallback(session.strikes))];
    if (session.strikes === MAX_STRIKES - 1) reply.push(text(COPY.offerAgent));
    return { turn: turn(reply), outcome: Outcome.STRIKE };
  }

  /** @returns {{ turn: import('./protocol.js').Turn, outcome: keyof typeof Outcome }} */
  function resolve(result) {
    switch (result.kind) {
      case 'go':
        return { turn: transition(result), outcome: Outcome.ADVANCED };
      case 'stay':
        return { turn: turn(result.messages), outcome: Outcome.STAYED };
      case 'retry':
        return handleStrike(result.messages);
    }
  }

  /** Intents that work in every state. Returns `{ result, outcome }`, or null if none applies. */
  function matchGlobalIntent(input) {
    if (is(input, Intent.RESTART)) {
      const result = go(StateId.WELCOME, { messages: [text(COPY.restart)], patch: createSession() });
      return { result, outcome: Outcome.RESTARTED };
    }
    if (is(input, Intent.AGENT) && session.state !== StateId.HANDOFF) {
      const result = go(StateId.HANDOFF, { patch: { handoffReason: COPY.reasons.requested } });
      return { result, outcome: Outcome.AGENT_REQUESTED };
    }
    if (is(input, Intent.HELP)) return { result: stay([text(COPY.help)]), outcome: Outcome.HELP };
    if (is(input, Intent.FRUSTRATED)) {
      session.frustrated = true;
      return { result: stay([text(COPY.empathy)]), outcome: Outcome.FRUSTRATED };
    }
    return null;
  }

  /** @returns {string|null} A message explaining why the input was rejected. */
  function rejectionFor(input) {
    if (input === '') return COPY.emptyInput;
    if (input.length > MAX_INPUT_LENGTH) return COPY.tooLong;
    return null;
  }

  return {
    /** Begins (or restarts) the conversation. @returns {import('./protocol.js').Turn} */
    start() {
      sessionId = newSessionId();
      emit({ type: 'session_start' });
      return transition(go(StateId.WELCOME, { patch: createSession() }));
    },

    /** @returns {Promise<import('./protocol.js').Turn>} */
    async send(rawInput) {
      const input = rawInput.trim();
      const stateBefore = session.state;
      const rejection = rejectionFor(input);

      let reply;
      let outcome;
      if (rejection) {
        reply = turn([text(rejection)]);
        outcome = Outcome.REJECTED;
      } else {
        const global = matchGlobalIntent(input);
        const result = global?.result ?? (await STATES[stateBefore].onInput(input, session, deps)) ?? retry([]);
        ({ turn: reply, outcome } = resolve(result));
        if (global) outcome = global.outcome;
      }

      emit({
        type: 'turn',
        stateBefore,
        stateAfter: session.state,
        input: redact(input),
        outcome,
        strikes: session.strikes,
        handoffReason: session.state === StateId.HANDOFF ? session.handoffReason : null,
      });
      // A restart begins a new session, so later events are not attributed to the old one.
      if (outcome === Outcome.RESTARTED) {
        sessionId = newSessionId();
        emit({ type: 'session_start' });
      }
      return reply;
    },
  };
}
