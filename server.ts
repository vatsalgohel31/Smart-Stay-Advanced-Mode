import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createExpressApp } from './server/src/app';
import { env } from './server/src/config/env';
import { getDb } from './server/src/db/store';
import { initSocket } from './server/src/socket';

async function bootstrap() {
  // Initialize server-side store
  getDb();

  const app = createExpressApp();
  const httpServer = http.createServer(app);

  // Attach Socket.io to HTTP server on port 3000
  initSocket(httpServer);

  const distDir = path.resolve(process.cwd(), 'dist');

  if (env.isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`Gatehouse server listening on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Gatehouse server:', err);
  process.exit(1);
});
