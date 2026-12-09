/** Wires the analyst page: reads the event log, summarises it, and re-renders when it changes. */
import { EventStore } from './analytics/event-store.js';
import { generateSampleEvents } from './analytics/sample-data.js';
import { summarize } from './analytics/summarize.js';
import { renderAnalystView, renderTicketPanel } from './ui/analyst-view.js';

const store = new EventStore(window.localStorage);
const dashboard = document.getElementById('dashboard');
const ticketSlot = document.getElementById('ticket-slot');
const source = document.getElementById('source');

function showTicket(miss) {
  ticketSlot.replaceChildren(renderTicketPanel(miss));
  ticketSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function render() {
  const events = store.all();
  source.textContent = `${events.length} logged events in this browser`;
  ticketSlot.replaceChildren();
  renderAnalystView(dashboard, summarize(events), { onDraftTicket: showTicket });
}

document.getElementById('load-sample').addEventListener('click', async () => {
  // Sample chats are added to, not substituted for, whatever the customer has already logged.
  store.replace([...store.all(), ...(await generateSampleEvents())]);
  render();
});

document.getElementById('clear').addEventListener('click', () => {
  store.clear();
  render();
});

// The chat runs in another tab: refresh when it writes to the log.
window.addEventListener('storage', render);
render();
