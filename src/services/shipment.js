/**
 * Shipment domain model: what a carrier tells us about a package.
 *
 * @typedef {Object} TrackingEvent
 * @property {Date} at
 * @property {string} location
 * @property {string} description
 *
 * @typedef {Object} Shipment
 * @property {string} trackingNumber
 * @property {string} carrier
 * @property {keyof typeof ShipmentStatus} status
 * @property {string} destinationZip
 * @property {Date|null} estimatedDelivery
 * @property {TrackingEvent[]} events Newest first.
 */

export const ShipmentStatus = Object.freeze({
  LABEL_CREATED: 'LABEL_CREATED',
  IN_TRANSIT: 'IN_TRANSIT',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  DELAYED: 'DELAYED',
});

export const STATUS_LABELS = Object.freeze({
  [ShipmentStatus.LABEL_CREATED]: 'Label created',
  [ShipmentStatus.IN_TRANSIT]: 'In transit',
  [ShipmentStatus.OUT_FOR_DELIVERY]: 'Out for delivery',
  [ShipmentStatus.DELIVERED]: 'Delivered',
  [ShipmentStatus.DELAYED]: 'Delayed',
});

/** The happy-path journey shown as a progress bar. */
export const PROGRESS_STEPS = Object.freeze([
  ShipmentStatus.LABEL_CREATED,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.DELIVERED,
]);

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Index of the progress step a shipment has reached.
 * A delayed package is stuck somewhere in transit.
 */
export function progressStepIndex(status) {
  const step = status === ShipmentStatus.DELAYED ? ShipmentStatus.IN_TRANSIT : status;
  return PROGRESS_STEPS.indexOf(step);
}

/** @returns {TrackingEvent} */
export function latestEvent(shipment) {
  return shipment.events[0];
}

/** Whole days since the carrier last scanned the package. */
export function daysSinceLastScan(shipment, now) {
  return Math.floor((now.getTime() - latestEvent(shipment).at.getTime()) / MS_PER_DAY);
}
