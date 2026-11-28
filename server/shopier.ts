import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

export interface ShopierForm {
  action: string;
  fields: Record<string, string>;
}

export function shopierEnabled() {
  return Boolean(config.shopier.apiKey && config.shopier.apiSecret);
}

function signatureFor(value: string) {
  return createHmac('sha256', config.shopier.apiSecret).update(value).digest('base64');
}

export function createShopierForm(input: { paymentId: string; amount: number; email: string; name: string }) : ShopierForm {
  if (!shopierEnabled()) throw new Error('بيانات Shopier غير مكتملة');
  const randomNr = String(Math.floor(100000 + Math.random() * 900000));
  const total = input.amount.toFixed(2);
  const currency = 'TRY';
  const callback = config.shopier.callbackUrl || `${config.appUrl}/api/payments/shopier/callback`;
  const fields: Record<string, string> = {
    API_key: config.shopier.apiKey,
    platform_order_id: input.paymentId,
    product_name: 'شحن رصيد منصة SMS',
    product_type: '2',
    total_order_value: total,
    currency,
    random_nr: randomNr,
    buyer_id_nr: input.paymentId,
    buyer_name: input.name,
    buyer_surname: 'مستخدم',
    buyer_email: input.email,
    buyer_phone: '',
    buyer_account_age: '0',
    billing_address: 'Online',
    billing_city: 'Istanbul',
    billing_country: 'Turkey',
    billing_postcode: '34000',
    shipping_address: 'Online',
    shipping_city: 'Istanbul',
    shipping_country: 'Turkey',
    shipping_postcode: '34000',
    website_index: '1',
    platform: '1',
    callback
  };
  fields.signature = signatureFor(`${randomNr}${input.paymentId}${total}${currency}`);
  return { action: config.shopier.paymentUrl, fields };
}

export function verifyShopierCallback(data: Record<string, unknown>) {
  if (!shopierEnabled()) return false;
  const orderId = String(data.platform_order_id || '');
  const randomNr = String(data.random_nr || '');
  const signature = String(data.signature || '');
  if (!orderId || !randomNr || !signature) return false;
  const expected = Buffer.from(createHmac('sha256', config.shopier.apiSecret).update(`${randomNr}${orderId}`).digest());
  const received = Buffer.from(signature, 'base64');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function paymentStatusIsSuccess(data: Record<string, unknown>) {
  return String(data.status || '').toLowerCase() === 'success';
}
