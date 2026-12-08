/**
 * Looks shipments up by tracking number.
 * The async signature mirrors a real carrier API so the chatbot never needs to change
 * when this mock is swapped for one.
 */
export class TrackingService {
  #byTrackingNumber;
  #latencyMs;

  /**
   * @param {import('./shipment.js').Shipment[]} shipments
   * @param {{ latencyMs?: number }} [options] Simulated network delay.
   */
  constructor(shipments, { latencyMs = 0 } = {}) {
    this.#byTrackingNumber = new Map(shipments.map((s) => [s.trackingNumber, s]));
    this.#latencyMs = latencyMs;
  }

  /**
   * @param {string} trackingNumber Normalized, e.g. "EG100000001US".
   * @returns {Promise<import('./shipment.js').Shipment|null>}
   */
  async lookup(trackingNumber) {
    if (this.#latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.#latencyMs));
    }
    return this.#byTrackingNumber.get(trackingNumber) ?? null;
  }
}
