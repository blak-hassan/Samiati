/* eslint @typescript-eslint/no-require-imports: "off" -- This standalone build tool is CommonJS. */
const fs = require('node:fs/promises');
const path = require('node:path');
const esbuild = require('esbuild');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');

async function run() {
  const root = process.cwd();
  const out = path.resolve(process.argv[2]);
  await fs.mkdir(out, { recursive: true });
  const cssFile = path.join(root, 'src/app/globals.css');
  const css = await postcss([tailwind({ base: root, optimize: true })]).process(await fs.readFile(cssFile, 'utf8'), { from: cssFile });
  const js = await esbuild.build({
    stdin: {
      resolveDir: root,
      loader: 'tsx',
      contents: "import {createRoot} from 'react-dom/client'; import ChangaWorkshop from '@/components/changa/ChangaWorkshop'; createRoot(document.getElementById('root')!).render(<ChangaWorkshop />);",
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    minify: true,
    legalComments: 'inline',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{
      name: 'review-link',
      setup(build) {
        build.onResolve({ filter: /^next\/link$/ }, () => ({ path: 'next-link', namespace: 'changa-standalone' }));
        build.onLoad({ filter: /.*/, namespace: 'changa-standalone' }, () => ({
          resolveDir: root,
          loader: 'jsx',
          contents: "export default function Link({href,children,...props}) { return <a href={href==='/dashboard'?'https://samiati.com/dashboard':href} {...props}>{children}</a>; }",
        }));
      },
    }],
  });
  await fs.writeFile(path.join(out, 'index.html'),
    '<!doctype html><html lang="en" class="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Changa Workshop | Samiati review</title>' +
    '<style>:root{--font-samiati-outfit:system-ui;--font-samiati-body:system-ui;--font-samiati-editorial:Georgia}' + css.css + '</style><body><div id="root"></div><script>' +
    js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script></body></html>');
}
run().catch((e) => { console.error(e); process.exitCode = 1; });