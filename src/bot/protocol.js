/**
 * Shared vocabulary of the conversation engine: state ids, message builders and
 * the three results a state handler can return.
 *
 * @typedef {{ type: 'text', text: string }} TextMessage
 * @typedef {{ type: 'shipment', shipment: import('../services/shipment.js').Shipment }} ShipmentMessage
 * @typedef {TextMessage | ShipmentMessage} BotMessage
 *
 * What the UI renders after each user action.
 * @typedef {Object} Turn
 * @property {BotMessage[]} messages
 * @property {string[]} quickReplies Suggested one-tap answers.
 * @property {string} placeholder Hint for the text input.
 *
 * @typedef {Object} Session
 * @property {keyof typeof StateId} state
 * @property {number} strikes Consecutive inputs the bot could not use.
 * @property {boolean} frustrated The customer has voiced frustration.
 * @property {import('../services/shipment.js').Shipment|null} shipment
 * @property {keyof typeof Resolution|null} resolution
 * @property {string|null} claimId
 * @property {string|null} handoffReason
 *
 * @typedef {Object} Deps
 * @property {{ lookup(trackingNumber: string): Promise<import('../services/shipment.js').Shipment|null> }} tracking
 * @property {() => Date} now
 * @property {() => string} newClaimId
 */

export const StateId = Object.freeze({
  WELCOME: 'WELCOME',
  ASK_TRACKING: 'ASK_TRACKING',
  TRANSIT_FOLLOW_UP: 'TRANSIT_FOLLOW_UP',
  ALERT_CHANNEL: 'ALERT_CHANNEL',
  DELIVERY_CHECK: 'DELIVERY_CHECK',
  SEARCH_TIPS: 'SEARCH_TIPS',
  DELAYED_OPTIONS: 'DELAYED_OPTIONS',
  CLAIM_VERIFY: 'CLAIM_VERIFY',
  CLAIM_RESOLUTION: 'CLAIM_RESOLUTION',
  CLAIM_CONFIRM: 'CLAIM_CONFIRM',
  ANYTHING_ELSE: 'ANYTHING_ELSE',
  FEEDBACK: 'FEEDBACK',
  HANDOFF: 'HANDOFF',
  ENDED: 'ENDED',
});

export const Resolution = Object.freeze({
  REPLACEMENT: 'REPLACEMENT',
  REFUND: 'REFUND',
});

/** @returns {TextMessage} */
export const text = (body) => ({ type: 'text', text: body });

/** @returns {ShipmentMessage} */
export const shipmentCard = (shipment) => ({ type: 'shipment', shipment });

/**
 * Handler results. A handler may also return null, meaning "I did not understand".
 *  - go:    move to another state (optionally saying something first and updating the session)
 *  - stay:  answer without moving or penalizing the customer
 *  - retry: the input was understood but unusable (bad format, not found); counts as a strike
 */
export const go = (next, { messages = [], patch = {} } = {}) => ({ kind: 'go', next, messages, patch });
export const stay = (messages) => ({ kind: 'stay', messages });
export const retry = (messages) => ({ kind: 'retry', messages });
