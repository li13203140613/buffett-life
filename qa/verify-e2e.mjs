import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/tmp/pw-qa/node_modules/playwright-core');

const BASE_URL = 'http://127.0.0.1:8765/';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = '/Users/kaze/buffett-life-interactive/qa/screenshots';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const results = {
  passed: [],
  failed: [],
  warnings: [],
  consoleErrors: [],
  pageErrors: [],
  screenshots: [],
  details: {},
};

function pass(name, detail = '') {
  results.passed.push({ name, detail });
  console.log(`✅ PASS: ${name}${detail ? ' — ' + detail : ''}`);
}

function fail(name, detail = '') {
  results.failed.push({ name, detail });
  console.error(`❌ FAIL: ${name}${detail ? ' — ' + detail : ''}`);
}

function warn(name, detail = '') {
  results.warnings.push({ name, detail });
  console.warn(`⚠️ WARN: ${name}${detail ? ' — ' + detail : ''}`);
}

function attachErrorListeners(page, label) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      results.consoleErrors.push({ label, text: msg.text() });
      console.error(`[console.error @ ${label}]`, msg.text());
    }
  });
  page.on('pageerror', (err) => {
    results.pageErrors.push({ label, text: String(err) });
    console.error(`[pageerror @ ${label}]`, err);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      results.details.httpErrors = results.details.httpErrors || [];
      results.details.httpErrors.push({ label, status: res.status(), url: res.url() });
      console.error(`[http ${res.status()} @ ${label}]`, res.url());
    }
  });
}

async function checkImages(page, label) {
  // Wait briefly for images to finish decoding
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')];
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((res) => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 3000);
        });
      })
    );
  });

  const imgReport = await page.evaluate(() => {
    return [...document.querySelectorAll('img')].map((img) => ({
      src: img.getAttribute('src') || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
  });

  const broken = imgReport.filter((i) => !i.src || !i.complete || i.naturalWidth <= 0);
  if (broken.length > 0) {
    fail(`Images loaded (${label})`, `Broken images: ${JSON.stringify(broken)}`);
  }
  return { total: imgReport.length, broken };
}

async function checkOverflow(page, label) {
  const info = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (info.scrollWidth > info.innerWidth) {
    fail(`No horizontal overflow (${label})`, `scrollWidth=${info.scrollWidth} > innerWidth=${info.innerWidth}`);
    return false;
  }
  return true;
}

async function getCanvasNonEmptyPixels(page, selector = '#timelineCanvas') {
  return await page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas) return { exists: false, width: 0, height: 0, nonEmpty: 0, uniqueColors: 0 };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { exists: true, width: canvas.width, height: canvas.height, nonEmpty: 0, uniqueColors: 0 };
    const { width, height } = canvas;
    if (width === 0 || height === 0) return { exists: true, width, height, nonEmpty: 0, uniqueColors: 0 };
    const data = ctx.getImageData(0, 0, width, height).data;
    let nonEmpty = 0;
    const colorSamples = new Set();
    // Sample every 4th pixel for speed while still accurate
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a > 0) {
        nonEmpty++;
        if (colorSamples.size < 50) {
          colorSamples.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 4}`);
        }
      }
    }
    return { exists: true, width, height, nonEmpty, uniqueColors: colorSamples.size };
  }, selector);
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') {
    return { validPng: false, width: 0, height: 0, bytes: buf.length };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { validPng: true, width, height, bytes: buf.length };
}

async function saveScreenshot(page, filename, opts = {}) {
  const fullPath = path.join(SCREENSHOT_DIR, filename);
  await page.screenshot({ path: fullPath, ...opts });
  const stat = fs.statSync(fullPath);
  results.screenshots.push({ filename, path: fullPath, bytes: stat.size });
  console.log(`📸 Saved ${filename} (${stat.size} bytes)`);
  return fullPath;
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  try {
    // =========================================================================
    // PHASE 1: DESKTOP (1440x900) CHINESE FULL 20-CHAPTER WALKTHROUGH
    // =========================================================================
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const page = await desktopCtx.newPage();
    attachErrorListeners(page, 'desktop-zh');

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await checkOverflow(page, 'desktop-zh-cover');
    await checkImages(page, 'desktop-zh-cover');

    // Start game
    await page.click('#startBtn');
    await page.waitForTimeout(600);

    let desktopOverflowIssues = 0;
    let totalBrokenImages = 0;
    let totalImagesChecked = 0;
    let capturedTransition = false;
    let stickyChecked = false;

    // Deterministic choices across 20 chapters (0=A, 1=B, 2=C) so we get realistic mixed choices
    // Ch1(0): B, Ch2(1): B, Ch3(2): B, Ch4(3): A, Ch5(4): B, Ch6(5): B, Ch7(6): A, Ch8(7): B,
    // Ch9(8): B, Ch10(9): C, Ch11(10): B, Ch12(11): B (Dexter), Ch13(12): B, Ch14(13): A,
    // Ch15(14): B (2008 Goldman), Ch16(15): B, Ch17(16): B, Ch18(17): A, Ch19(18): B (2020 COVID), Ch20(19): B
    const choicePlan = [1, 1, 1, 0, 1, 1, 0, 1, 1, 2, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1];

    for (let chIdx = 0; chIdx < 20; chIdx++) {
      const chNum = chIdx + 1;
      const heading = await page.locator('#chapterTitleHeading').textContent().catch(() => '');
      const label = `desktop-zh-ch${String(chNum).padStart(2, '0')}`;

      const imgRes = await checkImages(page, `${label}-before`);
      totalImagesChecked += imgRes.total;
      totalBrokenImages += imgRes.broken.length;
      if (!(await checkOverflow(page, `${label}-before`))) desktopOverflowIssues++;

      // Screenshot 1: Ch 01 (1936 Depression)
      if (chNum === 1) {
        await saveScreenshot(page, '01-desktop-zh-ch01-depression.png');
      }

      // Screenshot 4: Ch 06 (1963 AmEx) + expand <details> + check desktop sticky portrait!
      if (chNum === 6) {
        const details = page.locator('details').first();
        if (await details.count() > 0) {
          await details.locator('summary').click();
          await page.waitForTimeout(250);
        }
        await saveScreenshot(page, '04-desktop-zh-ch06-prime-dossier.png');

        // Verify sticky left portrait when scrolling down
        const stickyInfo = await page.evaluate(async () => {
          const frame = document.querySelector('#desktopPortraitFrame');
          if (!frame) return { found: false };
          // Walk up to find sticky ancestor
          let el = frame;
          let stickyEl = null;
          while (el && el !== document.body) {
            const pos = getComputedStyle(el).position;
            if (pos === 'sticky') {
              stickyEl = el;
              break;
            }
            el = el.parentElement;
          }
          const beforeTop = (stickyEl || frame).getBoundingClientRect().top;
          window.scrollTo(0, 500);
          await new Promise((r) => setTimeout(r, 150));
          const scrollY = window.scrollY;
          const afterTop = (stickyEl || frame).getBoundingClientRect().top;
          const afterBottom = (stickyEl || frame).getBoundingClientRect().bottom;
          window.scrollTo(0, 0);
          return {
            found: true,
            hasStickyPos: Boolean(stickyEl),
            stickyClass: stickyEl ? stickyEl.className : null,
            beforeTop,
            afterTop,
            afterBottom,
            scrollY,
          };
        });
        stickyChecked = true;
        if (stickyInfo.hasStickyPos && stickyInfo.scrollY >= 150 && stickyInfo.afterTop >= 0 && stickyInfo.afterTop <= 180) {
          pass('Desktop left portrait sticky behavior', `class="${stickyInfo.stickyClass}", scrollY=${stickyInfo.scrollY}, top=${Math.round(stickyInfo.afterTop)}px`);
        } else if (stickyInfo.hasStickyPos && stickyInfo.scrollY < 150) {
          // Page wasn't tall enough to scroll 150px before choice; we'll re-verify after choice!
          stickyChecked = false;
        } else {
          fail('Desktop left portrait sticky behavior', JSON.stringify(stickyInfo));
        }
      }

      // Screenshot 8: Ch 19 (2020 COVID)
      if (chNum === 19) {
        await saveScreenshot(page, '08-desktop-zh-ch19-2020-covid.png');
      }

      // Make choice
      const optIdx = choicePlan[chIdx];
      await page.locator('.option-card').nth(optIdx).click();
      await page.waitForTimeout(350);

      // Re-check sticky if ch06 wasn't tall enough before choice
      if (chNum === 6 && !stickyChecked) {
        const stickyInfo = await page.evaluate(async () => {
          const frame = document.querySelector('#desktopPortraitFrame');
          let el = frame;
          let stickyEl = null;
          while (el && el !== document.body) {
            if (getComputedStyle(el).position === 'sticky') {
              stickyEl = el;
              break;
            }
            el = el.parentElement;
          }
          window.scrollTo(0, 600);
          await new Promise((r) => setTimeout(r, 150));
          const scrollY = window.scrollY;
          const afterTop = (stickyEl || frame).getBoundingClientRect().top;
          window.scrollTo(0, 0);
          return { hasStickyPos: Boolean(stickyEl), stickyClass: stickyEl?.className, scrollY, afterTop };
        });
        stickyChecked = true;
        if (stickyInfo.hasStickyPos && stickyInfo.scrollY > 100 && stickyInfo.afterTop >= 0 && stickyInfo.afterTop <= 180) {
          pass('Desktop left portrait sticky behavior', `class="${stickyInfo.stickyClass}", scrollY=${stickyInfo.scrollY}, top=${Math.round(stickyInfo.afterTop)}px`);
        } else {
          fail('Desktop left portrait sticky behavior', JSON.stringify(stickyInfo));
        }
      }

      // Check Ch 15 (2008 Goldman Sachs) 12s curve thoroughly!
      if (chNum === 15) {
        await page.waitForSelector('#timelineCanvas', { timeout: 5000 });
        await page.waitForTimeout(1000);
        const t1 = await page.evaluate(() => ({
          year: document.querySelector('#simYearVal')?.textContent?.trim(),
          pct: document.querySelector('#simPctVal')?.textContent?.trim(),
          caption: document.querySelector('#simCaptionVal')?.textContent?.trim(),
        }));
        const px1 = await getCanvasNonEmptyPixels(page, '#timelineCanvas');
        if (px1.exists && px1.nonEmpty > 100 && px1.uniqueColors >= 2) {
          pass('2008 Goldman curve canvas renders non-empty pixels', `${px1.width}x${px1.height}, nonEmpty=${px1.nonEmpty}, colors=${px1.uniqueColors}`);
        } else {
          fail('2008 Goldman curve canvas renders non-empty pixels', JSON.stringify(px1));
        }

        // Wait until ~45-55% of 12s animation (~5.2s total elapsed since start)
        await page.waitForTimeout(4200);
        const t2 = await page.evaluate(() => ({
          year: document.querySelector('#simYearVal')?.textContent?.trim(),
          pct: document.querySelector('#simPctVal')?.textContent?.trim(),
          caption: document.querySelector('#simCaptionVal')?.textContent?.trim(),
        }));

        if (t1.year !== t2.year || t1.caption !== t2.caption || t1.pct !== t2.pct) {
          pass('2008 Goldman curve progresses over time', `t1=(${t1.year}, ${t1.pct}) -> t2=(${t2.year}, ${t2.pct})`);
        } else {
          fail('2008 Goldman curve progresses over time', `No change: t1=${JSON.stringify(t1)} t2=${JSON.stringify(t2)}`);
        }

        // Screenshot 7: 2008 Goldman curve at ~45-55%
        await page.locator('#timelineSimBox').scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        await saveScreenshot(page, '07-desktop-zh-ch15-2008-curve.png');

        // Test window resize does NOT clear Canvas!
        await page.setViewportSize({ width: 1200, height: 820 });
        await page.waitForTimeout(300);
        const pxAfterResize1 = await getCanvasNonEmptyPixels(page, '#timelineCanvas');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(300);
        const pxAfterResize2 = await getCanvasNonEmptyPixels(page, '#timelineCanvas');
        if (pxAfterResize1.nonEmpty > 100 && pxAfterResize2.nonEmpty > 100) {
          pass('2008 Goldman canvas survives window resize without clearing', `1200px nonEmpty=${pxAfterResize1.nonEmpty}, 1440px nonEmpty=${pxAfterResize2.nonEmpty}`);
        } else {
          fail('2008 Goldman canvas survives window resize without clearing', `r1=${JSON.stringify(pxAfterResize1)}, r2=${JSON.stringify(pxAfterResize2)}`);
        }

        // Test 2x speed button
        const speedBefore = await page.locator('#simSpeedBtn').textContent();
        await page.click('#simSpeedBtn');
        await page.waitForTimeout(250);
        const speedAfter = await page.locator('#simSpeedBtn').textContent();
        if (speedBefore !== speedAfter && /2/.test(speedAfter || '')) {
          pass('2008 Goldman 2x speed toggle works', `"${speedBefore?.trim()}" -> "${speedAfter?.trim()}"`);
        } else {
          fail('2008 Goldman 2x speed toggle works', `"${speedBefore?.trim()}" -> "${speedAfter?.trim()}"`);
        }

        // Check localStorage state before skip
        const storageBeforeSkip = await page.evaluate(() => JSON.stringify(localStorage));

        // Test Skip button
        await page.click('#simSkipBtn');
        await page.waitForTimeout(400);
        const nextVisible = await page.locator('#nextChapterBtn').isVisible();
        const consequenceVisible = await page.locator('#consequenceBox').isVisible();
        const storageAfterSkip = await page.evaluate(() => JSON.stringify(localStorage));

        // Verify no duplicate accounting in localStorage
        const answerCountCheck = await page.evaluate(() => {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            try {
              const v = JSON.parse(localStorage.getItem(k));
              if (v && (Array.isArray(v.answers) || typeof v.answers === 'object')) {
                const count = Array.isArray(v.answers)
                  ? v.answers.filter((x) => x !== null && x !== undefined).length
                  : Object.keys(v.answers).length;
                return { key: k, count, rawAnswers: v.answers };
              }
            } catch {}
          }
          return null;
        });

        if (nextVisible && consequenceVisible && (!answerCountCheck || answerCountCheck.count === 15)) {
          pass('2008 Goldman Skip button finishes cleanly without duplicate accounting', `nextVisible=${nextVisible}, answersCount=${answerCountCheck?.count}`);
        } else {
          fail('2008 Goldman Skip button / duplicate accounting', `nextVisible=${nextVisible}, consequenceVisible=${consequenceVisible}, answers=${JSON.stringify(answerCountCheck)}`);
        }
      } else {
        // Other chapters: if there's a curve, let's screenshot Ch12 (Dexter) after skip or settle
        const hasSkip = await page.locator('#simSkipBtn').isVisible().catch(() => false);
        if (hasSkip) {
          if (chNum === 12) {
            await page.waitForTimeout(1200);
          }
          await page.click('#simSkipBtn');
          await page.waitForTimeout(300);
        }
      }

      // Screenshot 3: Ch 05 (1958 House) post-selection
      if (chNum === 5) {
        await page.locator('#consequenceBox, .consequence-box, #nextChapterBtn').first().scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(200);
        await saveScreenshot(page, '03-desktop-zh-ch05-1958-house.png');
      }

      // Screenshot 6: Ch 12 (1993 Dexter Shoe) post-selection
      if (chNum === 12) {
        await page.locator('#timelineSimBox, #consequenceBox, .consequence-box').first().scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(200);
        await saveScreenshot(page, '06-desktop-zh-ch12-1993-dexter.png');
      }

      const imgResAfter = await checkImages(page, `${label}-after`);
      totalImagesChecked += imgResAfter.total;
      totalBrokenImages += imgResAfter.broken.length;
      if (!(await checkOverflow(page, `${label}-after`))) desktopOverflowIssues++;

      // Click Next Chapter
      await page.locator('#nextChapterBtn').click();

      // Screenshot 5: Capture transition overlay mid-frame when entering a crisis chapter (Ch 10 -> 1987 or Ch 14 -> 2008 or Ch 18 -> 2020)
      // Let's capture entering Ch 15 (2008 Financial Crisis) from Ch 14!
      if (chNum === 14 && !capturedTransition) {
        await page.waitForTimeout(160);
        const transVis = await page.evaluate(() => {
          const el = document.querySelector('#eraTransition');
          if (!el) return { exists: false };
          const st = getComputedStyle(el);
          return { exists: true, className: el.className, opacity: st.opacity, display: st.display, visibility: st.visibility };
        });
        await saveScreenshot(page, '05-desktop-zh-transition-mid.png');
        capturedTransition = true;
        if (parseFloat(transVis.opacity) > 0.1 && transVis.display !== 'none') {
          pass('Era transition overlay captured mid-frame', JSON.stringify(transVis));
        } else {
          warn('Era transition overlay opacity low at 160ms', JSON.stringify(transVis));
        }
        await page.waitForTimeout(450);
      } else {
        await page.waitForTimeout(580);
      }
    }

    if (totalBrokenImages === 0) {
      pass('All images loaded across all 20 chapters (desktop)', `${totalImagesChecked} image checks passed, 0 broken`);
    }
    if (desktopOverflowIssues === 0) {
      pass('No horizontal overflow across desktop 1440x900 (cover + 20 chapters)');
    }

    // =========================================================================
    // PHASE 2: END-GAME REPORT VERIFICATION (DESKTOP ZH)
    // =========================================================================
    await page.waitForSelector('#exportPosterBtn', { timeout: 5000 });
    await checkImages(page, 'desktop-zh-report');
    await checkOverflow(page, 'desktop-zh-report');

    // Check no null / undefined / NaN in report body text
    const badTokens = await page.evaluate(() => {
      const text = document.body.innerText;
      const matches = text.match(/\b(null|undefined|NaN)\b/g);
      return matches || [];
    });
    if (badTokens.length === 0) {
      pass('Report page contains no null / undefined / NaN text');
    } else {
      fail('Report page contains invalid tokens', `Found: ${JSON.stringify(badTokens)}`);
    }

    // Extract similarity & persona title from desktop report
    const originalReport = await page.evaluate(() => {
      const h1 = document.querySelector('h1')?.textContent?.trim() || '';
      const bodyText = document.body.innerText;
      const pctMatch = bodyText.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      const similarityText = pctMatch ? pctMatch[0].replace(/\s+/g, '') : '';
      const shareLinks = [...document.querySelectorAll('a.share-btn')].map((a) => ({
        text: a.textContent.trim(),
        href: a.getAttribute('href') || '',
      }));
      return { h1, similarityText, shareLinks, url: location.href };
    });
    results.details.originalReport = originalReport;

    // Verify 5 social share links (X, Facebook, LinkedIn, Reddit, WhatsApp)
    const platforms = [
      { name: 'X', host: 'twitter.com', needsSimInHref: true },
      { name: 'Facebook', host: 'facebook.com', needsSimInHref: false },
      { name: 'LinkedIn', host: 'linkedin.com', needsSimInHref: false },
      { name: 'Reddit', host: 'reddit.com', needsSimInHref: true },
      { name: 'WhatsApp', host: 'wa.me', needsSimInHref: true },
    ];
    let extractedShareUrl = '';
    const shareIssues = [];
    const shareNotes = [];

    for (const p of platforms) {
      const link = originalReport.shareLinks.find((l) => l.href.includes(p.host));
      if (!link) {
        shareIssues.push(`Missing ${p.name} link`);
        continue;
      }
      const decoded = decodeURIComponent(link.href);
      const hasEncodedUrl = link.href.includes('%3Fr%3D') || link.href.includes('?r=') || decoded.includes('?r=');
      const hasSim = decoded.includes(originalReport.similarityText) || decoded.includes('%');
      if (!hasEncodedUrl) {
        shareIssues.push(`${p.name} missing encoded ?r= URL`);
      }
      if (!hasSim) {
        if (p.needsSimInHref) {
          shareIssues.push(`${p.name} missing similarity data in href`);
        } else {
          shareNotes.push(`${p.name} sharer URL carries ?r= replay URL only (platform sharer spec accepts u/url param only, not custom text)`);
        }
      }
      if (!extractedShareUrl) {
        const m = decoded.match(/https?:\/\/127\.0\.0\.1:8765\/\?r=[a-zA-Z0-9_-]+(?:&l=(?:zh|en))?/);
        if (m) extractedShareUrl = m[0];
      }
    }

    if (shareIssues.length === 0) {
      pass('All 5 social share links (X/FB/LI/Reddit/WA) have valid hrefs', `Found ${originalReport.shareLinks.length} links; ${shareNotes.join('; ')}`);
    } else {
      fail('Social share links validation', shareIssues.join('; '));
    }

    // Download HD Poster PNG
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.click('#exportPosterBtn'),
    ]);
    const posterPath = path.join(SCREENSHOT_DIR, '10-downloaded-poster.png');
    await download.saveAs(posterPath);
    const pngInfo = readPngDimensions(posterPath);
    results.screenshots.push({ filename: '10-downloaded-poster.png', path: posterPath, bytes: pngInfo.bytes, width: pngInfo.width, height: pngInfo.height });
    if (pngInfo.validPng && pngInfo.width >= 800 && pngInfo.height >= 1000) {
      pass('HD Poster PNG downloaded & verified', `${pngInfo.width}x${pngInfo.height}px, ${pngInfo.bytes} bytes`);
    } else {
      fail('HD Poster PNG download verification', JSON.stringify(pngInfo));
    }

    // =========================================================================
    // PHASE 3: SHARE LINK REPLAY IN BRAND-NEW BLANK CONTEXT (NO LOCALSTORAGE)
    // =========================================================================
    if (!extractedShareUrl) {
      fail('Extract share replay URL (?r=...)', 'Could not extract ?r= URL from share links');
    } else {
      const replayCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const replayPage = await replayCtx.newPage();
      attachErrorListeners(replayPage, 'replay-blank-ctx');

      await replayPage.goto(extractedShareUrl, { waitUntil: 'networkidle' });
      await replayPage.waitForTimeout(500);

      const replayData = await replayPage.evaluate(() => {
        const h1 = document.querySelector('h1')?.textContent?.trim() || '';
        const pctMatch = document.body.innerText.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
        const similarityText = pctMatch ? pctMatch[0].replace(/\s+/g, '') : '';
        const hasExportBtn = Boolean(document.querySelector('#exportPosterBtn'));
        const storageLen = localStorage.length;
        return { h1, similarityText, hasExportBtn, storageLen };
      });
      results.details.replayData = { url: extractedShareUrl, ...replayData };

      if (
        replayData.hasExportBtn &&
        replayData.h1 === originalReport.h1 &&
        replayData.similarityText === originalReport.similarityText
      ) {
        pass('Share link (?r=...) replays identical report in blank context', `URL=${extractedShareUrl}, persona="${replayData.h1}", similarity=${replayData.similarityText}`);
      } else {
        fail('Share link replay mismatch', `Original=${JSON.stringify({ h1: originalReport.h1, sim: originalReport.similarityText })}, Replay=${JSON.stringify(replayData)}`);
      }
      await replayCtx.close();
    }

    await desktopCtx.close();

    // =========================================================================
    // PHASE 4: MOBILE (390x844) ENGLISH CHECKS + SCREENSHOTS 02 & 09
    // =========================================================================
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mPage = await mobileCtx.newPage();
    attachErrorListeners(mPage, 'mobile-en');

    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.click('#langEnBtn');
    await mPage.waitForTimeout(250);
    await checkOverflow(mPage, 'mobile-en-cover');

    // Check cover #startBtn height >= 44px
    const startBtnHeight = await mPage.locator('#startBtn').boundingBox();
    if (!startBtnHeight || startBtnHeight.height < 44) {
      fail('Mobile #startBtn touch height >= 44px', `height=${startBtnHeight?.height}`);
    }

    await mPage.click('#startBtn');
    await mPage.waitForTimeout(550);

    // Walk Ch 1 -> Ch 2 -> Ch 3 on mobile EN
    let mobileOverflowIssues = 0;
    for (let chNum = 1; chNum <= 3; chNum++) {
      await checkImages(mPage, `mobile-en-ch${chNum}`);
      if (!(await checkOverflow(mPage, `mobile-en-ch${chNum}`))) mobileOverflowIssues++;

      if (chNum === 3) {
        // Check mobile compact portrait topbar, no transform:scale(), and button touch heights >= 44px
        const mobileAudit = await mPage.evaluate(() => {
          const avatar = document.querySelector('#mobileAvatarWrap');
          const desktopFrame = document.querySelector('#desktopPortraitFrame');
          const avatarRect = avatar ? avatar.getBoundingClientRect() : null;
          const desktopRect = desktopFrame ? desktopFrame.getBoundingClientRect() : null;

          // Check transform: scale() on avatar & ancestors (ignore identity matrix(1, 0, 0, 1, 0, 0))
          let el = avatar;
          const scaleTransforms = [];
          while (el && el !== document.body) {
            const tf = getComputedStyle(el).transform;
            if (tf && tf !== 'none') {
              const m = tf.match(/matrix\(([^)]+)\)/);
              if (m) {
                const [a, b, c, d] = m[1].split(',').map((n) => parseFloat(n.trim()));
                if (Math.abs(a - 1) > 0.001 || Math.abs(d - 1) > 0.001 || Math.abs(b) > 0.001 || Math.abs(c) > 0.001) {
                  scaleTransforms.push({ tag: el.tagName, cls: el.className, transform: tf });
                }
              } else {
                scaleTransforms.push({ tag: el.tagName, cls: el.className, transform: tf });
              }
            }
            el = el.parentElement;
          }

          // Check primary buttons touch height
          const buttons = [...document.querySelectorAll('.option-card, .btn-primary, .btn-secondary')].map((b) => {
            const r = b.getBoundingClientRect();
            return { cls: b.className, text: b.textContent.trim().slice(0, 25), height: Math.round(r.height), visible: r.width > 0 && r.height > 0 };
          }).filter((b) => b.visible);

          return {
            avatarVisible: Boolean(avatarRect && avatarRect.width > 0 && avatarRect.height > 0),
            avatarSize: avatarRect ? `${Math.round(avatarRect.width)}x${Math.round(avatarRect.height)}` : null,
            desktopHidden: !desktopRect || (desktopRect.width === 0 && desktopRect.height === 0),
            scaleTransforms,
            buttons,
          };
        });

        if (mobileAudit.avatarVisible && mobileAudit.desktopHidden && mobileAudit.scaleTransforms.length === 0) {
          pass('Mobile compact portrait topbar & no transform:scale()', `avatar=${mobileAudit.avatarSize}, desktopHidden=${mobileAudit.desktopHidden}, scaleTransforms=0`);
        } else {
          fail('Mobile compact portrait topbar / transform check', JSON.stringify(mobileAudit));
        }

        const smallBtns = mobileAudit.buttons.filter((b) => b.height < 44);
        if (smallBtns.length === 0) {
          pass('Mobile primary buttons touch height >= 44px', `Checked ${mobileAudit.buttons.length} buttons, minHeight=${Math.min(...mobileAudit.buttons.map((b) => b.height))}px`);
        } else {
          fail('Mobile primary buttons touch height >= 44px', `Buttons < 44px: ${JSON.stringify(smallBtns)}`);
        }

        // Screenshot 2: Mobile EN Ch 3 (1950 age 20 young portrait)
        await saveScreenshot(mPage, '02-mobile-en-ch03-young.png');
        break;
      }

      // Advance to next chapter
      await mPage.locator('.option-card').first().click();
      await mPage.waitForTimeout(350);
      const hasSkip = await mPage.locator('#simSkipBtn').isVisible().catch(() => false);
      if (hasSkip) {
        await mPage.click('#simSkipBtn');
        await mPage.waitForTimeout(250);
      }
      await mPage.click('#nextChapterBtn');
      await mPage.waitForTimeout(580);
    }

    // Open the share URL with &l=en in mobile EN to capture Screenshot 9 (Mobile EN Report + Share)
    const mobileEnReportUrl = extractedShareUrl
      ? extractedShareUrl.replace(/&l=zh/, '&l=en') + (extractedShareUrl.includes('&l=') ? '' : '&l=en')
      : BASE_URL;
    await mPage.goto(mobileEnReportUrl, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(600);
    // Ensure EN is active
    if (await mPage.locator('#langEnBtn:not(.active)').count() > 0) {
      await mPage.click('#langEnBtn');
      await mPage.waitForTimeout(300);
    }
    if (!(await checkOverflow(mPage, 'mobile-en-report'))) mobileOverflowIssues++;
    await checkImages(mPage, 'mobile-en-report');

    // Check mobile report buttons touch height (share buttons + export + replay)
    const reportBtnAudit = await mPage.evaluate(() => {
      return [...document.querySelectorAll('.share-btn, #exportPosterBtn, #replayBtn')]
        .map((b) => {
          const r = b.getBoundingClientRect();
          return { id: b.id, cls: b.className, text: b.textContent.trim().slice(0, 25), height: Math.round(r.height), visible: r.width > 0 && r.height > 0 };
        })
        .filter((b) => b.visible);
    });
    const smallReportBtns = reportBtnAudit.filter((b) => b.height < 44);
    if (smallReportBtns.length === 0) {
      pass('Mobile report share & action buttons touch height >= 44px', `Checked ${reportBtnAudit.length} buttons`);
    } else {
      warn('Mobile report buttons < 44px', JSON.stringify(smallReportBtns));
    }

    // Screenshot 9: Mobile EN Report (fullPage)
    await saveScreenshot(mPage, '09-mobile-en-report-share.png', { fullPage: true });

    if (mobileOverflowIssues === 0) {
      pass('No horizontal overflow across mobile 390x844 (cover, ch1-ch3, report)');
    }

    await mobileCtx.close();

    // Final Console / PageError assertion
    if (results.consoleErrors.length === 0 && results.pageErrors.length === 0) {
      pass('Zero console.error and zero pageerror across entire test run');
    } else {
      fail('Runtime errors detected', `consoleErrors=${results.consoleErrors.length}, pageErrors=${results.pageErrors.length}`);
    }
  } finally {
    await browser.close();
  }

  console.log('\n================ QA SUMMARY ================');
  console.log(JSON.stringify(results, null, 2));
  if (results.failed.length > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('Fatal QA script error:', err);
  process.exit(1);
});
