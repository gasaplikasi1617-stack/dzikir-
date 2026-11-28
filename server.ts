import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.use(express.json());

  // Proxy live community stats from Misykat without CORS issues
  app.get('/api/v1/dzikir/community', async (_req, res) => {
    try {
      const upstream = await fetch('https://misykat.org/api/v1/dzikir/community', {
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
      const json = await upstream.json();
      res.json(json);
    } catch {
      res.json({
        success: true,
        data: { pagiDone: 0, petangDone: 0, activePagi: 0, activePetang: 0 },
      });
    }
  });

  // Proxy dzikir audio / YouTube manifest from Misykat
  app.get('/api/v1/dzikir-audio', async (_req, res) => {
    try {
      const upstream = await fetch('https://misykat.org/api/v1/dzikir-audio', {
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
      const json = await upstream.json();
      res.json(json);
    } catch {
      res.json({
        success: false,
        data: { available: {}, videos: {}, youtube: {} },
      });
    }
  });

  // Expose public browser Google Maps API key if injected server-side without VITE_ prefix
  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ apiKey });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
