/**
 * Realistic demo data for the analyst view. Rather than hand-writing fake events,
 * this drives the real conversation engine with scripted customers, so the
 * numbers on screen are exactly what the engine would have logged.
 */
import { CHIPS } from '../bot/copy.js';
import { createConversation } from '../bot/conversation.js';
import { DEMO_TRACKING_NUMBERS as T, buildMockShipments } from '../services/mock-shipments.js';
import { TrackingService } from '../services/tracking-service.js';

const MINUTE = 60_000;

/** Each entry is one customer's messages, in order. */
const CUSTOMER_SCRIPTS = [
  // Resolved without a person
  [CHIPS.TRACK, T.IN_TRANSIT, CHIPS.GET_ALERTS, CHIPS.TEXT_ME, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, T.OUT_FOR_DELIVERY, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, 'EG12345', T.LABEL_CREATED, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, T.OUT_FOR_DELIVERY, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, T.IN_TRANSIT, CHIPS.THATS_ALL, CHIPS.NOT_HELPFUL],
  [CHIPS.TRACK, T.LABEL_CREATED, CHIPS.GET_ALERTS, CHIPS.EMAIL_ME, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, T.DELAYED, CHIPS.FILE_CLAIM, '94103', CHIPS.REPLACEMENT, CHIPS.CONFIRM, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  [CHIPS.TRACK, T.DELIVERED, CHIPS.NOT_RECEIVED, CHIPS.STILL_MISSING, '90210', '78701', CHIPS.REFUND, CHIPS.CONFIRM, CHIPS.THATS_ALL],
  // Requests outside this bot's scope, or wording it doesn't know yet: the tuning backlog
  ['where is my stuff', T.IN_TRANSIT, CHIPS.THATS_ALL, CHIPS.HELPFUL],
  ['can i change my delivery address', 'change my address', 'update address'],
  ['can i change my delivery address', CHIPS.AGENT],
  ['can i change my delivery address', 'cancel my order', CHIPS.AGENT],
  ['cancel my order', CHIPS.AGENT],
  ['it arrived damaged', CHIPS.AGENT],
  // Other ways chats end
  [CHIPS.TRACK, 'EG999999999US', 'EG999999999US', 'EG999999999US'],
  [CHIPS.TRACK, 'EG999999999US', CHIPS.AGENT],
  [CHIPS.TRACK, 'this is ridiculous', CHIPS.AGENT],
  [CHIPS.TRACK, T.DELAYED],
  [CHIPS.TRACK, T.IN_TRANSIT, 'when exactly', 'what time tomorrow', 'ok whatever'],
  [CHIPS.TRACK, T.IN_TRANSIT, 'when exactly', CHIPS.AGENT],
];

/**
 * @param {Date} [now] The newest chat ends shortly before this.
 * @returns {Promise<import('../bot/events.js').BotEvent[]>}
 */
export async function generateSampleEvents(now = new Date()) {
  const events = [];
  const tracking = new TrackingService(buildMockShipments(now));

  for (const [index, script] of CUSTOMER_SCRIPTS.entries()) {
    // Space the chats out and give each message a believable 20-second gap.
    let clock = now.getTime() - (CUSTOMER_SCRIPTS.length - index) * 37 * MINUTE;
    const conversation = createConversation({
      tracking,
      now: () => new Date((clock += 20_000)),
      onEvent: (event) => events.push(event),
      newSessionId: () => `DEMO-${String(index + 1).padStart(2, '0')}`,
      newClaimId: () => `CLM-${100000 + index}`,
    });
    conversation.start();
    for (const message of script) await conversation.send(message);
  }
  return events;
}
