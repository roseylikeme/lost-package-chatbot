/**
 * Everything the bot says, in one place, so tone can be reviewed and edited
 * without touching conversation logic.
 *
 * Voice: warm, plain-spoken, one idea per message, always a clear next step.
 */
import { formatDate, formatDateTime, pluralize } from './format.js';
import { Resolution } from './protocol.js';
import { STATUS_LABELS, ShipmentStatus, daysSinceLastScan, latestEvent } from '../services/shipment.js';

/** Suggested-reply labels. Each is matched by a pattern in intents.js. */
export const CHIPS = Object.freeze({
  TRACK: 'Track my package',
  LOST: 'Report a lost package',
  AGENT: 'Talk to a person',
  GET_ALERTS: 'Get delivery alerts',
  TRACK_ANOTHER: 'Track another package',
  THATS_ALL: "That's all",
  TEXT_ME: 'Text me updates',
  EMAIL_ME: 'Email me updates',
  RECEIVED: 'Yes, I got it',
  NOT_RECEIVED: "No, I haven't",
  FOUND: 'Yes, found it',
  STILL_MISSING: 'No, still missing',
  FILE_CLAIM: 'File a lost-package claim',
  KEEP_WAITING: 'Keep waiting & alert me',
  REPLACEMENT: 'Send a replacement',
  REFUND: 'Refund my payment',
  CONFIRM: 'Yes, confirm claim',
  CHANGE: 'No, change my choice',
  HELPFUL: 'Yes, that helped',
  NOT_HELPFUL: 'Not really',
  NEW_CHAT: 'Start a new chat',
});

const RESOLUTION_LABELS = Object.freeze({
  [Resolution.REPLACEMENT]: 'a replacement shipped to you',
  [Resolution.REFUND]: 'a refund to your original payment method',
});

const TRACKING_FORMAT_HELP =
  'Tracking numbers look like EG100000001US: "EG", nine digits, then two letters. You can find yours in your shipping confirmation email.';

export const COPY = Object.freeze({
  greeting:
    "Hi, I'm your virtual assistant. I can show you where your package is, or help if it's gone missing. What do you need today?",
  greetingAgain: 'Hi again! Would you like to track a package or report a lost one?',
  lostSympathy: "I'm sorry your package hasn't turned up. Let's find out what happened.",
  restart: 'No problem, starting fresh.',
  help: 'I can track a package, check on a delayed one, and help you file a claim if it is lost. Pick an option below, or type "agent" any time to reach a person.',
  empathy:
    "I'm really sorry for the frustration. I want to get this sorted for you. Keep going with me, or I can bring in a teammate right now.",

  // Input guards
  emptyInput: "I didn't catch anything there. Type a message or pick one of the options below.",
  tooLong: 'That message is a bit long for me. Could you shorten it to a sentence or two?',
  offerAgent: "I'm having trouble with this one. Would you like me to connect you with a teammate?",
  escalating: "I'm sorry, I haven't been able to get this right. Let me bring in a teammate.",
  /** The wording changes on each consecutive miss so the bot never repeats itself. */
  fallback: (strikes) =>
    strikes === 1
      ? "Sorry, I didn't quite get that. Please pick one of the options below, or tell me in a few words what you need."
      : "I'm still not sure what you mean. You could tap one of the options, or try rephrasing it for me.",

  askTrackingNumber: `Sure. What's your tracking number?\n${TRACKING_FORMAT_HELP}`,
  needTrackingNumber: `I need a tracking number to look this up.\n${TRACKING_FORMAT_HELP}`,
  malformedTrackingNumber: `Hmm, that doesn't look like one of our tracking numbers.\n${TRACKING_FORMAT_HELP}`,
  notFound: (trackingNumber) =>
    `I couldn't find ${trackingNumber}. Please double-check it against your confirmation email and try again.`,
  shipmentFound: (trackingNumber) => `Here's the latest on ${trackingNumber}:`,

  transitSummary(shipment, now) {
    switch (shipment.status) {
      case ShipmentStatus.OUT_FOR_DELIVERY:
        return 'Good news! The package should arrive today. Is there anything else I can do?';
      case ShipmentStatus.LABEL_CREATED:
        return "The carrier has a shipping label but hasn't picked the package up yet. That usually takes a day or two. I can alert you when it starts moving.";
      default: {
        const days = Math.max(0, Math.ceil((shipment.estimatedDelivery - now) / 86_400_000));
        return `Estimated arrival by ${formatDate(shipment.estimatedDelivery)} (${pluralize(days, 'day')}). Would you like to set up alerts?`;
      }
    }
  },

  askAlertChannel: "I can send you updates until it arrives, using the contact details on your order. How would you like them?",
  alertsConfirmed: (channel) => `All set. You'll get ${channel} updates whenever the status changes.`,

  deliveredSummary(shipment) {
    const { at, description } = latestEvent(shipment);
    return `Tracking says it was delivered on ${formatDateTime(at)}: "${description}". Did you receive it?`;
  },
  glad: 'Wonderful, glad it arrived!',
  searchTips:
    'Carriers sometimes scan a package as delivered a little early. Before we go further, could you check:\n• Around your door, porch, garage and back entrance\n• With neighbors, a building manager or front desk\n• Your mailbox or parcel locker\n\nDid you find it?',

  delayedSummary(shipment, now) {
    const { location } = latestEvent(shipment);
    const days = daysSinceLastScan(shipment, now);
    return `I'm sorry about this. It was due ${formatDate(shipment.estimatedDelivery)} but hasn't been scanned in ${pluralize(days, 'day')} (last seen in ${location}). That often means it's lost. How would you like to proceed?`;
  },

  claimIntro: "I'm sorry, let's get this fixed. I'll file a lost-package claim for you.",
  askZip: 'First, to verify it\'s your order: what is the ZIP code of the delivery address?',
  invalidZip: 'ZIP codes have 5 digits, like 94103. Could you try again?',
  zipMismatch: "That ZIP code doesn't match the delivery address on this order. Please try again.",
  zipVerified: 'Thanks, you are verified.',
  askResolution: 'How would you like us to make this right?',
  claimSummary: (shipment, resolution) =>
    `Here's what I'll submit:\n• Package: ${shipment.trackingNumber}\n• Issue: lost in transit\n• Resolution: ${RESOLUTION_LABELS[resolution]}\n\nShall I go ahead?`,
  claimFiled: (claimId, resolution) =>
    `Done. Your claim is filed. Reference: ${claimId}.\nYou'll get ${RESOLUTION_LABELS[resolution]} within 3 to 5 business days, and a confirmation email shortly.`,

  anythingElse: 'Is there anything else I can help with?',
  askFeedback: 'Before you go, did this chat help?',
  feedbackPositive: "Great to hear. Thanks for chatting, and enjoy your day!",
  feedbackNegative: "Sorry I couldn't do better. Your feedback helps us improve. Thanks for your patience.",

  reasons: Object.freeze({
    requested: 'You asked to speak with a person.',
    repeatedErrors: "I couldn't understand after several tries.",
  }),
  handoff(session) {
    const lines = ["I'm connecting you with a teammate. So you don't have to repeat yourself, I've shared:"];
    if (session.shipment) {
      lines.push(`• Package: ${session.shipment.trackingNumber} (${STATUS_LABELS[session.shipment.status]})`);
    }
    if (session.claimId) lines.push(`• Claim: ${session.claimId}`);
    lines.push(`• Why: ${session.handoffReason}`);
    lines.push('\n(Demo only: no live agent is connected.)');
    return lines.join('\n');
  },
  waitingForAgent: "A teammate will be with you shortly. Thanks for hanging on! You can also start a new chat below.",
});
