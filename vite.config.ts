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

/**
 * Production build only: ask the browser for the fonts of the first screen while it is still
 * reading the page, so the text is drawn once, in its real font, and nothing jumps when a font arrives.
 * The serif is used above the fold only on wide screens, so a phone does not fetch it early.
 */
function preloadFonts(): Plugin {
  return {
    name: 'briefready-preload-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const wanted: [RegExp, string | undefined][] = [
          [/instrument-sans-latin-wght-normal-[\w-]+\.woff2$/, undefined],
          [/newsreader-latin-wght-normal-[\w-]+\.woff2$/, '(min-width: 981px)'],
        ];
        const files = Object.keys(ctx.bundle);
        return wanted.flatMap(([name, media]) =>
          files
            .filter((f) => name.test(f))
            .map((f) => ({
              tag: 'link',
              attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '', ...(media ? { media } : {}) },
              injectTo: 'head' as const,
            })),
        );
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  if (env.GEMINI_MODEL && !process.env.GEMINI_MODEL) process.env.GEMINI_MODEL = env.GEMINI_MODEL;
  return {
    plugins: [react(), devApi(), preloadFonts()],
    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    },
  };
});
