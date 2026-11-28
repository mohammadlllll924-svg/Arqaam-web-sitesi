# خطة مشروع منصة رصيد ورسائل SMS

## النطاق والحدود

سننفذ منصة Full-Stack عربية RTL لبيع واختبار أرقام استقبال SMS لأغراض مشروعة، مع محفظة رصيد، تكامل Shopier، طبقة مزودين قابلة للتبديل، وMock افتراضي للمعاينة. لن نضمّن تدفقاً مخصصاً لتجاوز تحقق Telegram أو إنشاء حسابات غير موثقة؛ حقل الخدمة عام وقابل للضبط، ويجب استخدامه فقط مع خدمات يسمح بها المستخدم والمزود والقانون.

## المعمارية

- **الخادم:** Node.js 22 + Express + TypeScript، يخدم API والواجهة في نفس المنفذ.
- **الواجهة:** React + Vite + TypeScript، CSS مخصص بدون اعتماد على شبكة خارجية، RTL responsive mobile-first.
- **البيانات:** PostgreSQL عبر `DATABASE_URL` ومتوافق مع Render. توجد ذاكرة Mock صريحة للمعاينة عندما لا يكون DSN متاحاً؛ الإنتاج يتطلب PostgreSQL.
- **المصادقة:** JWT في `Authorization: Bearer` مع HttpOnly cookie مساعدة، كلمات المرور عبر bcryptjs، وأدوار `user` و`admin`.
- **التكاملات:** واجهة `SmsProvider` موحدة مع Mock و5SIM وHeroSMS وSMSPool. كل مفاتيح المزودين والدفع تُقرأ من البيئة فقط.
- **الدفع:** توليد نموذج Shopier server-side، توقيع HMAC-SHA256، callback يتحقق من `random_nr + platform_order_id` ويطبق Idempotency قبل إضافة الرصيد.

## شكل البيانات

الجداول الرئيسية: `users`, `wallet_transactions`, `sms_provider_settings`, `sms_orders`, `payment_transactions`. كل عملية رصيد مرتبطة بسبب ومصدر، وكل طلب يحتفظ بالمزود المستخدم، رقم الطلب الخارجي، الرقم، الكود المستلم، الحالة، السعر والمهلات. الفهارس تغطي البريد، المستخدم، الحالة، ومعرف العملية الخارجية.

## تجربة المستخدم

الصفحة الرئيسية تعرض قيمة واضحة: حجز رقم اختبار، مراقبة الحالة، وإظهار الكود عند وصوله. لوحة المستخدم تحتوي الرصيد، الدول والأسعار، الطلب النشط مع polling، سجل الطلبات، وشحن الرصيد. لوحة الإدارة تعرض إحصاءات، تبديل المزود، هامش الربح، الطلبات، المدفوعات، وتعديل الرصيد. كل الواجهات عربية مع رسائل خطأ مفهومة.

## الحركة البصرية والهوية

الخيارات الأولية:

1. **لوحة عمليات ليلية هادئة** (احتمال 0.04): كحلي عميق، أخضر نعناعي، بطاقات مراقبة، حركة خفيفة.
2. **سوق تقني مشرق** (احتمال 0.05): أبيض دافئ، بنفسجي، بطاقات منتجات كثيفة.
3. **محطة اتصالات صناعية** (احتمال 0.03): فحمي، برتقالي، خطوط حالة واضحة.

المختار: **لوحة عمليات ليلية هادئة**.

- **المبادئ:** وضوح الحالة قبل الزخرفة، تباين مرتفع، كثافة معلومات محسوبة، وواجهات لمس مريحة.
- **الألوان:** كحلي `#0b1220` للخلفية، أزرق ليلي `#111c31` للسطوح، نعناعي `#8ff0c6` للنجاح، بنفسجي `#9f8cff` للأفعال، وكهرماني `#f4b860` للتحذير.
- **التخطيط:** شريط تنقل أفقي على الهاتف مع بطاقات متداخلة؛ مساحة Hero غير متماثلة تجمع وعد المنتج ومؤشر صحة الخدمة، بدلاً من شبكة مركزية جامدة.
- **العناصر المميزة:** شارة حالة صغيرة مع نقطة نابضة، خط زمني للطلب، وشريط رصيد كبير مع حلقة تقدم.
- **التفاعل والحركة:** انتقالات 160–220ms، ظهور تدريجي للبطاقات، واهتزاز بصري محدود فقط عند وصول الكود أو الخطأ.
- **الخط:** `Tajawal` إن توفر، مع fallbacks عربية system؛ العناوين ثقيلة والبيانات الرقمية monospace خفيف.
- **الصوت:** مباشر ومطمئن؛ أمثلة: «راقب الطلب حتى يصل الكود» و«رصيدك جاهز للحجز التالي».
- **العلامة:** كلمة «سِمّاك» مع رمز موجة SMS داخل مربع مستدير؛ اللون المميز نعناعي متوهج.

## هيكل الملفات

```text
client/                 React UI, hooks, API client, styles
server/index.ts         Express bootstrap, Vite middleware, routes
server/auth.ts          JWT, bcrypt, auth middleware
server/db.ts            PostgreSQL pool + in-memory demo fallback
server/store.ts         CRUD and wallet/idempotency operations
server/providers/       Mock, 5SIM, HeroSMS, SMSPool, common service
server/shopier.ts       payment form/signature/verification
server/routes.ts        public, auth, wallet, orders, admin routes
server/migrations/      additive PostgreSQL schema
public/manus-routes.json page route manifest
Dockerfile              Render/container production build
README.md               setup, env, GitHub, Render, Shopier callback
```

## التشغيل والتسليم

يعمل Preview عبر `pnpm dev` على المنفذ 3000. يعمل الإنتاج عبر `pnpm build` ثم `pnpm start`، ويُعلن Dockerfile ومسار `/_app/health`. سيُحفظ `.env.example` فقط، ويُستبعد `.env` و`node_modules`. بعد الفحص، سيُضبط runtime command ويُنشأ checkpoint على `origin/main` دون تفعيل النشر العام تلقائياً.

## المصادر الفنية المستخدمة

- 5SIM API FAQ: https://5sim.net/faq/api-%E4%B8%AD%E6%96%87
- HeroSMS API: https://hero-sms.com/api
- SMSPool API guide: https://www.smspool.net/article/how-to-use-the-smspool-api-0dd6eadf4c
- Shopier Developer Portal: https://developer.shopier.com/
- Shopier PHP SDK reference for HMAC fields: https://github.com/erkineren/shopier
