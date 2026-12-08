/** Renders the tracking summary card shown inside the chat. */
import { formatDate, formatDateTime } from '../bot/format.js';
import {
  PROGRESS_STEPS,
  STATUS_LABELS,
  ShipmentStatus,
  progressStepIndex,
} from '../services/shipment.js';
import { el } from './dom.js';

const MAX_EVENTS_SHOWN = 3;

function describeDeliveryDate({ status, estimatedDelivery, events }) {
  if (status === ShipmentStatus.DELIVERED) return ['Delivered', formatDate(events[0].at)];
  if (status === ShipmentStatus.DELAYED) return ['Was expected', formatDate(estimatedDelivery)];
  if (status === ShipmentStatus.OUT_FOR_DELIVERY) return ['Arriving', 'Today'];
  return ['Estimated delivery', formatDate(estimatedDelivery)];
}

function renderProgress(status) {
  const reached = progressStepIndex(status);
  const list = el('ol', 'progress');
  PROGRESS_STEPS.forEach((step, index) => {
    const item = el('li', 'progress__step', STATUS_LABELS[step]);
    if (index <= reached) item.classList.add('is-reached');
    if (index === reached) item.setAttribute('aria-current', 'step');
    list.append(item);
  });
  return list;
}

function renderEvents(events) {
  const list = el('ul', 'events');
  for (const event of events.slice(0, MAX_EVENTS_SHOWN)) {
    const item = el('li', 'events__item');
    item.append(
      el('span', 'events__description', event.description),
      el('span', 'events__meta', `${event.location} · ${formatDateTime(event.at)}`),
    );
    list.append(item);
  }
  return list;
}

/** @param {import('../services/shipment.js').Shipment} shipment */
export function renderShipmentCard(shipment) {
  const card = el('article', 'shipment-card');
  card.dataset.status = shipment.status;

  const header = el('header', 'shipment-card__header');
  const identity = el('div');
  identity.append(
    el('p', 'shipment-card__label', 'Tracking number'),
    el('p', 'shipment-card__number', shipment.trackingNumber),
  );
  header.append(identity, el('span', 'badge', STATUS_LABELS[shipment.status]));

  const [dateLabel, dateValue] = describeDeliveryDate(shipment);
  const delivery = el('p', 'shipment-card__delivery');
  delivery.append(el('span', 'shipment-card__label', dateLabel), el('strong', '', dateValue));

  card.append(
    header,
    delivery,
    renderProgress(shipment.status),
    el('h3', 'shipment-card__heading', 'Latest activity'),
    renderEvents(shipment.events),
  );
  return card;
}
