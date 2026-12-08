import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHIPS } from '../src/bot/copy.js';
import { Intent, is } from '../src/bot/intents.js';
import { extractTrackingNumber, extractZip, looksLikeTrackingAttempt } from '../src/bot/parsers.js';

describe('extractTrackingNumber', () => {
  it('finds and normalizes a tracking number inside a sentence', () => {
    assert.equal(extractTrackingNumber('where is eg 100000001 us please'), 'EG100000001US');
    assert.equal(extractTrackingNumber('EG-100000001-US'), 'EG100000001US');
  });

  it('returns null when there is no valid number', () => {
    assert.equal(extractTrackingNumber('EG12345'), null);
    assert.equal(extractTrackingNumber('my package is late'), null);
  });
});

describe('looksLikeTrackingAttempt', () => {
  it('flags long tokens with digits, but not plain words or short numbers', () => {
    assert.equal(looksLikeTrackingAttempt('1Z999AA10123456784'), true);
    assert.equal(looksLikeTrackingAttempt('EG12345'), true);
    assert.equal(looksLikeTrackingAttempt('package'), false);
    assert.equal(looksLikeTrackingAttempt('1234'), false);
  });
});

describe('extractZip', () => {
  it('extracts a 5-digit ZIP', () => assert.equal(extractZip('it is 94103'), '94103'));
  it('rejects other lengths', () => {
    assert.equal(extractZip('9410'), null);
    assert.equal(extractZip('941034'), null);
  });
});

describe('intents', () => {
  it('lets negation beat agreement', () => {
    assert.ok(is("No, I haven't", Intent.NO));
    assert.ok(is('Yes, I got it', Intent.YES) && !is('Yes, I got it', Intent.NO));
  });

  it('matches every suggested-reply label to the intent it stands for', () => {
    const expected = [
      [CHIPS.TRACK, Intent.TRACK],
      [CHIPS.LOST, Intent.LOST],
      [CHIPS.AGENT, Intent.AGENT],
      [CHIPS.GET_ALERTS, Intent.ALERTS],
      [CHIPS.TRACK_ANOTHER, Intent.ANOTHER],
      [CHIPS.THATS_ALL, Intent.DONE],
      [CHIPS.TEXT_ME, Intent.SMS],
      [CHIPS.EMAIL_ME, Intent.EMAIL],
      [CHIPS.NOT_RECEIVED, Intent.NO],
      [CHIPS.RECEIVED, Intent.YES],
      [CHIPS.STILL_MISSING, Intent.NO],
      [CHIPS.FOUND, Intent.YES],
      [CHIPS.FILE_CLAIM, Intent.CLAIM],
      [CHIPS.KEEP_WAITING, Intent.WAIT],
      [CHIPS.REPLACEMENT, Intent.REPLACEMENT],
      [CHIPS.REFUND, Intent.REFUND],
      [CHIPS.CONFIRM, Intent.YES],
      [CHIPS.CHANGE, Intent.NO],
      [CHIPS.HELPFUL, Intent.YES],
      [CHIPS.NOT_HELPFUL, Intent.NO],
      [CHIPS.NEW_CHAT, Intent.RESTART],
    ];
    for (const [label, intent] of expected) {
      assert.ok(is(label, intent), `"${label}" should match ${intent}`);
    }
  });

  it('does not treat "help me find my package" as a bare help request', () => {
    assert.equal(is('help me find my package', Intent.HELP), false);
    assert.ok(is('help', Intent.HELP));
  });
});
