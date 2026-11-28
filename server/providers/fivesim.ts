import { config } from '../config.js';
import type { ProviderPurchase, ProviderStatus, SmsProvider } from '../types.js';

export class FiveSimProvider implements SmsProvider {
  readonly name = '5sim';
  private readonly base = config.providers.fivesimBase.replace(/\/$/, '');

  private async request(path: string, init: RequestInit = {}) {
    if (!config.providers.fivesimKey) throw new Error('FIVESIM_API_KEY غير مضبوط');
    const response = await fetch(`${this.base}${path}`, { ...init, headers: { Accept: 'application/json', Authorization: `Bearer ${config.providers.fivesimKey}`, ...(init.headers || {}) } });
    const text = await response.text();
    let body: any;
    try { body = JSON.parse(text); } catch { body = { message: text }; }
    if (!response.ok) throw new Error(body?.message || `5SIM HTTP ${response.status}`);
    return body;
  }

  async purchase(input: { service: string; country: string; operator?: string }): Promise<ProviderPurchase> {
    const country = encodeURIComponent(input.country);
    const operator = encodeURIComponent(input.operator || 'any');
    const service = encodeURIComponent(input.service);
    const data = await this.request(`/user/buy/activation/${country}/${operator}/${service}`);
    return { providerOrderId: String(data.id), phone: String(data.phone || data.number || ''), raw: data };
  }

  async status(providerOrderId: string): Promise<ProviderStatus> {
    const data = await this.request(`/user/check/${encodeURIComponent(providerOrderId)}`);
    const code = data.sms?.[0]?.code || data.code;
    const status = String(data.status || '').toLowerCase();
    if (code || status.includes('ok') || status.includes('received')) return { state: 'code_received', code: code ? String(code) : undefined, raw: data };
    if (status.includes('cancel')) return { state: 'cancelled', raw: data };
    if (status.includes('finish')) return { state: 'finished', raw: data };
    if (status.includes('expire')) return { state: 'expired', raw: data };
    return { state: 'pending', raw: data };
  }

  async cancel(providerOrderId: string) { await this.request(`/user/cancel/${encodeURIComponent(providerOrderId)}`); }
  async finish(providerOrderId: string) { await this.request(`/user/finish/${encodeURIComponent(providerOrderId)}`); }
}
