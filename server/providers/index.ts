import { config } from '../config.js';
import type { SmsProvider } from '../types.js';
import { FiveSimProvider } from './fivesim.js';
import { HeroSmsProvider } from './hero.js';
import { MockProvider } from './mock.js';
import { SmsPoolProvider } from './smspool.js';

export function providerByName(name: string): SmsProvider {
  switch (name.toLowerCase()) {
    case '5sim': return new FiveSimProvider();
    case 'herosms': return new HeroSmsProvider();
    case 'smspool': return new SmsPoolProvider();
    default: return new MockProvider();
  }
}

export function configuredProvider() {
  return config.activeProvider || 'mock';
}

export const providerOptions = [
  { id: 'mock', label: 'Mock / Sandbox', ready: true },
  { id: '5sim', label: '5SIM', ready: Boolean(config.providers.fivesimKey) },
  { id: 'herosms', label: 'HeroSMS', ready: Boolean(config.providers.heroKey) },
  { id: 'smspool', label: 'SMSPool', ready: Boolean(config.providers.smspoolKey) }
];
