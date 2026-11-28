import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'local-development-secret-change-me',
  activeProvider: (process.env.ACTIVE_SMS_PROVIDER || 'mock').toLowerCase(),
  allowedServices: (process.env.ALLOWED_SMS_SERVICES || 'verification,testing')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
  demoMode: process.env.DEMO_MODE !== 'false',
  markupPercent: Number(process.env.DEFAULT_MARKUP_PERCENT || 35),
  orderTimeoutMinutes: Number(process.env.ORDER_TIMEOUT_MINUTES || 10),
  shopier: {
    apiKey: process.env.SHOPIER_API_KEY || '',
    apiSecret: process.env.SHOPIER_API_SECRET || '',
    paymentUrl: process.env.SHOPIER_PAYMENT_URL || 'https://www.shopier.com/ShowProduct/api_pay4.php',
    callbackUrl: process.env.SHOPIER_CALLBACK_URL || ''
  },
  providers: {
    fivesimKey: process.env.FIVESIM_API_KEY || '',
    fivesimBase: process.env.FIVESIM_API_BASE || 'https://5sim.net/v1',
    heroKey: process.env.HEROSMS_API_KEY || '',
    heroBase: process.env.HEROSMS_API_BASE || 'https://hero-sms.com/api/v1',
    smspoolKey: process.env.SMSPOOL_API_KEY || '',
    smspoolBase: process.env.SMSPOOL_API_BASE || 'https://api.smspool.net'
  }
};

export function hasPostgres() {
  return /^(postgres|postgresql):\/\//i.test(config.databaseUrl);
}
