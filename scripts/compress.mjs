// Gzips the built files once, so the server can send them pre-compressed.
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { gzipSync, constants } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(clientRoot, process.argv[2] || 'dist');
const COMPRESSIBLE = /\.(js|css|html|svg|json|txt|map)$/i;

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!COMPRESSIBLE.test(entry.name) || (await stat(file)).size < 1024) continue;
    const zipped = gzipSync(await readFile(file), { level: constants.Z_BEST_COMPRESSION });
    await writeFile(`${file}.gz`, zipped);
  }
}
await walk(root);
console.log('Compressed build in', root);
