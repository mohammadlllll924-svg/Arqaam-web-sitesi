import { randomUUID } from 'node:crypto';
import type { ProviderPurchase, ProviderStatus, SmsProvider } from '../types.js';

export class MockProvider implements SmsProvider {
  readonly name = 'mock';

  async purchase(): Promise<ProviderPurchase> {
    return { providerOrderId: `mock-${Date.now()}-${randomUUID().slice(0, 8)}`, phone: '+90 555 010 2026' };
  }

  async status(providerOrderId: string): Promise<ProviderStatus> {
    const timestamp = Number(providerOrderId.split('-')[1] || 0);
    if (Date.now() - timestamp < 6_000) return { state: 'pending', raw: { demo: true } };
    return { state: 'code_received', code: '482901', raw: { demo: true, receivedAfterMs: Date.now() - timestamp } };
  }

  async cancel(): Promise<void> {}
  async finish(): Promise<void> {}
}
