/**
 * Renders the analyst dashboard from a summary (see analytics/summarize.js).
 * Rendering only: it holds no data and reaches storage through the handlers it is given.
 */
import { MissCause, stateLabel } from '../analytics/summarize.js';
import { ticketFor } from '../analytics/ticket.js';
import { el } from './dom.js';

const CAUSE_BADGES = Object.freeze({
  [MissCause.PHRASING]: { label: 'Wording', hint: "The bot doesn't recognise this phrasing" },
  [MissCause.FORMAT]: { label: 'Format', hint: 'An ID typed in the wrong shape' },
  [MissCause.DATA]: { label: 'Data', hint: 'Looked valid but matched no record' },
});

const percent = (ratio) => (ratio === null ? '–' : `${Math.round(ratio * 100)}%`);

function section(title, description) {
  const wrapper = el('section', 'panel');
  wrapper.append(el('h2', '', title));
  if (description) wrapper.append(el('p', 'panel__lead', description));
  return wrapper;
}

function kpi(value, label, note) {
  const card = el('div', 'kpi');
  card.append(el('p', 'kpi__value', value), el('p', 'kpi__label', label));
  if (note) card.append(el('p', 'kpi__note', note));
  return card;
}

/** A labelled horizontal bar. The number is always printed, so colour carries no meaning alone. */
function barRow(label, valueText, ratio) {
  const row = el('li', 'bar');
  const track = el('span', 'bar__track');
  const fill = el('span', 'bar__fill');
  fill.style.width = `${Math.max(2, Math.round(ratio * 100))}%`;
  track.append(fill);
  row.append(el('span', 'bar__label', label), track, el('span', 'bar__value', valueText));
  return row;
}

function table(caption, headings, rows) {
  const node = el('table', 'data');
  node.append(el('caption', 'sr-only', caption));
  const headRow = el('tr');
  headings.forEach((heading) => {
    const th = el('th', '', heading);
    th.scope = 'col';
    headRow.append(th);
  });
  const head = el('thead');
  head.append(headRow);
  const body = el('tbody');
  rows.forEach((cells) => {
    const row = el('tr');
    cells.forEach((cell) => row.append(cell instanceof Node ? cell : el('td', '', String(cell))));
    body.append(row);
  });
  node.append(head, body);
  return node;
}

const cell = (...children) => {
  const td = el('td');
  td.append(...children);
  return td;
};

function renderKpis(summary) {
  const row = el('div', 'kpis');
  row.append(
    kpi(String(summary.sessions), 'Chats', `${summary.customerMessages} customer messages`),
    kpi(percent(summary.containmentRate), 'Resolved by the bot', 'Of chats that finished, without a person'),
    kpi(String(summary.handedOff), 'Handed to a person', `${summary.resolved} resolved, ${summary.open} left open`),
  );
  return row;
}

function renderHandoffReasons(summary) {
  const panel = section('Why chats reached a person', 'Each reason has a different fix: scope and copy, or understanding.');
  if (summary.handoffReasons.length === 0) {
    panel.append(el('p', 'empty', 'No handoffs yet.'));
    return panel;
  }
  const max = Math.max(...summary.handoffReasons.map((r) => r.count));
  const list = el('ul', 'bars');
  summary.handoffReasons.forEach(({ reason, count }) => list.append(barRow(reason, String(count), count / max)));
  panel.append(list);
  return panel;
}

function renderFriction(summary) {
  const panel = section('Where customers get stuck', 'Share of messages at each step that the bot could not use.');
  if (summary.friction.length === 0) {
    panel.append(el('p', 'empty', 'No misses yet.'));
    return panel;
  }
  const list = el('ul', 'bars');
  summary.friction.forEach(({ state, misses, turns, missRate }) =>
    list.append(barRow(stateLabel(state), `${percent(missRate)} (${misses} of ${turns})`, missRate)),
  );
  panel.append(list);
  return panel;
}

function causeBadge(cause) {
  const { label, hint } = CAUSE_BADGES[cause];
  const badge = el('span', `cause cause--${cause.toLowerCase()}`, label);
  badge.title = hint;
  return badge;
}

function renderBacklog(summary, onDraftTicket) {
  const panel = section(
    'Tuning backlog',
    'Messages the bot could not use, most frequent first. Draft a ticket to hand the fix to engineering.',
  );
  if (summary.misses.length === 0) {
    panel.append(el('p', 'empty', 'Nothing to tune yet.'));
    return panel;
  }
  const rows = summary.misses.map((miss) => {
    const draft = el('button', 'link-button', 'Draft ticket');
    draft.type = 'button';
    draft.setAttribute('aria-label', `Draft ticket for "${miss.input}"`);
    draft.addEventListener('click', () => onDraftTicket(miss));
    return [
      cell(el('span', 'quote', `“${miss.input}”`)),
      stateLabel(miss.state),
      cell(causeBadge(miss.cause)),
      String(miss.count),
      String(miss.escalations),
      cell(draft),
    ];
  });
  panel.append(table('Messages the bot could not use', ['Customer said', 'At step', 'Cause', 'Times', 'Led to handoff', ''], rows));
  return panel;
}

/** Shows the drafted ticket with a copy button. Returns the panel so the caller can place it. */
export function renderTicketPanel(miss) {
  const panel = section('Draft ticket');
  panel.id = 'ticket';
  const text = ticketFor(miss);
  const body = el('pre', 'ticket', text);
  const status = el('span', 'ticket__status');
  status.setAttribute('role', 'status');
  const copy = el('button', 'btn', 'Copy ticket');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Copied.';
    } catch {
      status.textContent = 'Copy blocked by the browser. Select the text and copy it manually.';
    }
  });
  const actions = el('div', 'ticket__actions');
  actions.append(copy, status);
  panel.append(body, actions);
  return panel;
}

/**
 * @param {HTMLElement} root
 * @param {ReturnType<typeof import('../analytics/summarize.js').summarize>} summary
 * @param {{ onDraftTicket: (miss: object) => void }} handlers
 */
export function renderAnalystView(root, summary, { onDraftTicket }) {
  root.replaceChildren();
  if (summary.sessions === 0) {
    root.append(
      el(
        'p',
        'empty empty--large',
        'No chats logged yet. Have a conversation with the bot in the other tab (this page updates live), or load sample data.',
      ),
    );
    return;
  }
  root.append(renderKpis(summary), renderBacklog(summary, onDraftTicket));
  const pair = el('div', 'pair');
  pair.append(renderHandoffReasons(summary), renderFriction(summary));
  root.append(pair);
}
