import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Data files fetched at runtime in dev, embedded by the build. The ids must match EMBED_IDS in src/data.ts. */
const EMBED = [
  { id: 'data-model', file: 'public/model.json' },
  { id: 'data-dict', file: 'public/dict.tsv' },
];

/** Never close a <script> early: "</script" can't appear raw inside one. */
const scriptSafe = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1');

/**
 * Build everything into dist/index.html: the JS bundle and stylesheet inline, and each data file in a
 * <script type="text/plain"> that src/data.ts reads instead of fetching.
 */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (!page || page.type !== 'asset') return;
      let html = String(page.source);
      for (const [name, out] of Object.entries(bundle)) {
        const ref = `(?:\\./|/)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
        if (out.type === 'chunk') {
          const tag = new RegExp(`<script\\b[^>]*\\bsrc="${ref}"[^>]*>\\s*</script>`);
          if (!tag.test(html)) this.error(`single-file: no <script> tag for ${name}`);
          // a function replacement, so "$&" and the like in the code stay as they are
          html = html.replace(tag, () => `<script type="module">${scriptSafe(out.code)}</script>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          const tag = new RegExp(`<link\\b[^>]*\\bhref="${ref}"[^>]*>`);
          if (!tag.test(html)) this.error(`single-file: no <link> tag for ${name}`);
          html = html.replace(tag, () => `<style>${String(out.source).replace(/<\/(style)/gi, '<\\/$1')}</style>`);
          delete bundle[name];
        }
      }
      const data = EMBED.map(({ id, file }) => {
        const text = readFileSync(file, 'utf8');
        // the page reads textContent, so the text must survive HTML parsing untouched
        if (/<\/script/i.test(text)) this.error(`single-file: ${file} contains "</script"`);
        return `<script type="text/plain" id="${id}">${text}</script>`;
      });
      page.source = html.replace('</body>', () => data.join('\n') + '\n</body>');
    },
  };
}

export default defineConfig({
  plugins: [react(), singleFile()],
  base: './',
  build: {
    // the data files are embedded in index.html, so dist/ needs nothing from public/
    copyPublicDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
  },
});
