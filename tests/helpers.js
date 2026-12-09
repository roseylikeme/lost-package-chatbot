import { createConversation } from '../src/bot/conversation.js';
import { DEMO_TRACKING_NUMBERS, buildMockShipments } from '../src/services/mock-shipments.js';
import { TrackingService } from '../src/services/tracking-service.js';

export const NOW = new Date('2026-12-08T15:00:00Z');
export const TRACKING = DEMO_TRACKING_NUMBERS;

/** A conversation wired to deterministic mock data. */
export function newConversation() {
  const tracking = new TrackingService(buildMockShipments(NOW));
  const conversation = createConversation({ tracking, now: () => NOW, newClaimId: () => 'CLM-TEST01' });
  conversation.start();
  return conversation;
}

/** Sends each input in order and returns the last turn. */
export async function say(conversation, ...inputs) {
  let turn;
  for (const input of inputs) turn = await conversation.send(input);
  return turn;
}

/** All text the bot said in a turn, joined for easy assertions. */
export const spoken = (turn) =>
  turn.messages
    .filter((m) => m.type === 'text')
    .map((m) => m.text)
    .join('\n');

/** A conversation that records every analytics event it emits. Session ids are S1, S2, ... */
export function newRecordedConversation() {
  const events = [];
  let sessions = 0;
  const tracking = new TrackingService(buildMockShipments(NOW));
  const conversation = createConversation({
    tracking,
    now: () => NOW,
    newClaimId: () => 'CLM-TEST01',
    newSessionId: () => `S${++sessions}`,
    onEvent: (event) => events.push(event),
  });
  conversation.start();
  return { conversation, events };
}
