import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  throw new Error('Could not find Chrome/Edge executable to rasterize PNG icons.');
}

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });

function iconSvg(size, { maskable = false, squareBg = false } = {}) {
  const rx = maskable || squareBg ? 0 : Math.round(size * 0.22);
  const pad = maskable ? 18 : 0; // safe zone padding inside 128 viewBox
  const inner = 128 - pad * 2;
  const scale = inner / 128;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="${rx / (size / 128)}" fill="#14181F"/>
  <g transform="translate(${pad} ${pad}) scale(${scale})">
    <rect x="24" y="54" width="16" height="46" rx="5" fill="#4ADE80" fill-opacity="0.94"/>
    <rect x="46" y="34" width="16" height="66" rx="5" fill="#F8FAFC"/>
    <rect x="68" y="44" width="16" height="56" rx="5" fill="#F8FAFC" fill-opacity="0.9"/>
    <rect x="90" y="62" width="14" height="38" rx="5" fill="#FB7185" fill-opacity="0.94"/>
    <line x1="16" y1="50" x2="112" y2="50" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="112" cy="50" r="4.5" fill="#FBBF24"/>
  </g>
</svg>`;
}

async function main() {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const targets = [
      { file: 'pwa-192x192.png', size: 192, maskable: false, squareBg: false },
      { file: 'pwa-512x512.png', size: 512, maskable: false, squareBg: false },
      { file: 'pwa-maskable-512x512.png', size: 512, maskable: true, squareBg: true },
      { file: 'apple-touch-icon.png', size: 180, maskable: false, squareBg: true },
      { file: 'app-icon-1024.png', size: 1024, maskable: false, squareBg: true },
    ];
    for (const t of targets) {
      const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
      await page.setContent(
        `<!doctype html><body style="margin:0;padding:0;background:transparent;overflow:hidden">${iconSvg(t.size, t)}</body>`,
      );
      await page.screenshot({
        path: path.join(outDir, t.file),
        omitBackground: !t.squareBg,
        clip: { x: 0, y: 0, width: t.size, height: t.size },
      });
      await page.close();
      console.log(`Generated public/${t.file} (${t.size}x${t.size})`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
