/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Local development only: serve /api/point from api/point.mjs, so `npm run dev`
 * behaves like the deployed site. On Vercel the file is a serverless function.
 */
function devApi(): Plugin {
  return {
    name: 'briefready-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/point', async (req, res) => {
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const raw = Buffer.concat(chunks).toString('utf8');
          let body: unknown = raw;
          try {
            body = JSON.parse(raw);
          } catch {
            /* leave as text */
          }
          const mod = await server.ssrLoadModule('/api/point.mjs');
          const shim = {
            setHeader: (k: string, v: string) => res.setHeader(k, v),
            status(code: number) {
              res.statusCode = code;
              return shim;
            },
            json(obj: unknown) {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(obj));
            },
          };
          await mod.default({ method: req.method, headers: req.headers, body }, shim);
        } catch {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'dev' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  if (env.GEMINI_MODEL && !process.env.GEMINI_MODEL) process.env.GEMINI_MODEL = env.GEMINI_MODEL;
  return {
    plugins: [react(), devApi()],
    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    },
  };
});
