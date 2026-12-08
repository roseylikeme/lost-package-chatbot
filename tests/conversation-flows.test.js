import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHIPS } from '../src/bot/copy.js';
import { MAX_INPUT_LENGTH } from '../src/bot/conversation.js';
import { TRACKING, newConversation, say, spoken } from './helpers.js';

describe('happy paths', () => {
  it('starts with a greeting and the three main choices', () => {
    const turn = newConversation().start();
    assert.match(spoken(turn), /virtual assistant/);
    assert.deepEqual(turn.quickReplies, [CHIPS.TRACK, CHIPS.LOST, CHIPS.AGENT]);
  });

  it('tracks an in-transit package and sets up alerts', async () => {
    const chat = newConversation();
    let turn = await say(chat, CHIPS.TRACK, TRACKING.IN_TRANSIT);
    assert.equal(turn.messages.find((m) => m.type === 'shipment').shipment.trackingNumber, TRACKING.IN_TRANSIT);
    assert.match(spoken(turn), /Estimated arrival by/);

    turn = await say(chat, CHIPS.GET_ALERTS, CHIPS.TEXT_ME);
    assert.match(spoken(turn), /text updates/);
    assert.deepEqual(turn.quickReplies, [CHIPS.TRACK_ANOTHER, CHIPS.THATS_ALL]);
  });

  it('jumps straight to the lookup when the tracking number is in the first message', async () => {
    const turn = await say(newConversation(), `Where is ${TRACKING.OUT_FOR_DELIVERY}?`);
    assert.match(spoken(turn), /arrive today/);
  });

  it('explains a package whose label was created but not yet picked up', async () => {
    const turn = await say(newConversation(), CHIPS.TRACK, TRACKING.LABEL_CREATED);
    assert.match(spoken(turn), /hasn't picked the package up/);
  });

  it('wraps up politely when a delivered package was received', async () => {
    const chat = newConversation();
    let turn = await say(chat, CHIPS.TRACK, TRACKING.DELIVERED);
    assert.match(spoken(turn), /Did you receive it/);
    turn = await say(chat, CHIPS.RECEIVED);
    assert.match(spoken(turn), /glad it arrived/);
  });

  it('walks a delivered-but-missing package all the way to a filed claim', async () => {
    const chat = newConversation();
    let turn = await say(chat, CHIPS.TRACK, TRACKING.DELIVERED, CHIPS.NOT_RECEIVED);
    assert.match(spoken(turn), /neighbors/);

    turn = await say(chat, CHIPS.STILL_MISSING, '78701');
    assert.match(spoken(turn), /verified/);
    assert.deepEqual(turn.quickReplies, [CHIPS.REPLACEMENT, CHIPS.REFUND]);

    turn = await say(chat, CHIPS.REFUND);
    assert.match(spoken(turn), /refund/);

    turn = await say(chat, CHIPS.CONFIRM);
    assert.match(spoken(turn), /CLM-TEST01/);
  });

  it('lets the customer change their mind before confirming a claim', async () => {
    const chat = newConversation();
    await say(chat, TRACKING.DELAYED, CHIPS.FILE_CLAIM, '94103', CHIPS.REFUND);
    const turn = await say(chat, CHIPS.CHANGE);
    assert.equal(turn.quickReplies[0], CHIPS.REPLACEMENT);
  });

  it('offers a claim for a package stalled in transit', async () => {
    const turn = await say(newConversation(), CHIPS.TRACK, TRACKING.DELAYED);
    assert.match(spoken(turn), /hasn't been scanned in 7 days/);
    assert.ok(turn.quickReplies.includes(CHIPS.FILE_CLAIM));
  });

  it('ends with a feedback question, then a clean ending', async () => {
    const chat = newConversation();
    let turn = await say(chat, TRACKING.OUT_FOR_DELIVERY, CHIPS.THATS_ALL);
    assert.deepEqual(turn.quickReplies, [CHIPS.HELPFUL, CHIPS.NOT_HELPFUL]);
    turn = await say(chat, CHIPS.HELPFUL);
    assert.match(spoken(turn), /Thanks for chatting/);
    assert.deepEqual(turn.quickReplies, [CHIPS.NEW_CHAT]);
  });
});

describe('error handling: unexpected input', () => {
  it('explains the format when a tracking number is malformed', async () => {
    const turn = await say(newConversation(), CHIPS.TRACK, '1Z999AA10123456784');
    assert.match(spoken(turn), /doesn't look like one of our tracking numbers/);
    assert.match(spoken(turn), /EG100000001US/);
  });

  it('handles a well-formed tracking number that does not exist', async () => {
    const turn = await say(newConversation(), CHIPS.TRACK, 'EG999999999US');
    assert.match(spoken(turn), /couldn't find EG999999999US/);
  });

  it('re-prompts with the options when it does not understand', async () => {
    const turn = await say(newConversation(), 'purple monkey dishwasher');
    assert.match(spoken(turn), /didn't quite get that/);
    assert.ok(turn.quickReplies.includes(CHIPS.TRACK));
  });

  it('words each consecutive misunderstanding differently', async () => {
    const chat = newConversation();
    const first = spoken(await say(chat, 'blah'));
    const second = spoken(await say(chat, 'blah'));
    assert.notEqual(first.split('\n')[0], second.split('\n')[0]);
  });

  it('adds a "Talk to a person" shortcut after the first misunderstanding', async () => {
    const chat = newConversation();
    const first = await say(chat, 'blah');
    assert.ok(first.quickReplies.includes(CHIPS.AGENT));
  });

  it('offers a human on the second strike and hands off on the third', async () => {
    const chat = newConversation();
    let turn = await say(chat, 'blah', 'blah');
    assert.match(spoken(turn), /connect you with a teammate/);

    turn = await say(chat, 'blah');
    assert.match(spoken(turn), /bring in a teammate/);
    assert.match(spoken(turn), /several tries/);
    assert.deepEqual(turn.quickReplies, [CHIPS.NEW_CHAT]);
  });

  it('resets the strike count after a successful step', async () => {
    const chat = newConversation();
    await say(chat, 'blah', 'blah', CHIPS.TRACK);
    const turn = await say(chat, 'blah', 'blah');
    assert.doesNotMatch(spoken(turn), /bring in a teammate/);
  });

  it('rejects empty input without penalty', async () => {
    const chat = newConversation();
    let turn = await say(chat, '   ', '', '   ');
    assert.match(spoken(turn), /didn't catch anything/);
    turn = await say(chat, CHIPS.TRACK);
    assert.match(spoken(turn), /tracking number/);
  });

  it('rejects over-long input', async () => {
    const turn = await say(newConversation(), 'x'.repeat(MAX_INPUT_LENGTH + 1));
    assert.match(spoken(turn), /bit long/);
  });

  it('rejects an invalid ZIP, then a wrong ZIP, then hands off', async () => {
    const chat = newConversation();
    await say(chat, TRACKING.DELAYED, CHIPS.FILE_CLAIM);
    let turn = await say(chat, 'nine four one');
    assert.match(spoken(turn), /5 digits/);
    turn = await say(chat, '10001');
    assert.match(spoken(turn), /doesn't match/);
    turn = await say(chat, '10002');
    assert.match(spoken(turn), /bring in a teammate/);
  });
});

describe('global intents', () => {
  it('hands off to an agent from any state, passing context along', async () => {
    const chat = newConversation();
    await say(chat, TRACKING.DELAYED);
    const turn = await say(chat, 'I want to talk to a human');
    assert.match(spoken(turn), new RegExp(TRACKING.DELAYED));
    assert.match(spoken(turn), /asked to speak with a person/);
  });

  it('does not repeat the handoff when asked again', async () => {
    const chat = newConversation();
    await say(chat, CHIPS.AGENT);
    const turn = await say(chat, 'agent please');
    assert.match(spoken(turn), /teammate will be with you shortly/);
  });

  it('restarts from any state and forgets the old package', async () => {
    const chat = newConversation();
    await say(chat, TRACKING.DELAYED);
    const turn = await say(chat, 'start over');
    assert.match(spoken(turn), /starting fresh/);
    assert.match(spoken(turn), /virtual assistant/);
  });

  it('shows empathy and a human shortcut when the customer is frustrated', async () => {
    const turn = await say(newConversation(), 'this is ridiculous');
    assert.match(spoken(turn), /sorry for the frustration/);
    assert.ok(turn.quickReplies.includes(CHIPS.AGENT));
  });

  it('explains what it can do when asked for help', async () => {
    const turn = await say(newConversation(), 'help');
    assert.match(spoken(turn), /track a package/);
  });
});

describe('state bookkeeping', () => {
  it('uses a placeholder that fits the current question', async () => {
    const turn = await say(newConversation(), CHIPS.TRACK);
    assert.match(turn.placeholder, /EG100000001US/);
  });
});
