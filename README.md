# سِمّاك — منصة رصيد ورسائل SMS

منصة Full-Stack عربية RTL لحجز أرقام استقبال SMS في بيئة مصرح بها، مراقبة حالة الطلب وإظهار الكود، إدارة رصيد، وتكامل Shopier. المشروع يستخدم Node.js + Express + React/Vite + PostgreSQL، مع طبقة مزودين قابلة للتبديل ووضع Mock/Sandbox محلي.

> **نطاق الاستخدام:** هذا المشروع عام لخدمات الاختبار والتحقق التي يسمح بها مزود الرقم وصاحب الخدمة والقانون. لا يضم تدفقاً لتجاوز سياسات تطبيق بعينه أو إنشاء حسابات غير موثقة. القيمة الافتراضية `ALLOWED_SMS_SERVICES=verification,testing` مقصودة للمعاينة؛ عدّلها فقط لخدمات تملك تصريحاً واضحاً لاستخدامها.

## المزايا

يحتوي المشروع على واجهة عربية RTL متجاوبة، تسجيل/دخول JWT مع bcrypt، محفظة وسجل حركات، حجز رقم ومتابعة polling، استرداد تلقائي مرة واحدة عند الإلغاء أو انتهاء المهلة، لوحة أدمن، وتكامل Shopier server-side مع توقيع HMAC وIdempotency.

طبقة `SmsProvider` في `server/providers/` تدعم `mock` و`5sim` و`herosms` و`smspool`. الوضع الافتراضي Mock ولا يستهلك رصيد مزود خارجي. كل موصل حقيقي يقرأ مفتاحه من البيئة ولا يرسله إلى المتصفح.

## المتطلبات

- Node.js 22 أو أحدث.
- pnpm 11.25.0 كما هو مثبت في `package.json`.
- PostgreSQL في الإنتاج. عند غياب `DATABASE_URL` يعمل التطبيق بذاكرة Mock صريحة للمعاينة فقط.

## التشغيل المحلي

```bash
cp .env.example .env
pnpm install
pnpm dev
```

افتح `http://localhost:3000`. إذا تركت `DATABASE_URL` فارغاً و`DEMO_MODE=true`، يمكنك إنشاء حساب وشحن رصيد تجريبي واختبار حجز Mock؛ الكود التجريبي يظهر بعد ثوانٍ قليلة. للإنتاج لا تعتمد على الذاكرة، واضبط PostgreSQL ثم شغّل:

```bash
pnpm db:migrate
pnpm build
pnpm start
```

## متغيرات البيئة

المثال الكامل موجود في [`.env.example`](./.env.example). أهم المتغيرات هي:

| المتغير | الغرض |
| --- | --- |
| `DATABASE_URL` | DSN قاعدة PostgreSQL، ويُضبط من Render PostgreSQL في الإنتاج. |
| `PORT` | منفذ HTTP؛ Render يحقن قيمته، والافتراضي 3000. |
| `JWT_SECRET` | سر توقيع JWT طويل وعشوائي. |
| `SHOPIER_API_KEY` | مفتاح Shopier server-side. |
| `SHOPIER_API_SECRET` | سر Shopier server-side لتوقيع HMAC. |
| `FIVESIM_API_KEY` | مفتاح 5SIM، اختياري عند عدم تفعيل 5SIM. |
| `HEROSMS_API_KEY` | مفتاح HeroSMS، اختياري عند عدم تفعيل HeroSMS. |
| `SMSPOOL_API_KEY` | مفتاح SMSPool، اختياري عند عدم تفعيل SMSPool. |
| `ACTIVE_SMS_PROVIDER` | `mock` أو `5sim` أو `herosms` أو `smspool`. |
| `ALLOWED_SMS_SERVICES` | قائمة خدمات مصرح بها مفصولة بفواصل؛ الافتراضي `verification,testing`. |
| `DEFAULT_MARKUP_PERCENT` | هامش الربح الافتراضي قبل تعديل الأدمن. |
| `ORDER_TIMEOUT_MINUTES` | مهلة الطلب قبل الإلغاء والاسترداد التلقائي. |
| `DEMO_MODE` | `true` يفعّل Mock وشحن العرض عند غياب Shopier؛ استخدم `false` للإنتاج. |
| `ADMIN_EMAIL` و`ADMIN_PASSWORD` | ينشئان أول حساب أدمن عند بدء التطبيق إذا لم يكن موجوداً. غيّر كلمة المرور فوراً. |

لا تضع قيماً حقيقية في Git. `.gitignore` يستبعد `.env` و`node_modules` وملفات البناء، بينما `.env.example` يبقى قابلاً للمشاركة.

## Shopier

عند توفر `SHOPIER_API_KEY` و`SHOPIER_API_SECRET` و`APP_URL`، ينشئ المسار `POST /api/payments/top-up` نموذجاً server-side إلى Shopier. بعد الدفع، يرسل Shopier callback إلى:

```text
https://YOUR-RENDER-SERVICE.onrender.com/api/payments/shopier/callback
```

ضع هذا الرابط في لوحة Shopier، أو عيّن `SHOPIER_CALLBACK_URL` صراحةً. لا يُضاف الرصيد إلا بعد التحقق من التوقيع، وبحالة `success`، وبعد التأكد أن العملية لم تُسوَّ سابقاً. تعاد النتيجة إلى `/payment/success` أو `/payment/failure`.

مصادر التكامل: [Shopier Developer Portal](https://developer.shopier.com/)، ومرجع SDK الذي يوضح توقيع الطلب/الرد في [مستودع Shopier](https://github.com/erkineren/shopier).

## مزودو SMS

- **5SIM:** مسارات الحجز والحالة والإلغاء والإتمام تحت `FIVESIM_API_BASE`، والافتراضي `https://5sim.net/v1`، مع `Authorization: Bearer`.
- **HeroSMS:** REST API تحت `HEROSMS_API_BASE`، والافتراضي `https://hero-sms.com/api/v1`، مع `Authorization: ApiKey`.
- **SMSPool:** يستخدم واجهة `stubs/handler_api` المتوافقة مع SMS-Activate/HeroSMS، مع `action=getNumber|getStatus|setStatus`.
- **Mock:** لا يتصل بالإنترنت ويعيد رقماً تجريبياً وكوداً ثابتاً بعد تأخير قصير.

تأكد دائماً من شروط الاستخدام ومعدلات الطلب والبلدان والخدمات المسموحة في حساب مزودك قبل تفعيل موصل حقيقي.

## النشر على GitHub

```bash
git init
git add .
git commit -m "feat: deploy Arqaam SMS wallet platform"
git branch -M main
git remote add origin https://github.com/mohammadlllll924-svg/Arqaam-web-sitesi.git
git push -u origin main
```

يجب أن يحتوي المستودع على `package.json` و`pnpm-lock.yaml` و`Dockerfile` و`render.yaml` و`.env.example`، وألا يحتوي على `.env` أو مفاتيح API.

## النشر على Render

### الخيار الموصى به: Render Blueprint

ملف [`render.yaml`](./render.yaml) ينشئ خدمة Docker باسم `arqaam-web-sitesi` وقاعدة PostgreSQL باسم `arqaam-web-sitesi-db`. من لوحة Render اختر **New → Blueprint**، ثم اختر مستودع GitHub، وسيقرأ Render هذا الملف تلقائياً.

سيطلب Render القيم التي تحمل `sync: false`. أدخلها من لوحة Render فقط، ولا تضعها في GitHub. ابدأ بالقيم التالية:

- `ADMIN_EMAIL` و`ADMIN_PASSWORD`
- `APP_URL=https://arqaam-web-sitesi.onrender.com`
- `SHOPIER_CALLBACK_URL=https://arqaam-web-sitesi.onrender.com/api/payments/shopier/callback`
- مفاتيح Shopier عند تفعيل الدفع الحقيقي
- `FIVESIM_API_KEY` عند تفعيل مزود 5SIM

يبقى `ACTIVE_SMS_PROVIDER=mock` أثناء اختبار الموقع. بعد نجاح قاعدة البيانات والدفع، غيّره إلى `5sim` فقط مع وجود مفتاح 5SIM صالح.

### الإعداد اليدوي: Docker Web Service

أنشئ PostgreSQL من Render، ثم أنشئ Web Service من مستودع GitHub واختر Docker. Render سيستخدم `Dockerfile`، ثم أضف المتغيرات من `.env.example` كـ Secret Environment Variables. اربط `DATABASE_URL` بقاعدة PostgreSQL، واضبط `NODE_ENV=production` و`DEMO_MODE=false`.

Health Check Path:

```text
/_app/health
```

### الخيار البديل: Node Web Service

- **Build Command:** `corepack enable && corepack prepare pnpm@11.25.0 --activate && pnpm install --frozen-lockfile && pnpm build`
- **Start Command:** `pnpm start`
- **Health Check Path:** `/_app/health`
- **Environment:** Node 22، و`PORT` يترك لـ Render.

يهيئ التطبيق الجداول تلقائياً عند الإقلاع. ويمكن تنفيذ migration يدوياً عند الحاجة عبر Shell أو Job:

```bash
pnpm db:migrate
```

ثم اختبر `https://YOUR-SERVICE.onrender.com/_app/health` قبل تفعيل مزود حقيقي.

### تشخيص فشل اتصال PostgreSQL

إذا ظهر في سجلات Render خطأ مثل `ENOTFOUND`، فالمشكلة في قيمة `DATABASE_URL` أو في قاعدة البيانات المرتبطة، وليست في Docker. افتح قاعدة PostgreSQL في Render وانسخ **Internal Database URL** كاملاً إلى متغير `DATABASE_URL` في نفس خدمة الويب. لا تستخدم عنواناً مختصراً أو عنواناً منتهيًا باسم مضيف غير موجود، ولا تضع الرابط في GitHub.

بعد حفظ المتغير، نفّذ **Deploy latest commit**. يجب أن يظهر في السجل `otpmarket listening` ثم ينجح المسار `/_app/health`. في Blueprint جديد، اترك `DATABASE_URL` المرتبط بـ `fromDatabase` كما هو؛ في خدمة موجودة، حدّث المتغير يدوياً من صفحة Environment.

## مسارات API المهمة

`GET /api/catalog` للكتالوج، `POST /api/auth/register` و`POST /api/auth/login` للمصادقة، `POST /api/orders` للحجز، `GET /api/orders/:id` للمتابعة، `POST /api/orders/:id/cancel` للإلغاء والاسترداد، `POST /api/payments/top-up` لإنشاء شحن، و`POST /api/payments/shopier/callback` لاستقبال Shopier. لوحة الأدمن تحت `/api/admin/*` وتتطلب دور `admin`.

## فحوصات المشروع

```bash
pnpm typecheck
pnpm build
```

مسار الصحة لا يحتاج مصادقة، والواجهة تخدم من نفس Express في الإنتاج. ملفات `plan.md` و`TODO.md` تحتفظان بقرارات المعمارية ومتطلبات التسليم.
