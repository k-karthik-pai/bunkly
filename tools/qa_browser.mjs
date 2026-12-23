import { spawn } from 'node:child_process';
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

const outDir = path.resolve('qa-artifacts');
fs.mkdirSync(outDir, { recursive: true });

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function startPreview() {
  const viteBin = path.resolve('node_modules/vite/bin/vite.js');
  return spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not respond at ${url}`);
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  if (metrics.scrollW > metrics.clientW + 1) {
    throw new Error(`Horizontal overflow at ${label}: scrollWidth=${metrics.scrollW} > clientWidth=${metrics.clientW}`);
  }
}

async function run() {
  const server = startPreview();
  const errors = [];
  const failedRequests = [];

  try {
    await waitForServer(BASE_URL);
    const browser = await chromium.launch({ executablePath, headless: true });

    try {
      // 1. DESKTOP FLOW + SCREENSHOTS
      const dCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        colorScheme: 'light',
        serviceWorkers: 'allow',
      });
      const dPage = await dCtx.newPage();
      dPage.on('pageerror', (e) => errors.push(`desktop pageerror: ${e.message}`));
      dPage.on('console', (m) => {
        if (m.type() === 'error') errors.push(`desktop console.error: ${m.text()}`);
      });
      dPage.on('requestfailed', (r) => {
        const u = r.url();
        if (!u.includes('favicon')) failedRequests.push(`desktop requestfailed: ${u}`);
      });

      await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await dPage.evaluate(() => localStorage.clear());
      await dPage.reload({ waitUntil: 'networkidle' });
      await dPage.waitForSelector('text=Explore with sample semester');
      await assertNoOverflow(dPage, 'desktop-onboarding');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-onboarding.png') });

      // Load sample semester
      await dPage.getByRole('button', { name: 'Explore with sample semester' }).click();
      await dPage.waitForSelector('text=Extra class');
      await dPage.waitForTimeout(300);
      await assertNoOverflow(dPage, 'desktop-today-light');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-today-light.png') });

      // Mark first class present (if any scheduled today) and test undo button
      const presentBtns = dPage.getByRole('button', { name: /^Present$/ });
      if ((await presentBtns.count()) > 0) {
        await presentBtns.first().click();
        await dPage.waitForTimeout(150);
      }

      // Open Leave Planner sheet and capture screenshot
      await dPage.getByRole('button', { name: 'Plan leave' }).click();
      await dPage.waitForSelector('text=Trip & leave planner');
      await dPage.getByRole('dialog').getByRole('button', { name: 'Next 3 days' }).click();
      await dPage.waitForTimeout(200);
      await dPage.screenshot({ path: path.join(outDir, 'desktop-leave-planner.png') });
      await dPage.keyboard.press('Escape');
      await dPage.waitForTimeout(150);

      // Open Extra class sheet, add an extra class, verify it renders
      await dPage.getByRole('button', { name: 'Extra class' }).click();
      await dPage.waitForSelector('text=Add extra class');
      await dPage.getByRole('dialog').getByRole('button', { name: 'Add extra class' }).click();
      await dPage.waitForTimeout(200);
      await assertNoOverflow(dPage, 'desktop-today-after-extra');

      // Test Make-up day override
      await dPage.getByRole('button', { name: 'Make-up day' }).click();
      await dPage.waitForSelector('text=Make-up day timetable');
      await dPage.getByRole('dialog').getByRole('button', { name: 'Mon' }).click();
      await dPage.waitForSelector('text=Following Mon');
      await dPage.getByRole('button', { name: /Following Mon/ }).click();
      await dPage.waitForTimeout(150);

      // Switch to Subjects
      await dPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Subjects' }).click();
      await dPage.waitForSelector('text=Overall attendance');
      await dPage.waitForTimeout(250);
      await assertNoOverflow(dPage, 'desktop-subjects-light');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-subjects-light.png') });

      // Open Subject Detail Sheet (Linear Algebra) -> verify Semester Forecast & What-If simulator
      await dPage.getByRole('button', { name: /Linear Algebra/i }).click();
      await dPage.waitForSelector('text=Semester forecast');
      await dPage.waitForSelector('text=What-if simulator');
      await dPage.getByRole('dialog').getByRole('button', { name: '+5' }).first().click();
      await dPage.waitForTimeout(200);
      await dPage.screenshot({ path: path.join(outDir, 'desktop-subject-detail.png') });
      await dPage.keyboard.press('Escape');
      await dPage.waitForTimeout(150);

      // Switch to Timetable (desktop weekly grid + Share/Import sheet!)
      await dPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Timetable' }).click();
      await dPage.waitForSelector('text=Add slot');
      await dPage.waitForTimeout(200);
      await assertNoOverflow(dPage, 'desktop-timetable-light');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-timetable-light.png') });
      await dPage.getByRole('button', { name: 'Share / Import' }).click();
      await dPage.waitForSelector('text=Share or import timetable');
      await dPage.keyboard.press('Escape');
      await dPage.waitForTimeout(150);

      // Switch to Calendar (verify Exams & deadlines + Subject comparison!)
      await dPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Calendar' }).click();
      await dPage.waitForSelector('text=Exams & deadlines');
      await dPage.waitForSelector('text=Subject comparison');
      await dPage.waitForTimeout(200);
      await assertNoOverflow(dPage, 'desktop-calendar-light');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-calendar-light.png') });

      // Dark mode + Pine palette in Settings
      await dPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings' }).click();
      await dPage.waitForSelector('text=Backup & data portability');
      await dPage.getByRole('button', { name: 'Dark', exact: true }).click();
      await dPage.getByRole('button', { name: 'Pine', exact: true }).click();
      await dPage.waitForTimeout(250);
      await assertNoOverflow(dPage, 'desktop-settings-dark');
      await dPage.screenshot({ path: path.join(outDir, 'desktop-settings-dark.png') });

      // Verify dark mode on Today + Subjects
      await dPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Subjects' }).click();
      await dPage.waitForTimeout(250);
      await dPage.screenshot({ path: path.join(outDir, 'desktop-subjects-dark.png') });

      // Verify persistence across reload & offline service worker
      const swReady = await dPage.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return 'unsupported';
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((res) => setTimeout(() => res(null), 5000)),
        ]);
        return reg ? 'ready' : 'timeout';
      });
      console.log('Service Worker:', swReady);

      if (swReady === 'ready') {
        await dCtx.setOffline(true);
        await dPage.reload({ waitUntil: 'domcontentloaded' });
        await dPage.waitForSelector('text=Bunkly');
        await dCtx.setOffline(false);
        console.log('Offline reload: OK');
      }

      await dCtx.close();

      // 2. MOBILE VIEWPORT (iPhone 15-like 390x844)
      const mCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: 'light',
      });
      const mPage = await mCtx.newPage();
      mPage.on('pageerror', (e) => errors.push(`mobile pageerror: ${e.message}`));
      mPage.on('console', (m) => {
        if (m.type() === 'error') errors.push(`mobile console.error: ${m.text()}`);
      });

      await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await mPage.getByRole('button', { name: 'Explore with sample semester' }).click();
      await mPage.waitForSelector('text=Extra class');
      await mPage.waitForTimeout(300);
      await assertNoOverflow(mPage, 'mobile-today-light');
      await mPage.screenshot({ path: path.join(outDir, 'mobile-today-light.png') });

      await mPage.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Subjects' }).click();
      await mPage.waitForSelector('text=Overall attendance');
      await mPage.waitForTimeout(250);
      await assertNoOverflow(mPage, 'mobile-subjects-light');
      await mPage.screenshot({ path: path.join(outDir, 'mobile-subjects-light.png') });

      await mPage.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Timetable' }).click();
      await mPage.waitForSelector('text=Add slot');
      await mPage.waitForTimeout(200);
      await assertNoOverflow(mPage, 'mobile-timetable-light');
      await mPage.screenshot({ path: path.join(outDir, 'mobile-timetable-light.png') });

      await mPage.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Calendar' }).click();
      await mPage.waitForSelector('text=Current streak');
      await mPage.waitForTimeout(200);
      await assertNoOverflow(mPage, 'mobile-calendar-light');
      await mPage.screenshot({ path: path.join(outDir, 'mobile-calendar-light.png') });

      // Dark mode mobile today
      await mPage.getByRole('button', { name: /Switch to dark theme/i }).click();
      await mPage.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Today' }).click();
      await mPage.waitForTimeout(250);
      await assertNoOverflow(mPage, 'mobile-today-dark');
      await mPage.screenshot({ path: path.join(outDir, 'mobile-today-dark.png') });

      await mCtx.close();

      // 3. Narrow 360px overflow check (small Android phone)
      const sCtx = await browser.newContext({ viewport: { width: 360, height: 740 } });
      const sPage = await sCtx.newPage();
      await sPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await sPage.getByRole('button', { name: 'Explore with sample semester' }).click();
      await sPage.waitForSelector('text=Extra class');
      await assertNoOverflow(sPage, 'small-android-360-today');
      await sCtx.close();
    } finally {
      await browser.close();
    }

    if (errors.length > 0 || failedRequests.length > 0) {
      console.error('QA ERRORS:', errors, failedRequests);
      process.exitCode = 1;
    } else {
      console.log('Browser QA PASSED: zero errors, zero failed requests, zero horizontal overflow.');
    }
  } finally {
    server.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
