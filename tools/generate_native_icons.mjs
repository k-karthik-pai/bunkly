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
if (!executablePath) throw new Error('Chrome/Edge executable not found.');

function iconSvg(size, { pad = 0, rounded = false, bg = '#14181F' } = {}) {
  const rx = rounded ? 28 : 0;
  const inner = 128 - pad * 2;
  const scale = inner / 128;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  ${bg ? `<rect width="128" height="128" rx="${rx}" fill="${bg}"/>` : ''}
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

function splashSvg(w, h) {
  const logo = Math.round(Math.min(w, h) * 0.24);
  const x = Math.round((w - logo) / 2);
  const y = Math.round((h - logo) / 2);
  const scale = logo / 128;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#14181F"/>
  <g transform="translate(${x} ${y}) scale(${scale})">
    <rect x="24" y="54" width="16" height="46" rx="5" fill="#4ADE80" fill-opacity="0.94"/>
    <rect x="46" y="34" width="16" height="66" rx="5" fill="#F8FAFC"/>
    <rect x="68" y="44" width="16" height="56" rx="5" fill="#F8FAFC" fill-opacity="0.9"/>
    <rect x="90" y="62" width="14" height="38" rx="5" fill="#FB7185" fill-opacity="0.94"/>
    <line x1="16" y1="50" x2="112" y2="50" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="112" cy="50" r="4.5" fill="#FBBF24"/>
  </g>
</svg>`;
}

async function renderSvg(browser, svg, w, h, outPath, omitBackground = false) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><body style="margin:0;padding:0;background:transparent;overflow:hidden">${svg}</body>`);
  await page.screenshot({ path: outPath, omitBackground, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
}

async function main() {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    // 1. iOS 1024x1024 universal app icon
    const iosIcon = path.resolve('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
    await renderSvg(browser, iconSvg(1024, { pad: 8, rounded: false, bg: '#14181F' }), 1024, 1024, iosIcon);

    // 2. iOS Launch splash images
    const iosSplashDir = path.resolve('ios/App/App/Assets.xcassets/Splash.imageset');
    if (fs.existsSync(iosSplashDir)) {
      for (const f of fs.readdirSync(iosSplashDir).filter((n) => n.endsWith('.png'))) {
        await renderSvg(browser, splashSvg(1200, 1200), 1200, 1200, path.join(iosSplashDir, f));
      }
    }

    // 3. Android mipmap launcher icons
    const mipmaps = [
      ['mipmap-mdpi', 48, 108],
      ['mipmap-hdpi', 72, 162],
      ['mipmap-xhdpi', 96, 216],
      ['mipmap-xxhdpi', 144, 324],
      ['mipmap-xxxhdpi', 192, 432],
    ];
    for (const [folder, iconSize, fgSize] of mipmaps) {
      const dir = path.resolve('android/app/src/main/res', folder);
      if (!fs.existsSync(dir)) continue;
      await renderSvg(browser, iconSvg(iconSize, { pad: 2, rounded: true, bg: '#14181F' }), iconSize, iconSize, path.join(dir, 'ic_launcher.png'), true);
      await renderSvg(browser, iconSvg(iconSize, { pad: 8, rounded: false, bg: '#14181F' }), iconSize, iconSize, path.join(dir, 'ic_launcher_round.png'), false);
      await renderSvg(browser, iconSvg(fgSize, { pad: 24, rounded: false, bg: null }), fgSize, fgSize, path.join(dir, 'ic_launcher_foreground.png'), true);
    }

    // 4. Android splash drawables (portrait & landscape)
    const androidRes = path.resolve('android/app/src/main/res');
    const splashes = [
      ['drawable', 480, 480],
      ['drawable-port-mdpi', 320, 480],
      ['drawable-port-hdpi', 480, 800],
      ['drawable-port-xhdpi', 720, 1280],
      ['drawable-port-xxhdpi', 960, 1600],
      ['drawable-port-xxxhdpi', 1280, 1920],
      ['drawable-land-mdpi', 480, 320],
      ['drawable-land-hdpi', 800, 480],
      ['drawable-land-xhdpi', 1280, 720],
      ['drawable-land-xxhdpi', 1600, 960],
      ['drawable-land-xxxhdpi', 1920, 1280],
    ];
    for (const [folder, w, h] of splashes) {
      const target = path.join(androidRes, folder, 'splash.png');
      if (fs.existsSync(path.dirname(target))) {
        await renderSvg(browser, splashSvg(w, h), w, h, target);
      }
    }

    // 5. Android adaptive icon background color
    const bgXml = path.resolve('android/app/src/main/res/values/ic_launcher_background.xml');
    fs.writeFileSync(
      bgXml,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#14181F</color>\n</resources>\n`,
      'utf8',
    );

    console.log('Generated all native iOS & Android launcher icons and splash screens.');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
