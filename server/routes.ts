import { randomUUID } from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { requireAuth, requireRole, setSession, signToken, safeUser, verifyPassword, type AuthRequest } from './auth.js';
import { createShopierForm, paymentStatusIsSuccess, shopierEnabled, verifyShopierCallback } from './shopier.js';
import { providerByName, providerOptions } from './providers/index.js';
import type { Order } from './types.js';
import * as store from './store.js';

const countries = [
  { code: 'tr', name: 'تركيا', flag: 'TR', basePrice: 16, availability: 94 },
  { code: 'us', name: 'الولايات المتحدة', flag: 'US', basePrice: 22, availability: 88 },
  { code: 'gb', name: 'المملكة المتحدة', flag: 'GB', basePrice: 24, availability: 82 },
  { code: 'de', name: 'ألمانيا', flag: 'DE', basePrice: 26, availability: 78 },
  { code: 'fr', name: 'فرنسا', flag: 'FR', basePrice: 25, availability: 75 },
  { code: 'id', name: 'إندونيسيا', flag: 'ID', basePrice: 12, availability: 90 }
];

const registerSchema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().email().max(160), password: z.string().min(8).max(120) });
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const orderSchema = z.object({ service: z.string().trim().min(2).max(40).default('verification'), country: z.string().trim().min(2).max(40), operator: z.string().trim().max(40).optional() });
const topupSchema = z.object({ amount: z.coerce.number().min(10).max(5000) });

function publicUser(user: Awaited<ReturnType<typeof store.findUserById>>) {
  return user ? safeUser(user) : null;
}

function pageHtml(title: string, message: string, ok: boolean) {
  const color = ok ? '#8ff0c6' : '#ff9e9e';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;background:#0b1220;color:#f4f7fb;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh}.card{max-width:520px;margin:24px;padding:32px;border:1px solid #243652;border-radius:24px;background:#111c31;box-shadow:0 20px 60px #0005}h1{color:${color}}a{color:#9f8cff}</style></head><body><main class="card"><h1>${title}</h1><p>${message}</p><a href="/">العودة إلى المنصة</a></main></body></html>`;
}

function serializeError(error: unknown) {
  return error instanceof Error ? error.message : 'حدث خطأ غير متوقع';
}

async function refreshOrder(order: Order) {
  if (!order.providerOrderId || ['finished', 'cancelled', 'expired', 'failed'].includes(order.status)) return order;
  if (new Date(order.expiresAt).getTime() <= Date.now()) {
    try { await providerByName(order.provider).cancel(order.providerOrderId); } catch { /* best effort */ }
    await store.updateOrder(order.id, { status: 'expired' });
    await store.refundOrder(order.id);
    return (await store.getOrder(order.id)) as Order;
  }
  try {
    const status = await providerByName(order.provider).status(order.providerOrderId);
    if (status.state === 'code_received') {
      await store.updateOrder(order.id, { status: 'code_received', otpCode: status.code });
      try { await providerByName(order.provider).finish(order.providerOrderId); } catch { /* best effort */ }
    } else if (status.state === 'cancelled' || status.state === 'expired' || status.state === 'failed') {
      await store.updateOrder(order.id, { status: status.state });
      await store.refundOrder(order.id);
    } else if (status.state === 'finished') {
      await store.updateOrder(order.id, { status: 'finished' });
    }
  } catch {
    // Provider outages do not immediately refund an otherwise live order.
  }
  return (await store.getOrder(order.id)) as Order;
}

export function registerRoutes(app: Express) {
  app.get('/_app/health', (_req, res) => res.status(200).json({ ok: true, service: 'otpmarket', time: new Date().toISOString() }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, memoryStore: store.isMemoryStore(), activeProvider: config.activeProvider }));

  app.get('/api/catalog', async (_req, res, next) => {
    try {
      const settings = await store.getSettings();
      res.json({ currency: settings.currency, activeProvider: settings.activeProvider, providerOptions, demoMode: settings.demoMode, countries: countries.map((item) => ({ ...item, price: Number((item.basePrice * (1 + settings.markupPercent / 100)).toFixed(2)) })) });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const input = registerSchema.parse(req.body);
      if (await store.findUserByEmail(input.email)) return res.status(409).json({ error: 'البريد مستخدم بالفعل' });
      const user = await store.createUser(input);
      const token = signToken(user);
      setSession(res, token);
      res.status(201).json({ token, user: safeUser(user) });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      const user = await store.findUserByEmail(input.email);
      if (!user || !(await verifyPassword(input.password, user.passwordHash))) return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
      const token = signToken(user);
      setSession(res, token);
      res.json({ token, user: safeUser(user) });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/logout', (_req, res) => { res.clearCookie('otp_market_session', { path: '/' }); res.json({ ok: true }); });
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => res.json({ user: publicUser(await store.findUserById(req.user!.id)) }));

  app.get('/api/wallet', requireAuth, async (req: AuthRequest, res, next) => {
    try { const user = await store.findUserById(req.user!.id); res.json({ balance: user?.balance || 0, currency: (await store.getSettings()).currency }); } catch (error) { next(error); }
  });

  app.post('/api/payments/top-up', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const { amount } = topupSchema.parse(req.body);
      const payment = await store.createPayment({ id: randomUUID(), userId: req.user!.id, amount, currency: 'TRY', provider: 'shopier', idempotencyKey: `topup:${req.user!.id}:${randomUUID()}`, status: 'pending' });
      const user = await store.findUserById(req.user!.id);
      if (!shopierEnabled() && (await store.getSettings()).demoMode) {
        const settled = await store.settlePayment(payment.id, `demo-${payment.id.slice(0, 8)}`);
        return res.json({ mode: 'demo', payment: settled.payment, message: 'تمت إضافة الرصيد في وضع العرض التجريبي' });
      }
      if (!shopierEnabled()) return res.status(503).json({ error: 'Shopier غير مهيأ بعد. أضف SHOPIER_API_KEY وSHOPIER_API_SECRET.' });
      const form = createShopierForm({ paymentId: payment.id, amount, email: user?.email || '', name: user?.name || 'Customer' });
      res.json({ mode: 'shopier', payment, form });
    } catch (error) { next(error); }
  });

  app.get('/api/payments/:id', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const payment = await store.getPayment(String(req.params.id));
      if (!payment || (payment.userId !== req.user!.id && req.user!.role !== 'admin')) return res.status(404).json({ error: 'عملية الدفع غير موجودة' });
      res.json({ payment });
    } catch (error) { next(error); }
  });

  app.post('/api/payments/shopier/callback', async (req, res, next) => {
    try {
      const data = req.body as Record<string, unknown>;
      if (!verifyShopierCallback(data)) return res.status(400).send(pageHtml('تعذر التحقق من الدفع', 'التوقيع المرسل من Shopier غير صالح.', false));
      const payment = await store.getPayment(String(data.platform_order_id));
      if (!payment) return res.status(404).send(pageHtml('عملية غير معروفة', 'لم نعثر على عملية الشحن المطلوبة.', false));
      if (paymentStatusIsSuccess(data)) {
        await store.settlePayment(payment.id, String(data.payment_id || ''));
        return res.redirect(`/payment/success?payment=${encodeURIComponent(payment.id)}`);
      }
      return res.redirect(`/payment/failure?payment=${encodeURIComponent(payment.id)}`);
    } catch (error) { next(error); }
  });

  app.get('/api/orders', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const orders = await store.listOrders(req.user!.id);
      const refreshed = await Promise.all(orders.slice(0, 30).map(refreshOrder));
      res.json({ orders: refreshed });
    } catch (error) { next(error); }
  });

  app.post('/api/orders', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const input = orderSchema.parse(req.body);
      const settings = await store.getSettings();
      const service = input.service.toLowerCase();
      if (!settings.demoMode && !config.allowedServices.includes(service)) return res.status(400).json({ error: 'هذه الخدمة غير مفعلة في إعدادات الامتثال' });
      if (settings.demoMode && !config.allowedServices.includes(service)) return res.status(400).json({ error: `الخدمات المتاحة للعرض: ${config.allowedServices.join('، ')}` });
      const country = countries.find((item) => item.code === input.country);
      if (!country) return res.status(400).json({ error: 'الدولة غير مدعومة في الكتالوج الحالي' });
      const price = Number((country.basePrice * (1 + settings.markupPercent / 100)).toFixed(2));
      await store.changeBalance(req.user!.id, -price, 'order_hold', `حجز رقم ${country.name}`);
      const providerName = settings.activeProvider || config.activeProvider;
      try {
        const purchase = await providerByName(providerName).purchase(input);
        const expiresAt = new Date(Date.now() + settings.orderTimeoutMinutes * 60_000).toISOString();
        const order = await store.createOrder({ userId: req.user!.id, provider: providerName, providerOrderId: purchase.providerOrderId, service, country: country.code, operator: input.operator, phone: purchase.phone, status: 'pending', price, expiresAt });
        res.status(201).json({ order, balance: (await store.findUserById(req.user!.id))?.balance || 0 });
      } catch (providerError) {
        await store.changeBalance(req.user!.id, price, 'refund', 'استرداد فوري لفشل حجز المزود', `failed-purchase:${req.user!.id}:${Date.now()}`);
        throw providerError;
      }
    } catch (error) { next(error); }
  });

  app.get('/api/orders/:id', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const order = await store.getOrder(String(req.params.id));
      if (!order || (order.userId !== req.user!.id && req.user!.role !== 'admin')) return res.status(404).json({ error: 'الطلب غير موجود' });
      res.json({ order: await refreshOrder(order) });
    } catch (error) { next(error); }
  });

  app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthRequest, res, next) => {
    try {
      const order = await store.getOrder(String(req.params.id));
      if (!order || order.userId !== req.user!.id) return res.status(404).json({ error: 'الطلب غير موجود' });
      if (order.status !== 'pending') return res.status(400).json({ error: 'لا يمكن إلغاء هذا الطلب بعد وصول الكود أو إغلاقه' });
      if (order.providerOrderId) { try { await providerByName(order.provider).cancel(order.providerOrderId); } catch { /* best effort */ } }
      await store.updateOrder(order.id, { status: 'cancelled' });
      await store.refundOrder(order.id);
      res.json({ order: await store.getOrder(order.id), balance: (await store.findUserById(req.user!.id))?.balance || 0 });
    } catch (error) { next(error); }
  });

  app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (_req, res, next) => { try { res.json({ stats: await store.stats(), providers: providerOptions }); } catch (error) { next(error); } });
  app.get('/api/admin/settings', requireAuth, requireRole('admin'), async (_req, res, next) => { try { res.json({ settings: await store.getSettings(), providers: providerOptions }); } catch (error) { next(error); } });
  app.put('/api/admin/settings', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const patch = z.object({ activeProvider: z.enum(['mock', '5sim', 'herosms', 'smspool']).optional(), markupPercent: z.coerce.number().min(0).max(300).optional(), orderTimeoutMinutes: z.coerce.number().min(1).max(120).optional(), demoMode: z.boolean().optional() }).parse(req.body);
      res.json({ settings: await store.updateSettings(patch) });
    } catch (error) { next(error); }
  });
  app.get('/api/admin/orders', requireAuth, requireRole('admin'), async (_req, res, next) => { try { res.json({ orders: await store.listOrders() }); } catch (error) { next(error); } });
  app.get('/api/admin/payments', requireAuth, requireRole('admin'), async (_req, res, next) => { try { res.json({ payments: await store.listPayments() }); } catch (error) { next(error); } });
  app.get('/api/admin/users', requireAuth, requireRole('admin'), async (_req, res, next) => { try { res.json({ users: (await store.listUsers()).map(safeUser) }); } catch (error) { next(error); } });
  app.patch('/api/admin/users/:id/balance', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const input = z.object({ amount: z.coerce.number().min(-10000).max(10000), note: z.string().trim().min(2).max(200) }).parse(req.body);
      const userId = String(req.params.id);
      const balance = await store.changeBalance(userId, input.amount, 'admin_adjustment', input.note, `admin:${userId}:${randomUUID()}`);
      res.json({ balance });
    } catch (error) { next(error); }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = serializeError(error);
    if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues[0]?.message || 'بيانات غير صالحة' });
    console.error(error);
    return res.status(500).json({ error: message });
  });
}
