/** The chat widget: renders messages, suggested replies and the typing indicator. */
import { el } from './dom.js';
import { renderShipmentCard } from './shipment-card.js';

const TYPING_BASE_MS = 350;
const TYPING_PER_CHAR_MS = 8;
const TYPING_MAX_MS = 1100;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A human-feeling pause that grows with message length, so replies don't feel instant or slow. */
function typingDelay(message) {
  if (prefersReducedMotion()) return 0;
  const length = message.type === 'text' ? message.text.length : 0;
  return Math.min(TYPING_MAX_MS, TYPING_BASE_MS + length * TYPING_PER_CHAR_MS);
}

export class ChatView {
  #log;
  #replies;
  #input;
  #typing = null;

  /**
   * @param {{ log: HTMLElement, replies: HTMLElement, form: HTMLFormElement, input: HTMLInputElement }} elements
   * @param {{ onSubmit: (text: string) => void }} handlers
   */
  constructor({ log, replies, form, input }, { onSubmit }) {
    this.#log = log;
    this.#replies = replies;
    this.#input = input;
    this.onSubmit = onSubmit;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) return;
      input.value = '';
      onSubmit(value);
    });
  }

  reset() {
    this.#typing = null;
    this.#log.replaceChildren();
    this.clearQuickReplies();
  }

  addUserMessage(message) {
    this.#append(el('div', 'message message--user', message));
  }

  /** Shows the typing indicator (no-op if already showing), e.g. while the bot is "thinking". */
  showTyping() {
    this.#typing ??= this.#append(this.#typingIndicator());
  }

  #hideTyping() {
    this.#typing?.remove();
    this.#typing = null;
  }

  /** Plays a bot turn: each message appears after a typing pause, then reply options. */
  async playTurn(turn) {
    for (const message of turn.messages) {
      this.showTyping();
      await wait(typingDelay(message));
      this.#hideTyping();
      this.#append(this.#renderBotMessage(message));
    }
    this.#input.placeholder = turn.placeholder;
    this.#showQuickReplies(turn.quickReplies);
    this.#scrollToEnd(); // the reply bar shrinks the log, so re-anchor to the latest message
    this.#input.focus({ preventScroll: true });
  }

  clearQuickReplies() {
    this.#replies.replaceChildren();
  }

  #showQuickReplies(labels) {
    this.#replies.replaceChildren(
      ...labels.map((label) => {
        const button = el('button', 'chip', label);
        button.type = 'button';
        button.addEventListener('click', () => this.onSubmit(label));
        return button;
      }),
    );
  }

  #renderBotMessage(message) {
    const row = el('div', 'message message--bot');
    row.append(message.type === 'shipment' ? renderShipmentCard(message.shipment) : el('p', '', message.text));
    return row;
  }

  #typingIndicator() {
    const row = el('div', 'message message--bot message--typing');
    row.setAttribute('aria-hidden', 'true');
    row.append(el('span', 'dot'), el('span', 'dot'), el('span', 'dot'));
    return row;
  }

  #append(node) {
    this.#log.append(node);
    this.#scrollToEnd();
    return node;
  }

  #scrollToEnd() {
    this.#log.scrollTop = this.#log.scrollHeight;
  }
}
