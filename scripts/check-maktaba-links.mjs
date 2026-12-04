import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sourcePath = resolve(process.cwd(), 'src/lib/maktabaResources.ts');
const source = readFileSync(sourcePath, 'utf8');
const urls = [...source.matchAll(/url:\s*'([^']+)'/g)].map((match) => match[1]);

if (urls.length === 0) {
  console.error('No URLs found in src/lib/maktabaResources.ts');
  process.exit(1);
}

async function checkUrl(url) {
  if (!url.startsWith('https://')) {
    return { url, ok: false, status: 'NON_HTTPS' };
  }
  for (const method of ['HEAD', 'GET']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'user-agent': 'SamiatiMaktabaLinkCheck/1.0' },
      });
      clearTimeout(timer);
      if (response.ok) return { url, ok: true, status: response.status };
      if (method === 'HEAD' && [403, 405, 501].includes(response.status)) continue;
      return { url, ok: false, status: response.status };
    } catch (error) {
      clearTimeout(timer);
      if (method === 'HEAD') continue;
      return {
        url,
        ok: false,
        status: error instanceof Error ? error.name : 'FETCH_ERROR',
      };
    }
  }
  return { url, ok: false, status: 'UNKNOWN' };
}

const results = await Promise.all(urls.map(checkUrl));
let failures = 0;
for (const result of results) {
  const mark = result.ok ? 'OK  ' : 'FAIL';
  console.log(`[${mark}] (${result.status}) ${result.url}`);
  if (!result.ok) failures += 1;
}

if (failures > 0) {
  console.error(`\n${failures} of ${results.length} Maktaba external links failed.`);
  process.exit(1);
}

console.log(`\nAll ${results.length} Maktaba external links verified.`);
