import { closePool, initSchema } from './db.js';
import { bootstrapAdmin } from './store.js';

await initSchema();
await bootstrapAdmin();
await closePool();
console.log('Database migration complete');
