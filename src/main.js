/** Wires the conversation engine to the page. */
import { EventStore } from './analytics/event-store.js';
import { createConversation } from './bot/conversation.js';
import { DEMO_SCENARIOS, buildMockShipments } from './services/mock-shipments.js';
import { TrackingService } from './services/tracking-service.js';
import { ChatView } from './ui/chat-view.js';
import { renderDemoPanel } from './ui/demo-panel.js';

const SIMULATED_LOOKUP_MS = 600;

const tracking = new TrackingService(buildMockShipments(new Date()), { latencyMs: SIMULATED_LOOKUP_MS });
const events = new EventStore(window.localStorage);
// Every customer message is logged (redacted) so the analyst view can see what the bot is missing.
const conversation = createConversation({ tracking, onEvent: (event) => events.append(event) });
let busy = false;

const view = new ChatView(
  {
    log: document.getElementById('log'),
    replies: document.getElementById('replies'),
    form: document.getElementById('composer'),
    input: document.getElementById('input'),
  },
  { onSubmit: sendUserMessage },
);

/** Shows what the customer said, then plays the bot's answer. Ignores input while the bot is replying. */
async function sendUserMessage(message) {
  if (busy) return;
  busy = true;
  view.addUserMessage(message);
  view.clearQuickReplies();
  view.showTyping();
  try {
    await view.playTurn(await conversation.send(message));
  } finally {
    busy = false;
  }
}

async function startChat() {
  if (busy) return;
  busy = true;
  view.reset();
  try {
    await view.playTurn(conversation.start());
  } finally {
    busy = false;
  }
}

document.getElementById('restart').addEventListener('click', startChat);
renderDemoPanel(document.getElementById('scenarios'), DEMO_SCENARIOS, sendUserMessage);
startChat();
