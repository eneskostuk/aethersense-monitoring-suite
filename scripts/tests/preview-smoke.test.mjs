import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const { createPreviewServer } = require(path.join(ROOT, 'preview', 'serve.js'));

test('Preview Studio server delivers index.html, compiled studio bundle, SVG logos, and Superset PNG', async () => {
  const server = createPreviewServer(path.join(ROOT, 'preview'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const html = await fetch(`${base}/`).then((r) => r.text());
    assert.match(html, /Muhammet Enes Kostuk/);
    assert.match(html, /aethersense-studio-bundle\.js/);

    const bundleRes = await fetch(`${base}/vendor/aethersense-studio-bundle.js`);
    assert.equal(bundleRes.status, 200);
    const bundleText = await bundleRes.text();
    assert.match(bundleText, /AetherSenseStudio/);

    const pngRes = await fetch(`${base}/assets/superset-thumbnail.png`);
    assert.equal(pngRes.status, 200);
    const pngBuf = Buffer.from(await pngRes.arrayBuffer());
    assert.deepEqual([...pngBuf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'Invalid PNG magic header');

    const logoRes = await fetch(`${base}/assets/logo-kostuk-aethersense-panel.svg`);
    assert.equal(logoRes.status, 200);
    assert.match(await logoRes.text(), /<svg/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
