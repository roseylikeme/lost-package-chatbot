/**
 * Sample carrier data that stands in for a real tracking API.
 * Dates are generated relative to `now` so the demo always looks current.
 */
import { ShipmentStatus } from './shipment.js';

const MS_PER_HOUR = 60 * 60 * 1000;

export const DEMO_TRACKING_NUMBERS = Object.freeze({
  IN_TRANSIT: 'EG100000001US',
  DELIVERED: 'EG200000002US',
  DELAYED: 'EG300000003US',
  LABEL_CREATED: 'EG400000004US',
  OUT_FOR_DELIVERY: 'EG500000005US',
});

/** Shown in the demo panel next to the chat so reviewers can reach every branch. */
export const DEMO_SCENARIOS = Object.freeze([
  {
    trackingNumber: DEMO_TRACKING_NUMBERS.IN_TRANSIT,
    title: 'In transit',
    hint: 'On its way, then set up delivery alerts.',
  },
  {
    trackingNumber: DEMO_TRACKING_NUMBERS.OUT_FOR_DELIVERY,
    title: 'Out for delivery',
    hint: 'Arriving today.',
  },
  {
    trackingNumber: DEMO_TRACKING_NUMBERS.LABEL_CREATED,
    title: 'Label created',
    hint: 'Not yet picked up by the carrier.',
  },
  {
    trackingNumber: DEMO_TRACKING_NUMBERS.DELIVERED,
    title: 'Delivered, not received',
    hint: 'Says delivered. Answer "No" to start a claim (ZIP 78701).',
  },
  {
    trackingNumber: DEMO_TRACKING_NUMBERS.DELAYED,
    title: 'Stalled for 7 days',
    hint: 'Likely lost. File a claim (ZIP 94103).',
  },
]);

/**
 * @param {Date} now
 * @returns {import('./shipment.js').Shipment[]}
 */
export function buildMockShipments(now) {
  const hoursAgo = (hours) => new Date(now.getTime() - hours * MS_PER_HOUR);
  const hoursFromNow = (hours) => new Date(now.getTime() + hours * MS_PER_HOUR);
  const carrier = 'Northstar Logistics';

  return [
    {
      trackingNumber: DEMO_TRACKING_NUMBERS.IN_TRANSIT,
      carrier,
      status: ShipmentStatus.IN_TRANSIT,
      destinationZip: '43215',
      estimatedDelivery: hoursFromNow(48),
      events: [
        { at: hoursAgo(5), location: 'Columbus, OH', description: 'Departed regional facility' },
        { at: hoursAgo(29), location: 'Columbus, OH', description: 'Arrived at regional facility' },
        { at: hoursAgo(70), location: 'Reno, NV', description: 'Picked up by carrier' },
        { at: hoursAgo(80), location: 'Reno, NV', description: 'Shipping label created' },
      ],
    },
    {
      trackingNumber: DEMO_TRACKING_NUMBERS.OUT_FOR_DELIVERY,
      carrier,
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      destinationZip: '80202',
      estimatedDelivery: hoursFromNow(6),
      events: [
        { at: hoursAgo(3), location: 'Denver, CO', description: 'Out for delivery' },
        { at: hoursAgo(9), location: 'Denver, CO', description: 'Arrived at local facility' },
        { at: hoursAgo(60), location: 'Salt Lake City, UT', description: 'In transit' },
        { at: hoursAgo(90), location: 'Portland, OR', description: 'Picked up by carrier' },
      ],
    },
    {
      trackingNumber: DEMO_TRACKING_NUMBERS.LABEL_CREATED,
      carrier,
      status: ShipmentStatus.LABEL_CREATED,
      destinationZip: '98101',
      estimatedDelivery: hoursFromNow(120),
      events: [
        { at: hoursAgo(6), location: 'Phoenix, AZ', description: 'Shipping label created' },
      ],
    },
    {
      trackingNumber: DEMO_TRACKING_NUMBERS.DELIVERED,
      carrier,
      status: ShipmentStatus.DELIVERED,
      destinationZip: '78701',
      estimatedDelivery: null,
      events: [
        { at: hoursAgo(26), location: 'Austin, TX', description: 'Delivered, left at front door' },
        { at: hoursAgo(31), location: 'Austin, TX', description: 'Out for delivery' },
        { at: hoursAgo(52), location: 'Austin, TX', description: 'Arrived at local facility' },
        { at: hoursAgo(120), location: 'Dallas, TX', description: 'In transit' },
        { at: hoursAgo(140), location: 'Tulsa, OK', description: 'Picked up by carrier' },
      ],
    },
    {
      trackingNumber: DEMO_TRACKING_NUMBERS.DELAYED,
      carrier,
      status: ShipmentStatus.DELAYED,
      destinationZip: '94103',
      estimatedDelivery: hoursAgo(48),
      events: [
        { at: hoursAgo(7 * 24), location: 'Memphis, TN', description: 'Arrived at sorting hub' },
        { at: hoursAgo(9 * 24), location: 'Louisville, KY', description: 'Departed regional facility' },
        { at: hoursAgo(11 * 24), location: 'Cleveland, OH', description: 'Picked up by carrier' },
      ],
    },
  ];
}
