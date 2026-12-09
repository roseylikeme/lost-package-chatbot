import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EventStore } from '../src/analytics/event-store.js';
import { generateSampleEvents } from '../src/analytics/sample-data.js';
import { MissCause, classifyMiss, summarize } from '../src/analytics/summarize.js';
import { ticketFor } from '../src/analytics/ticket.js';
import { CHIPS } from '../src/bot/copy.js';
import { createConversation } from '../src/bot/conversation.js';
import { Outcome, redact } from '../src/bot/events.js';
import { NOW, TRACKING, newConversation, newRecordedConversation, say } from './helpers.js';

const turns = (events) => events.filter((event) => event.type === 'turn');
const outcomes = (events) => turns(events).map((event) => event.outcome);

/** Runs several customers through fresh recorded conversations and returns all their events. */
async function chatsWith(...scripts) {
  const events = [];
  for (const script of scripts) {
    const recorded = newRecordedConversation();
    await say(recorded.conversation, ...script);
    events.push(...recorded.events.map((event) => ({ ...event, sessionId: `${event.sessionId}-${events.length}` })));
  }
  return events;
}

describe('engine events', () => {
  it('reports each customer message with what the bot did', async () => {
    const { conversation, events } = newRecordedConversation();
    await say(conversation, CHIPS.TRACK, 'blah', 'blah', 'blah');

    assert.equal(events[0].type, 'session_start');
    assert.deepEqual(outcomes(events), [Outcome.ADVANCED, Outcome.STRIKE, Outcome.STRIKE, Outcome.ESCALATED_AUTO]);
    const last = turns(events).at(-1);
    assert.equal(last.stateBefore, 'ASK_TRACKING');
    assert.equal(last.stateAfter, 'HANDOFF');
    assert.ok(last.handoffReason);
  });

  it('labels global commands and rejected input', async () => {
    const { conversation, events } = newRecordedConversation();
    await say(conversation, 'help', 'this is ridiculous', '', 'agent');
    assert.deepEqual(outcomes(events), [Outcome.HELP, Outcome.FRUSTRATED, Outcome.REJECTED, Outcome.AGENT_REQUESTED]);
  });

  it('starts a new session on restart', async () => {
    const { conversation, events } = newRecordedConversation();
    await say(conversation, CHIPS.TRACK, 'start over', CHIPS.TRACK);

    const [first, second] = [...new Set(events.map((event) => event.sessionId))];
    assert.deepEqual(events.filter((e) => e.sessionId === first && e.type === 'turn').map((e) => e.outcome), [
      Outcome.ADVANCED,
      Outcome.RESTARTED,
    ]);
    assert.equal(events.filter((e) => e.sessionId === second && e.type === 'turn').length, 1);
  });

  it('never lets a failing logger break the chat', async () => {
    const conversation = createConversation({
      tracking: { lookup: async () => null },
      onEvent: () => {
        throw new Error('logger down');
      },
    });
    conversation.start();
    const turn = await conversation.send(CHIPS.TRACK);
    assert.ok(turn.messages.length > 0);
  });

  it('is optional: the engine works without a logger', async () => {
    const conversation = newConversation();
    assert.ok((await conversation.send(CHIPS.TRACK)).messages.length > 0);
  });

  it('logs redacted text, never the raw tracking number or ZIP', async () => {
    const { conversation, events } = newRecordedConversation();
    await say(conversation, `my package is ${TRACKING.DELAYED}`, CHIPS.FILE_CLAIM, '90210');
    const logged = JSON.stringify(events);
    assert.doesNotMatch(logged, /EG300000003US/);
    assert.doesNotMatch(logged, /90210/);
  });
});

describe('redact', () => {
  it('replaces personal data with placeholders', () => {
    assert.equal(redact('EG100000001US please'), '[tracking number] please');
    assert.equal(redact('eg 100000001 us'), '[tracking number]');
    assert.equal(redact('mail me at jo@example.com'), 'mail me at [email]');
    assert.equal(redact('call 415-555-0199'), 'call [number]');
    assert.equal(redact('zip is 94103'), 'zip is [zip]');
  });

  it('leaves ordinary text alone and caps the length', () => {
    assert.equal(redact('where is my stuff'), 'where is my stuff');
    assert.equal(redact('a'.repeat(200)).length, 81);
  });
});

describe('classifyMiss', () => {
  it('separates wording, format and data problems', () => {
    assert.equal(classifyMiss('WELCOME', 'cancel my order'), MissCause.PHRASING);
    assert.equal(classifyMiss('ASK_TRACKING', 'EG12345'), MissCause.FORMAT);
    assert.equal(classifyMiss('ASK_TRACKING', '[tracking number]'), MissCause.DATA);
    assert.equal(classifyMiss('CLAIM_VERIFY', '[zip]'), MissCause.DATA);
  });
});

describe('summarize', () => {
  it('counts resolved, handed-off and open chats, and the containment rate', async () => {
    const events = await chatsWith(
      [CHIPS.TRACK, TRACKING.IN_TRANSIT, CHIPS.THATS_ALL], // resolved
      [CHIPS.TRACK, 'x', 'x', 'x'], // handed off by the bot
      [CHIPS.TRACK], // left open
    );
    const summary = summarize(events);

    assert.equal(summary.sessions, 3);
    assert.equal(summary.resolved, 1);
    assert.equal(summary.handedOff, 1);
    assert.equal(summary.open, 1);
    assert.equal(summary.containmentRate, 0.5);
  });

  it('ignores chats where the customer never typed anything', () => {
    const summary = summarize([{ type: 'session_start', sessionId: 'A', at: NOW.toISOString() }]);
    assert.equal(summary.sessions, 0);
    assert.equal(summary.containmentRate, null);
  });

  it('explains why chats reached a person', async () => {
    const events = await chatsWith([CHIPS.AGENT], [CHIPS.AGENT], [CHIPS.TRACK, 'x', 'x', 'x']);
    assert.deepEqual(summarize(events).handoffReasons, [
      { reason: 'Customer asked for a person', count: 2 },
      { reason: 'Bot could not understand (3 misses)', count: 1 },
    ]);
  });

  it('ranks the tuning backlog by frequency and keeps a reproduction trail', async () => {
    const events = await chatsWith(
      ['cancel my order', CHIPS.AGENT],
      ['cancel my order', CHIPS.AGENT],
      [CHIPS.TRACK, 'EG12345', TRACKING.IN_TRANSIT],
    );
    const [top, second] = summarize(events).misses;

    assert.deepEqual([top.input, top.state, top.count, top.cause], ['cancel my order', 'WELCOME', 2, MissCause.PHRASING]);
    assert.deepEqual([second.input, second.cause], ['EG12345', MissCause.FORMAT]);
    assert.deepEqual(second.example.trail, [CHIPS.TRACK]);
  });

  it('shows where customers get stuck', async () => {
    const events = await chatsWith([CHIPS.TRACK, 'x', TRACKING.IN_TRANSIT]);
    const [row] = summarize(events).friction;
    assert.deepEqual([row.state, row.misses, row.turns], ['ASK_TRACKING', 1, 2]);
  });

  it('marks a chat that reaches a person as handed off even if it later continues', async () => {
    const events = await chatsWith([CHIPS.AGENT, 'thanks']);
    assert.equal(summarize(events).handedOff, 1);
  });
});

describe('ticketFor', () => {
  it('drafts a reproducible ticket', async () => {
    const events = await chatsWith([CHIPS.TRACK, 'EG12345']);
    const ticket = ticketFor(summarize(events).misses[0]);

    assert.match(ticket, /"EG12345" not handled at "Asking for tracking number"/);
    assert.match(ticket, /1\. Open the chat\./);
    assert.match(ticket, /2\. Send: "Track my package"/);
    assert.match(ticket, /3\. At "Asking for tracking number", send: "EG12345"/);
    assert.match(ticket, /ID typed in the wrong format/);
    assert.match(ticket, /Suggested fix:/);
  });

  it('rates a miss that ended in a handoff higher', async () => {
    const events = await chatsWith([CHIPS.TRACK, 'x', 'x', 'x']);
    assert.match(ticketFor(summarize(events).misses[0]), /P2/);
  });
});

describe('EventStore', () => {
  const memoryStorage = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  };

  it('round-trips events and clears them', () => {
    const store = new EventStore(memoryStorage());
    store.append({ type: 'session_start', sessionId: 'A' });
    assert.equal(store.all().length, 1);
    store.clear();
    assert.deepEqual(store.all(), []);
  });

  it('keeps only the newest events', () => {
    const store = new EventStore(memoryStorage(), { maxEvents: 3 });
    for (let i = 0; i < 5; i += 1) store.append({ type: 'turn', n: i });
    assert.deepEqual(store.all().map((e) => e.n), [2, 3, 4]);
  });

  it('survives corrupt data and unavailable storage', () => {
    const corrupt = memoryStorage();
    corrupt.setItem('egain-bot-events', '{not json');
    assert.deepEqual(new EventStore(corrupt).all(), []);

    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    assert.doesNotThrow(() => new EventStore(full).append({ type: 'turn' }));
  });
});

describe('sample data', () => {
  it('comes from the real engine and tells a believable story', async () => {
    const events = await generateSampleEvents(NOW);
    const summary = summarize(events);

    assert.ok(summary.sessions >= 15);
    assert.ok(summary.resolved > 0 && summary.handedOff > 0 && summary.open > 0);
    assert.ok(summary.misses.length > 0);
    assert.ok(summary.misses.some((miss) => miss.cause === MissCause.PHRASING));
    assert.doesNotMatch(JSON.stringify(events), /EG\d{9}US/);
  });
});
