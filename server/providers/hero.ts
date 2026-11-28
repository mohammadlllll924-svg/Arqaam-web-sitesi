import { config } from '../config.js';
import type { ProviderPurchase, ProviderStatus, SmsProvider } from '../types.js';

export class HeroSmsProvider implements SmsProvider {
  readonly name = 'herosms';
  private readonly base = config.providers.heroBase.replace(/\/$/, '');

  private async request(path: string, init: RequestInit = {}) {
    if (!config.providers.heroKey) throw new Error('HEROSMS_API_KEY غير مضبوط');
    const response = await fetch(`${this.base}${path}`, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `ApiKey ${config.providers.heroKey}`, ...(init.headers || {}) } });
    const text = await response.text();
    let body: any;
    try { body = JSON.parse(text); } catch { body = { message: text }; }
    if (!response.ok) throw new Error(body?.message || `HeroSMS HTTP ${response.status}`);
    return body;
  }

  async purchase(input: { service: string; country: string }): Promise<ProviderPurchase> {
    const data = await this.request('/activations', { method: 'POST', body: JSON.stringify({ service: input.service, country: input.country, verificationType: 'sms' }) });
    const id = data.activationId ?? data.id ?? data.activation?.id;
    const phone = data.phoneNumber ?? data.phone ?? data.activation?.phoneNumber;
    if (!id || !phone) throw new Error('استجابة HeroSMS لا تحتوي معرّفاً ورقماً');
    return { providerOrderId: String(id), phone: String(phone), raw: data };
  }

  async status(providerOrderId: string): Promise<ProviderStatus> {
    const data = await this.request(`/activations/${encodeURIComponent(providerOrderId)}`);
    const code = data.code ?? data.smsCode ?? data.activation?.code ?? data.sms?.[0]?.code;
    const status = String(data.status ?? data.state ?? '').toLowerCase();
    if (code || ['success', 'completed', 'received', 'finished'].some((value) => status.includes(value))) return { state: 'code_received', code: code ? String(code) : undefined, raw: data };
    if (status.includes('cancel')) return { state: 'cancelled', raw: data };
    if (status.includes('expire')) return { state: 'expired', raw: data };
    if (status.includes('fail')) return { state: 'failed', raw: data };
    return { state: 'pending', raw: data };
  }

  async cancel(providerOrderId: string) { await this.request(`/activations/${encodeURIComponent(providerOrderId)}`, { method: 'DELETE' }); }
  async finish(providerOrderId: string) { await this.request(`/activations/${encodeURIComponent(providerOrderId)}/finish`, { method: 'POST' }); }
}
