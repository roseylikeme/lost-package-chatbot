/**
 * Drafts an engineering ticket from one tuning-backlog entry, so an analyst can
 * hand over a reproducible report instead of "the bot gets confused sometimes".
 */
import { COPY } from '../bot/copy.js';
import { pluralize } from '../bot/format.js';
import { MissCause, stateLabel } from './summarize.js';

const CAUSE_DETAILS = Object.freeze({
  [MissCause.PHRASING]: {
    label: 'Unrecognised phrasing',
    expected: 'The bot understands the request, or offers relevant options.',
    actual: 'The bot did not recognise it and counted a miss.',
    fix: 'Add this wording to the matching pattern in src/bot/intents.js (or the state handler), then add a test with the phrase.',
  },
  [MissCause.FORMAT]: {
    label: 'ID typed in the wrong format',
    expected: 'The bot recognises the near-miss, or explains the format clearly enough to fix it in one try.',
    actual: 'The bot rejected the ID and counted a miss.',
    fix: 'Check whether the parser (src/bot/parsers.js) should accept this variant; otherwise tighten the format hint in copy.js.',
  },
  [MissCause.DATA]: {
    label: 'Looked valid but matched no record',
    expected: 'The lookup finds the order, or the bot says why it cannot.',
    actual: 'The lookup or verification failed and counted a miss.',
    fix: 'Check the carrier feed for this number; if the data is right, the customer mistyped, so consider offering a person sooner.',
  },
});

/** The first reply the bot gives is the same for every miss, so the ticket quotes it. */
const ACTUAL_REPLY = COPY.fallback(1);

/**
 * @param {ReturnType<typeof import('./summarize.js').summarize>['misses'][number]} miss
 * @returns {string} Markdown, ready to paste into a tracker.
 */
export function ticketFor(miss) {
  const details = CAUSE_DETAILS[miss.cause];
  const steps = [
    'Open the chat.',
    ...miss.example.trail.map((typed) => `Send: "${typed}"`),
    `At "${stateLabel(miss.state)}", send: "${miss.input}"`,
  ];
  const severity = miss.escalations > 0 ? 'P2: customers were handed to a person' : 'P3: customers recovered on their own';

  return [
    `### [Bot] "${miss.input}" not handled at "${stateLabel(miss.state)}"`,
    '',
    `**Cause:** ${details.label}`,
    `**Impact:** ${pluralize(miss.count, 'time')}, ${miss.escalations} ending in an automatic handoff. ${severity}.`,
    '',
    '**Steps to reproduce**',
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    '',
    `**Expected:** ${details.expected}`,
    `**Actual:** ${details.actual} Reply: "${ACTUAL_REPLY}"`,
    `**Suggested fix:** ${details.fix}`,
  ].join('\n');
}
