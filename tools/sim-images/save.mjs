// save.mjs <out dir> <dumped page>... : writes the pictures the page printed.
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, ...pages] = process.argv.slice(2);
let ok = 0, bytes = 0;
for (const page of pages) {
  const m = readFileSync(page, 'utf8').match(/<pre id="out">([\s\S]*?)<\/pre>/);
  if (!m) { console.error(`${page}: nothing was drawn`); process.exitCode = 1; continue; }
  for (const [id, url] of Object.entries(JSON.parse(m[1]))) {
    if (!url.startsWith('data:image/webp;base64,')) { console.error(`${id}: ${url.slice(0, 200)}`); process.exitCode = 1; continue; }
    const b = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(`${dir}/${id}.webp`, b); ok++; bytes += b.length;
  }
}
console.log(`${ok} pictures, ${(bytes / 1048576).toFixed(1)} MB`);
