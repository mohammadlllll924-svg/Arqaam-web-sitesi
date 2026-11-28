import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { hasPostgres } from './config.js';
import { query } from './db.js';
import type { AppSettings, Order, OrderStatus, Payment, PaymentStatus, Role, User } from './types.js';

const now = () => new Date().toISOString();
const asNumber = (value: unknown) => Number(value || 0);

const memory = {
  users: [] as User[],
  walletTransactions: [] as { id: string; userId: string; amount: number; type: string; note: string; reference?: string; createdAt: string }[],
  orders: [] as Order[],
  payments: [] as Payment[],
  settings: {
    activeProvider: process.env.ACTIVE_SMS_PROVIDER || 'mock',
    markupPercent: Number(process.env.DEFAULT_MARKUP_PERCENT || 35),
    orderTimeoutMinutes: Number(process.env.ORDER_TIMEOUT_MINUTES || 10),
    currency: 'TRY',
    demoMode: process.env.DEMO_MODE !== 'false'
  } as AppSettings
};

export const isMemoryStore = () => !hasPostgres();

function mapUser(row: any): User {
  return { id: row.id, email: row.email, name: row.name, passwordHash: row.password_hash, role: row.role, balance: asNumber(row.balance), createdAt: new Date(row.created_at).toISOString() };
}
function mapOrder(row: any): Order {
  return { id: row.id, userId: row.user_id, provider: row.provider, providerOrderId: row.provider_order_id || undefined, service: row.service, country: row.country, operator: row.operator || undefined, phone: row.phone || undefined, otpCode: row.otp_code || undefined, status: row.status, price: asNumber(row.price), expiresAt: new Date(row.expires_at).toISOString(), refundedAt: row.refunded_at ? new Date(row.refunded_at).toISOString() : undefined, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() };
}
function mapPayment(row: any): Payment {
  return { id: row.id, userId: row.user_id, amount: asNumber(row.amount), currency: row.currency, status: row.status, provider: row.provider, providerPaymentId: row.provider_payment_id || undefined, idempotencyKey: row.idempotency_key, createdAt: new Date(row.created_at).toISOString(), settledAt: row.settled_at ? new Date(row.settled_at).toISOString() : undefined };
}

export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  const existing = await findUserByEmail(email);
  if (existing) return;
  await createUser({ email, name: 'مدير المنصة', password, role: 'admin' });
}

export async function createUser(input: { email: string; name: string; password: string; role?: Role }): Promise<User> {
  const id = randomUUID();
  const passwordHash = await bcrypt.hash(input.password, 12);
  const createdAt = now();
  if (hasPostgres()) {
    const result = await query(`INSERT INTO users (id,email,name,password_hash,role) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [id, input.email.toLowerCase(), input.name, passwordHash, input.role || 'user']);
    return mapUser(result.rows[0]);
  }
  const user: User = { id, email: input.email.toLowerCase(), name: input.name, passwordHash, role: input.role || 'user', balance: 0, createdAt };
  memory.users.push(user);
  return user;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM users WHERE email=$1 LIMIT 1`, [email.toLowerCase()]);
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }
  return memory.users.find((user) => user.email === email.toLowerCase()) || null;
}

export async function findUserById(id: string): Promise<User | null> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM users WHERE id=$1 LIMIT 1`, [id]);
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }
  return memory.users.find((user) => user.id === id) || null;
}

export async function listUsers(): Promise<User[]> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM users ORDER BY created_at DESC`);
    return result.rows.map(mapUser);
  }
  return [...memory.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function changeBalance(userId: string, amount: number, type: string, note: string, reference?: string) {
  if (!Number.isFinite(amount) || amount === 0) throw new Error('قيمة الرصيد غير صالحة');
  if (hasPostgres()) {
    if (reference) {
      const existing = await query(`SELECT id FROM wallet_transactions WHERE reference=$1 LIMIT 1`, [reference]);
      if (existing.rowCount) {
        const user = await findUserById(userId);
        return user?.balance ?? 0;
      }
    }
    const updated = await query<{ balance: string }>(`UPDATE users SET balance=balance+$1 WHERE id=$2 AND balance+$1 >= 0 RETURNING balance`, [amount, userId]);
    if (!updated.rowCount) throw new Error('الرصيد غير كافٍ أو المستخدم غير موجود');
    await query(`INSERT INTO wallet_transactions (id,user_id,amount,type,note,reference) VALUES ($1,$2,$3,$4,$5,$6)`, [randomUUID(), userId, amount, type, note, reference || null]);
    return asNumber(updated.rows[0].balance);
  }
  const user = memory.users.find((item) => item.id === userId);
  if (!user) throw new Error('المستخدم غير موجود');
  if (reference && memory.walletTransactions.some((item) => item.reference === reference)) return user.balance;
  if (user.balance + amount < 0) throw new Error('الرصيد غير كافٍ');
  user.balance = Number((user.balance + amount).toFixed(2));
  memory.walletTransactions.push({ id: randomUUID(), userId, amount, type, note, reference, createdAt: now() });
  return user.balance;
}

export async function getSettings(): Promise<AppSettings> {
  if (hasPostgres()) {
    const result = await query<{ key: string; value: any }>(`SELECT key,value FROM app_settings WHERE key = ANY($1)`, [['activeProvider', 'markupPercent', 'orderTimeoutMinutes', 'currency', 'demoMode']]);
    const values = Object.fromEntries(result.rows.map((row) => [row.key, row.value]));
    return {
      activeProvider: String(values.activeProvider ?? process.env.ACTIVE_SMS_PROVIDER ?? 'mock'),
      markupPercent: Number(values.markupPercent ?? process.env.DEFAULT_MARKUP_PERCENT ?? 35),
      orderTimeoutMinutes: Number(values.orderTimeoutMinutes ?? process.env.ORDER_TIMEOUT_MINUTES ?? 10),
      currency: String(values.currency ?? 'TRY'),
      demoMode: values.demoMode ?? process.env.DEMO_MODE !== 'false'
    };
  }
  return { ...memory.settings };
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  if (hasPostgres()) {
    for (const [key, value] of Object.entries(next)) {
      await query(`INSERT INTO app_settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW()`, [key, JSON.stringify(value)]);
    }
    return next;
  }
  memory.settings = next;
  return { ...memory.settings };
}

export async function createOrder(input: Omit<Order, 'id' | 'createdAt' | 'updatedAt' | 'refundedAt'>): Promise<Order> {
  const id = randomUUID();
  const createdAt = now();
  if (hasPostgres()) {
    const result = await query(`INSERT INTO sms_orders (id,user_id,provider,provider_order_id,service,country,operator,phone,otp_code,status,price,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, [id, input.userId, input.provider, input.providerOrderId || null, input.service, input.country, input.operator || null, input.phone || null, input.otpCode || null, input.status, input.price, input.expiresAt]);
    return mapOrder(result.rows[0]);
  }
  const order: Order = { ...input, id, createdAt, updatedAt: createdAt };
  memory.orders.unshift(order);
  return order;
}

export async function getOrder(id: string): Promise<Order | null> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM sms_orders WHERE id=$1 LIMIT 1`, [id]);
    return result.rows[0] ? mapOrder(result.rows[0]) : null;
  }
  return memory.orders.find((item) => item.id === id) || null;
}

export async function listOrders(userId?: string): Promise<Order[]> {
  if (hasPostgres()) {
    const result = userId ? await query(`SELECT * FROM sms_orders WHERE user_id=$1 ORDER BY created_at DESC`, [userId]) : await query(`SELECT * FROM sms_orders ORDER BY created_at DESC LIMIT 300`);
    return result.rows.map(mapOrder);
  }
  return memory.orders.filter((item) => !userId || item.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateOrder(id: string, patch: Partial<Pick<Order, 'status' | 'otpCode' | 'phone' | 'providerOrderId' | 'refundedAt'>>): Promise<Order | null> {
  const current = await getOrder(id);
  if (!current) return null;
  if (hasPostgres()) {
    const result = await query(`UPDATE sms_orders SET status=COALESCE($2,status), otp_code=COALESCE($3,otp_code), phone=COALESCE($4,phone), provider_order_id=COALESCE($5,provider_order_id), refunded_at=COALESCE($6,refunded_at), updated_at=NOW() WHERE id=$1 RETURNING *`, [id, patch.status || null, patch.otpCode || null, patch.phone || null, patch.providerOrderId || null, patch.refundedAt || null]);
    return result.rows[0] ? mapOrder(result.rows[0]) : null;
  }
  Object.assign(current, patch, { updatedAt: now() });
  return current;
}

export async function refundOrder(orderId: string): Promise<boolean> {
  const order = await getOrder(orderId);
  if (!order || order.refundedAt) return false;
  if (hasPostgres()) {
    const result = await query(`UPDATE sms_orders SET refunded_at=NOW(), status=CASE WHEN status IN ('pending','failed') THEN 'expired' ELSE status END, updated_at=NOW() WHERE id=$1 AND refunded_at IS NULL RETURNING *`, [orderId]);
    if (!result.rowCount) return false;
  } else {
    order.refundedAt = now();
    if (order.status === 'pending' || order.status === 'failed') order.status = 'expired';
    order.updatedAt = now();
  }
  await changeBalance(order.userId, order.price, 'refund', 'استرداد تلقائي لطلب منتهي أو ملغى', `refund:${orderId}`);
  return true;
}

export async function createPayment(input: Omit<Payment, 'createdAt' | 'settledAt' | 'status'> & { status?: PaymentStatus }): Promise<Payment> {
  const createdAt = now();
  if (hasPostgres()) {
    const result = await query(`INSERT INTO payment_transactions (id,user_id,amount,currency,status,provider,provider_payment_id,idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [input.id, input.userId, input.amount, input.currency, input.status || 'pending', input.provider, input.providerPaymentId || null, input.idempotencyKey]);
    return mapPayment(result.rows[0]);
  }
  const payment: Payment = { ...input, status: input.status || 'pending', createdAt };
  memory.payments.unshift(payment);
  return payment;
}

export async function getPayment(id: string): Promise<Payment | null> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM payment_transactions WHERE id=$1 LIMIT 1`, [id]);
    return result.rows[0] ? mapPayment(result.rows[0]) : null;
  }
  return memory.payments.find((item) => item.id === id) || null;
}

export async function listPayments(): Promise<Payment[]> {
  if (hasPostgres()) {
    const result = await query(`SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 300`);
    return result.rows.map(mapPayment);
  }
  return [...memory.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function settlePayment(paymentId: string, providerPaymentId?: string): Promise<{ payment: Payment; applied: boolean }> {
  const current = await getPayment(paymentId);
  if (!current) throw new Error('عملية الدفع غير موجودة');
  if (current.status === 'paid') return { payment: current, applied: false };
  if (hasPostgres()) {
    const result = await query(`UPDATE payment_transactions SET status='paid', provider_payment_id=COALESCE($2,provider_payment_id), settled_at=NOW() WHERE id=$1 AND status <> 'paid' RETURNING *`, [paymentId, providerPaymentId || null]);
    if (!result.rowCount) return { payment: (await getPayment(paymentId)) as Payment, applied: false };
    const payment = mapPayment(result.rows[0]);
    await changeBalance(payment.userId, payment.amount, 'topup', 'شحن رصيد عبر Shopier', `payment:${payment.id}`);
    return { payment, applied: true };
  }
  current.status = 'paid';
  current.providerPaymentId = providerPaymentId || current.providerPaymentId;
  current.settledAt = now();
  await changeBalance(current.userId, current.amount, 'topup', 'شحن رصيد عبر Shopier', `payment:${current.id}`);
  return { payment: current, applied: true };
}

export async function stats() {
  const [users, orders, payments] = await Promise.all([listUsers(), listOrders(), listPayments()]);
  return {
    users: users.length,
    orders: orders.length,
    activeOrders: orders.filter((item) => item.status === 'pending').length,
    paidPayments: payments.filter((item) => item.status === 'paid').length,
    volume: payments.filter((item) => item.status === 'paid').reduce((sum, item) => sum + item.amount, 0)
  };
}
