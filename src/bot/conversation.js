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
 */
import { CHIPS, COPY } from './copy.js';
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

/**
 * @param {Object} options
 * @param {import('./protocol.js').Deps['tracking']} options.tracking
 * @param {import('./protocol.js').Deps['now']} [options.now]
 * @param {import('./protocol.js').Deps['newClaimId']} [options.newClaimId]
 */
export function createConversation({ tracking, now = () => new Date(), newClaimId = defaultClaimId }) {
  const deps = { tracking, now, newClaimId };
  const session = createSession();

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

  function handleStrike(messages) {
    session.strikes += 1;
    if (session.strikes >= MAX_STRIKES) {
      return transition(
        go(StateId.HANDOFF, {
          messages: [text(COPY.escalating)],
          patch: { handoffReason: COPY.reasons.repeatedErrors },
        }),
      );
    }
    const reply = messages.length > 0 ? messages : [text(COPY.fallback(session.strikes))];
    if (session.strikes === MAX_STRIKES - 1) reply.push(text(COPY.offerAgent));
    return turn(reply);
  }

  function resolve(result) {
    switch (result.kind) {
      case 'go':
        return transition(result);
      case 'stay':
        return turn(result.messages);
      case 'retry':
        return handleStrike(result.messages);
    }
  }

  /** Intents that work in every state. Returns a result, or null if none applies. */
  function matchGlobalIntent(input) {
    if (is(input, Intent.RESTART)) {
      return go(StateId.WELCOME, { messages: [text(COPY.restart)], patch: createSession() });
    }
    if (is(input, Intent.AGENT) && session.state !== StateId.HANDOFF) {
      return go(StateId.HANDOFF, { patch: { handoffReason: COPY.reasons.requested } });
    }
    if (is(input, Intent.HELP)) return stay([text(COPY.help)]);
    if (is(input, Intent.FRUSTRATED)) {
      session.frustrated = true;
      return stay([text(COPY.empathy)]);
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
      return transition(go(StateId.WELCOME, { patch: createSession() }));
    },

    /** @returns {Promise<import('./protocol.js').Turn>} */
    async send(rawInput) {
      const input = rawInput.trim();
      const rejection = rejectionFor(input);
      if (rejection) return turn([text(rejection)]);

      const result =
        matchGlobalIntent(input) ?? (await STATES[session.state].onInput(input, session, deps)) ?? retry([]);
      return resolve(result);
    },
  };
}
