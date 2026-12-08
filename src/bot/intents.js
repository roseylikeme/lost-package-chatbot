/**
 * Keyword-based intent matching. Deliberately simple and transparent: every
 * suggested-reply label in copy.js is matched by one of these patterns, so typing
 * a reply behaves exactly like tapping it.
 */

export const Intent = Object.freeze({
  // Global: understood in every state.
  RESTART: 'RESTART',
  AGENT: 'AGENT',
  HELP: 'HELP',
  FRUSTRATED: 'FRUSTRATED',
  GREETING: 'GREETING',
  // Topic
  TRACK: 'TRACK',
  LOST: 'LOST',
  // Answers
  YES: 'YES',
  NO: 'NO',
  DONE: 'DONE',
  ANOTHER: 'ANOTHER',
  // Options
  ALERTS: 'ALERTS',
  SMS: 'SMS',
  EMAIL: 'EMAIL',
  WAIT: 'WAIT',
  CLAIM: 'CLAIM',
  REPLACEMENT: 'REPLACEMENT',
  REFUND: 'REFUND',
});

const PATTERNS = Object.freeze({
  [Intent.RESTART]: /\b(start over|restart|begin again|new chat|reset)\b/i,
  [Intent.AGENT]: /\b(agent|human|person|representative|operator|specialist)\b/i,
  [Intent.HELP]: /^\s*(help|\?|what can you do|options)\W*$/i,
  [Intent.FRUSTRATED]:
    /\b(useless|ridiculous|terrible|awful|worst|angry|furious|frustrat\w*|unacceptable|stupid|hate)\b/i,
  [Intent.GREETING]: /^\s*(hi|hello|hey|good (morning|afternoon|evening))\b/i,

  [Intent.TRACK]: /\b(track|tracking|status|where)\b/i,
  [Intent.LOST]:
    /\b(lost|missing|stolen|never (arrived|came|got|received)|(didn'?t|hasn'?t|haven'?t|not|never) (arrive|arrived|come|came|receive|received|get|got))\b/i,

  // Negation wins over agreement, so always test NO before YES.
  [Intent.NO]: /\b(no|nope|nah|not|never|haven'?t|hasn'?t|didn'?t|don'?t|can'?t|cannot|change|back|cancel|missing)\b|n't\b/i,
  [Intent.YES]:
    /\b(yes|yeah|yep|yup|sure|ok|okay|correct|right|confirm|submit|go ahead|found|received|got it|have it|helpful|helped|good|great)\b/i,
  [Intent.DONE]: /\b(that'?s all|thats all|nothing else|no thanks|no thank you|bye|goodbye|done|i'?m good|all set)\b/i,
  [Intent.ANOTHER]: /\banother\b|\bnew (package|order|tracking)\b/i,

  [Intent.ALERTS]: /\b(alerts?|notify|notifications?|updates)\b/i,
  [Intent.SMS]: /\b(text|sms)\b/i,
  [Intent.EMAIL]: /\be-?mail\b/i,
  [Intent.WAIT]: /\b(wait|waiting)\b/i,
  [Intent.CLAIM]: /\bclaim\b/i,
  [Intent.REPLACEMENT]: /\b(replace|replacement|reship|resend|new one)\b/i,
  [Intent.REFUND]: /\b(refund|money back|reimburse\w*)\b/i,
});

/** @param {string} input @param {keyof typeof Intent} intent */
export function is(input, intent) {
  return PATTERNS[intent].test(input);
}
