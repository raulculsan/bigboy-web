// Takes the picture each shared review shows in a chat: mapa.html?tarjeta#sitio-<id> at 1200 × 630,
// the review beside its place on the map, saved as r/<name>-<id>-<mark>.jpg.
//   PW_DIR=<where playwright is installed> BASE=http://localhost:8080 node .github/tarjetas.mjs <list.json>
// The list comes from resenas.mjs (FALTAN). Run from the site's folder, with it served at BASE.
// One picture that fails is left for the next run; the page then keeps the review's photo.
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium} = createRequire(`${process.env.PW_DIR || process.cwd()}/`)('playwright-core');
const base = process.env.BASE || 'http://localhost:8080';
const list = JSON.parse(await readFile(process.argv[2], 'utf8'));
// No graphics card on the runner: the map is drawn by the processor (SwiftShader).
const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1200, height: 630}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
let made = 0;
for (const [i, {file, key}] of list.entries()) {
  if (!/^[a-z0-9-]+\.jpg$/.test(file)) continue;
  try {
    await page.goto(`${base}/mapa.html?tarjeta=${i}#sitio-${encodeURIComponent(key)}`, {waitUntil: 'load'});
    await page.waitForSelector('html[data-tarjeta="lista"]', {timeout: 120000});
    await page.screenshot({path: `r/${file}`, type: 'jpeg', quality: 84});
    made++;
  } catch (error) {
    console.error(`${key}: ${error.message.split('\n')[0]}`);
  }
}
await browser.close();
console.log(`Imágenes: ${made} de ${list.length}`);
