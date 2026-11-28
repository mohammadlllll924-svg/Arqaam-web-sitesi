export type Role = 'user' | 'admin';
export type OrderStatus = 'pending' | 'code_received' | 'finished' | 'cancelled' | 'expired' | 'failed';
export type PaymentStatus = 'pending' | 'paid' | 'failed';

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  balance: number;
  createdAt: string;
}

export interface Order {
  id: string;
  userId: string;
  provider: string;
  providerOrderId?: string;
  service: string;
  country: string;
  operator?: string;
  phone?: string;
  otpCode?: string;
  status: OrderStatus;
  price: number;
  expiresAt: string;
  refundedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  provider: string;
  providerPaymentId?: string;
  idempotencyKey: string;
  createdAt: string;
  settledAt?: string;
}

export interface AppSettings {
  activeProvider: string;
  markupPercent: number;
  orderTimeoutMinutes: number;
  currency: string;
  demoMode: boolean;
}

export interface ProviderPurchase {
  providerOrderId: string;
  phone: string;
  raw?: unknown;
}

export interface ProviderStatus {
  state: 'pending' | 'code_received' | 'finished' | 'cancelled' | 'expired' | 'failed';
  code?: string;
  raw?: unknown;
}

export interface SmsProvider {
  readonly name: string;
  purchase(input: { service: string; country: string; operator?: string }): Promise<ProviderPurchase>;
  status(providerOrderId: string): Promise<ProviderStatus>;
  cancel(providerOrderId: string): Promise<void>;
  finish(providerOrderId: string): Promise<void>;
}
