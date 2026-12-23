import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// The same rules as in the guitar app, so that what works on the test page also works there.
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self' https://api.anthropic.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentPolicy(): Plugin {
  return {
    name: 'piano-content-policy',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${POLICY}">`),
  };
}

// The test page goes to dist, which is not kept in the repository. Relative paths, so it works in any folder.
export default defineConfig(({ mode }) => ({
  base: './',
  // "vite build --mode page" makes the page for a private Claude page, which has rules of its own.
  plugins: [react(), ...(mode === 'page' ? [] : [contentPolicy()])],
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 },
}));
