import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEMO_SCENARIOS, buildMockShipments } from '../src/services/mock-shipments.js';
import { ShipmentStatus, daysSinceLastScan, progressStepIndex } from '../src/services/shipment.js';
import { TrackingService } from '../src/services/tracking-service.js';
import { NOW } from './helpers.js';

describe('TrackingService', () => {
  const service = new TrackingService(buildMockShipments(NOW));

  it('finds every demo scenario', async () => {
    for (const { trackingNumber } of DEMO_SCENARIOS) {
      assert.equal((await service.lookup(trackingNumber))?.trackingNumber, trackingNumber);
    }
  });

  it('returns null for an unknown number', async () => {
    assert.equal(await service.lookup('EG000000000US'), null);
  });
});

describe('shipment helpers', () => {
  it('counts whole days since the last scan', async () => {
    const delayed = buildMockShipments(NOW).find((s) => s.status === ShipmentStatus.DELAYED);
    assert.equal(daysSinceLastScan(delayed, NOW), 7);
  });

  it('places a delayed package in the transit step of the progress bar', () => {
    assert.equal(progressStepIndex(ShipmentStatus.DELAYED), progressStepIndex(ShipmentStatus.IN_TRANSIT));
  });
});
