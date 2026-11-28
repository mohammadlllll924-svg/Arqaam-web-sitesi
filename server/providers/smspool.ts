import { config } from '../config.js';
import type { ProviderPurchase, ProviderStatus, SmsProvider } from '../types.js';

export class SmsPoolProvider implements SmsProvider {
  readonly name = 'smspool';
  private readonly endpoint = `${config.providers.smspoolBase.replace(/\/$/, '')}/stubs/handler_api`;

  private async call(params: Record<string, string>) {
    if (!config.providers.smspoolKey) throw new Error('SMSPOOL_API_KEY غير مضبوط');
    const body = new URLSearchParams({ ...params, api_key: config.providers.smspoolKey, key: config.providers.smspoolKey });
    const response = await fetch(this.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const text = await response.text();
    if (!response.ok) throw new Error(`SMSPool HTTP ${response.status}`);
    return text.trim();
  }

  async purchase(input: { service: string; country: string; operator?: string }): Promise<ProviderPurchase> {
    const result = await this.call({ action: 'getNumber', service: input.service, country: input.country, maxPrice: '0' });
    const parts = result.split(':');
    if (parts[0] !== 'ACCESS_NUMBER' || !parts[1] || !parts[2]) throw new Error(result || 'SMSPool لم يعثر على رقم');
    return { providerOrderId: parts[1], phone: parts.slice(2).join(':'), raw: result };
  }

  async status(providerOrderId: string): Promise<ProviderStatus> {
    const result = await this.call({ action: 'getStatus', id: providerOrderId });
    const parts = result.split(':');
    if (parts[0] === 'STATUS_OK') return { state: 'code_received', code: parts.slice(1).join(':'), raw: result };
    if (parts[0] === 'STATUS_CANCEL' || parts[0] === 'STATUS_CANCELLED') return { state: 'cancelled', raw: result };
    if (parts[0] === 'STATUS_FINISH') return { state: 'finished', raw: result };
    if (parts[0] === 'STATUS_WAIT_CODE' || parts[0] === 'STATUS_WAIT_RETRY') return { state: 'pending', raw: result };
    if (parts[0] === 'NO_ACTIVATION') return { state: 'expired', raw: result };
    return { state: 'failed', raw: result };
  }

  async cancel(providerOrderId: string) { await this.call({ action: 'setStatus', id: providerOrderId, status: '8' }); }
  async finish(providerOrderId: string) { await this.call({ action: 'setStatus', id: providerOrderId, status: '6' }); }
}
