import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { config } from './config.js';
import { initSchema } from './db.js';
import { registerRoutes } from './routes.js';
import { bootstrapAdmin } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.basename(path.dirname(__dirname)) === 'dist'
  ? path.resolve(__dirname, '../..')
  : path.resolve(__dirname, '..');

function databaseTarget() {
  if (!config.databaseUrl) return 'غير مضبوط';
  try {
    const url = new URL(config.databaseUrl);
    return `${url.protocol}//${url.hostname}:${url.port || '5432'}/${url.pathname.replace(/^\//, '')}`;
  } catch {
    return 'صيغة DATABASE_URL غير صالحة';
  }
}

async function start() {
  await initSchema();
  await bootstrapAdmin();

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ frameguard: false, contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    res.setHeader('Cache-Control', req.path.startsWith('/api/') ? 'no-store' : 'public, max-age=0');
    next();
  });

  registerRoutes(app);

  if (config.nodeEnv === 'production') {
    const clientDir = path.join(rootDir, 'dist', 'client');
    app.use(express.static(clientDir, { index: false }));
    app.use((_req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  } else {
    const vite = await createViteServer({ root: rootDir, server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`otpmarket listening on 0.0.0.0:${config.port} (${config.nodeEnv})`);
    if (!process.env.DATABASE_URL) console.log('DATABASE_URL not set: using explicit in-memory demo store');
  });
}

start().catch((error) => {
  console.error('Startup failed', error);
  if (config.databaseUrl) console.error(`PostgreSQL target: ${databaseTarget()}. تحقق من أن DATABASE_URL هو Internal Database URL لقاعدة Render المرتبطة بالخدمة.`);
  else console.error('DATABASE_URL غير مضبوط. سيعمل التطبيق بذاكرة Mock محلية فقط، وليس للإنتاج.');
  process.exit(1);
});
