/** The "try these" side panel that lets a reviewer reach every branch with one click. */
import { el } from './dom.js';

/**
 * @param {HTMLElement} container
 * @param {readonly { trackingNumber: string, title: string, hint: string }[]} scenarios
 * @param {(trackingNumber: string) => void} onPick
 */
export function renderDemoPanel(container, scenarios, onPick) {
  const items = scenarios.map(({ trackingNumber, title, hint }) => {
    const button = el('button', 'scenario');
    button.type = 'button';
    button.append(
      el('span', 'scenario__title', title),
      el('code', 'scenario__number', trackingNumber),
      el('span', 'scenario__hint', hint),
    );
    button.addEventListener('click', () => onPick(trackingNumber));
    const item = el('li');
    item.append(button);
    return item;
  });
  container.replaceChildren(...items);
}
