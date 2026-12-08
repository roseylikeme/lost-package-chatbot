/**
 * The conversation flow, declared as a table of states.
 *
 * Each state defines:
 *  - enter(session, deps): what the bot says on arrival
 *  - quickReplies(session): suggested one-tap answers
 *  - placeholder: hint for the text input
 *  - onInput(input, session, deps): a handler result (see protocol.js) or null if not understood
 *  - offersAgent: set to false where a "Talk to a person" shortcut makes no sense
 *
 * See docs/flowchart.md for the same flow as a diagram.
 */
import { CHIPS, COPY } from './copy.js';
import { Intent, is } from './intents.js';
import { extractTrackingNumber, extractZip, looksLikeTrackingAttempt } from './parsers.js';
import { Resolution, StateId, go, retry, shipmentCard, stay, text } from './protocol.js';
import { ShipmentStatus } from '../services/shipment.js';

const STATE_FOR_STATUS = Object.freeze({
  [ShipmentStatus.LABEL_CREATED]: StateId.TRANSIT_FOLLOW_UP,
  [ShipmentStatus.IN_TRANSIT]: StateId.TRANSIT_FOLLOW_UP,
  [ShipmentStatus.OUT_FOR_DELIVERY]: StateId.TRANSIT_FOLLOW_UP,
  [ShipmentStatus.DELIVERED]: StateId.DELIVERY_CHECK,
  [ShipmentStatus.DELAYED]: StateId.DELAYED_OPTIONS,
});

/** Looks the package up and routes the conversation by its status. */
async function lookUpShipment(trackingNumber, deps) {
  const shipment = await deps.tracking.lookup(trackingNumber);
  if (!shipment) return retry([text(COPY.notFound(trackingNumber))]);

  return go(STATE_FOR_STATUS[shipment.status], {
    patch: { shipment },
    messages: [text(COPY.shipmentFound(trackingNumber)), shipmentCard(shipment)],
  });
}

const startClaim = () => go(StateId.CLAIM_VERIFY, { messages: [text(COPY.claimIntro)] });

/** @type {Record<keyof typeof StateId, any>} */
export const STATES = {
  [StateId.WELCOME]: {
    placeholder: 'Ask about your package…',
    quickReplies: () => [CHIPS.TRACK, CHIPS.LOST, CHIPS.AGENT],
    enter: () => [text(COPY.greeting)],
    onInput(input, _session, deps) {
      const trackingNumber = extractTrackingNumber(input);
      if (trackingNumber) return lookUpShipment(trackingNumber, deps);
      if (is(input, Intent.GREETING)) return stay([text(COPY.greetingAgain)]);
      if (is(input, Intent.LOST)) return go(StateId.ASK_TRACKING, { messages: [text(COPY.lostSympathy)] });
      if (is(input, Intent.TRACK)) return go(StateId.ASK_TRACKING);
      return null;
    },
  },

  [StateId.ASK_TRACKING]: {
    placeholder: 'e.g. EG100000001US',
    quickReplies: () => [],
    enter: () => [text(COPY.askTrackingNumber)],
    onInput(input, _session, deps) {
      const trackingNumber = extractTrackingNumber(input);
      if (trackingNumber) return lookUpShipment(trackingNumber, deps);
      const help = looksLikeTrackingAttempt(input) ? COPY.malformedTrackingNumber : COPY.needTrackingNumber;
      return retry([text(help)]);
    },
  },

  // In transit, out for delivery, or label created
  [StateId.TRANSIT_FOLLOW_UP]: {
    placeholder: 'Type a reply…',
    quickReplies: () => [CHIPS.GET_ALERTS, CHIPS.TRACK_ANOTHER, CHIPS.THATS_ALL],
    enter: (session, deps) => [text(COPY.transitSummary(session.shipment, deps.now()))],
    onInput(input) {
      if (is(input, Intent.DONE)) return go(StateId.FEEDBACK);
      if (is(input, Intent.ANOTHER)) return go(StateId.ASK_TRACKING);
      if (is(input, Intent.ALERTS)) return go(StateId.ALERT_CHANNEL);
      return null;
    },
  },

  [StateId.ALERT_CHANNEL]: {
    placeholder: 'Text or email?',
    quickReplies: () => [CHIPS.TEXT_ME, CHIPS.EMAIL_ME],
    enter: () => [text(COPY.askAlertChannel)],
    onInput(input) {
      const channel = is(input, Intent.SMS) ? 'text' : is(input, Intent.EMAIL) ? 'email' : null;
      return channel && go(StateId.ANYTHING_ELSE, { messages: [text(COPY.alertsConfirmed(channel))] });
    },
  },

  [StateId.DELIVERY_CHECK]: {
    placeholder: 'Did you receive it?',
    quickReplies: () => [CHIPS.RECEIVED, CHIPS.NOT_RECEIVED],
    enter: (session) => [text(COPY.deliveredSummary(session.shipment))],
    onInput(input) {
      if (is(input, Intent.NO)) return go(StateId.SEARCH_TIPS);
      if (is(input, Intent.YES)) return go(StateId.ANYTHING_ELSE, { messages: [text(COPY.glad)] });
      return null;
    },
  },

  [StateId.SEARCH_TIPS]: {
    placeholder: 'Did you find it?',
    quickReplies: () => [CHIPS.FOUND, CHIPS.STILL_MISSING],
    enter: () => [text(COPY.searchTips)],
    onInput(input) {
      if (is(input, Intent.NO)) return startClaim();
      if (is(input, Intent.YES)) return go(StateId.ANYTHING_ELSE, { messages: [text(COPY.glad)] });
      return null;
    },
  },

  [StateId.DELAYED_OPTIONS]: {
    placeholder: 'Choose an option…',
    quickReplies: () => [CHIPS.FILE_CLAIM, CHIPS.KEEP_WAITING, CHIPS.AGENT],
    enter: (session, deps) => [text(COPY.delayedSummary(session.shipment, deps.now()))],
    onInput(input) {
      if (is(input, Intent.CLAIM) || is(input, Intent.LOST)) return startClaim();
      if (is(input, Intent.WAIT)) return go(StateId.ALERT_CHANNEL);
      return null;
    },
  },

  [StateId.CLAIM_VERIFY]: {
    placeholder: '5-digit ZIP code',
    quickReplies: () => [],
    enter: () => [text(COPY.askZip)],
    onInput(input, session) {
      const zip = extractZip(input);
      if (!zip) return retry([text(COPY.invalidZip)]);
      if (zip !== session.shipment.destinationZip) return retry([text(COPY.zipMismatch)]);
      return go(StateId.CLAIM_RESOLUTION, { messages: [text(COPY.zipVerified)] });
    },
  },

  [StateId.CLAIM_RESOLUTION]: {
    placeholder: 'Replacement or refund?',
    quickReplies: () => [CHIPS.REPLACEMENT, CHIPS.REFUND],
    enter: () => [text(COPY.askResolution)],
    onInput(input) {
      const resolution = is(input, Intent.REPLACEMENT)
        ? Resolution.REPLACEMENT
        : is(input, Intent.REFUND)
          ? Resolution.REFUND
          : null;
      return resolution && go(StateId.CLAIM_CONFIRM, { patch: { resolution } });
    },
  },

  [StateId.CLAIM_CONFIRM]: {
    placeholder: 'Shall I submit it?',
    quickReplies: () => [CHIPS.CONFIRM, CHIPS.CHANGE],
    enter: (session) => [text(COPY.claimSummary(session.shipment, session.resolution))],
    onInput(input, session, deps) {
      if (is(input, Intent.NO)) return go(StateId.CLAIM_RESOLUTION);
      if (is(input, Intent.YES)) {
        const claimId = deps.newClaimId();
        return go(StateId.ANYTHING_ELSE, {
          patch: { claimId },
          messages: [text(COPY.claimFiled(claimId, session.resolution))],
        });
      }
      return null;
    },
  },

  [StateId.ANYTHING_ELSE]: {
    placeholder: 'Type a reply…',
    quickReplies: () => [CHIPS.TRACK_ANOTHER, CHIPS.THATS_ALL],
    enter: () => [text(COPY.anythingElse)],
    onInput(input, _session, deps) {
      const trackingNumber = extractTrackingNumber(input);
      if (trackingNumber) return lookUpShipment(trackingNumber, deps);
      if (is(input, Intent.DONE) || is(input, Intent.NO)) return go(StateId.FEEDBACK);
      if (is(input, Intent.ANOTHER) || is(input, Intent.TRACK)) return go(StateId.ASK_TRACKING);
      if (is(input, Intent.LOST)) return go(StateId.ASK_TRACKING, { messages: [text(COPY.lostSympathy)] });
      return null;
    },
  },

  [StateId.FEEDBACK]: {
    placeholder: 'Was this helpful?',
    quickReplies: () => [CHIPS.HELPFUL, CHIPS.NOT_HELPFUL],
    enter: () => [text(COPY.askFeedback)],
    onInput(input) {
      if (is(input, Intent.NO)) return go(StateId.ENDED, { messages: [text(COPY.feedbackNegative)] });
      if (is(input, Intent.YES)) return go(StateId.ENDED, { messages: [text(COPY.feedbackPositive)] });
      return null;
    },
  },

  [StateId.HANDOFF]: {
    offersAgent: false,
    placeholder: 'Waiting for a teammate…',
    quickReplies: () => [CHIPS.NEW_CHAT],
    enter: (session) => [text(COPY.handoff(session))],
    onInput: () => stay([text(COPY.waitingForAgent)]),
  },

  [StateId.ENDED]: {
    offersAgent: false,
    placeholder: 'Chat ended',
    quickReplies: () => [CHIPS.NEW_CHAT],
    enter: () => [],
    onInput: () => go(StateId.WELCOME),
  },
};
