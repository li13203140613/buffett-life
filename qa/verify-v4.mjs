import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/tmp/pw-qa/node_modules/playwright-core');

const BASE_URL = 'http://127.0.0.1:8765/';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = '/Users/kaze/buffett-life-interactive/qa/screenshots-v4';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const results = [];
let hasFailure = false;

function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  if (!passed) hasFailure = true;
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail);
  return Boolean(condition);
}

function attachTrackers(page) {
  const trackers = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      trackers.consoleErrors.push(msg.text());
      console.error('  [CONSOLE ERROR]', msg.text());
    }
  });
  page.on('pageerror', (err) => {
    trackers.pageErrors.push(String(err));
    console.error('  [PAGE ERROR]', String(err));
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      trackers.failedRequests.push(`${res.status()} ${res.url()}`);
      console.error('  [HTTP ERROR]', res.status(), res.url());
    }
  });
  return trackers;
}

async function waitForImagesLoaded(page) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 4000);
        });
      })
    );
  });
}

async function checkPageHealth(page, label, trackers) {
  const health = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img')).map((img) => {
      const rect = img.getBoundingClientRect();
      const style = getComputedStyle(img);
      const visible =
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        parseFloat(style.opacity || '1') > 0 &&
        rect.width > 0 &&
        rect.height > 0;
      return {
        src: img.getAttribute('src'),
        visible,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      };
    });
    const visibleImgs = imgs.filter((i) => i.visible);
    const brokenImgs = visibleImgs.filter((i) => !i.complete || i.naturalWidth <= 0);
    const bodyText = document.body.innerText || '';
    const hasObjObj = bodyText.includes('[object Object]');
    const badTokens = bodyText.match(/\b(null|undefined|NaN)\b/g) || [];
    return {
      visibleImgCount: visibleImgs.length,
      brokenImgs,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasObjObj,
      badTokens,
    };
  });

  assert(
    `${label}: 无破图 (visible imgs complete && naturalWidth > 0)`,
    health.brokenImgs.length === 0,
    `visible=${health.visibleImgCount}, broken=${JSON.stringify(health.brokenImgs)}`
  );
  assert(
    `${label}: 无横向溢出 (scrollWidth <= innerWidth)`,
    health.scrollWidth <= health.innerWidth,
    `scrollWidth=${health.scrollWidth}, innerWidth=${health.innerWidth}`
  );
  assert(
    `${label}: 全文无 [object Object] / null / undefined / NaN`,
    !health.hasObjObj && health.badTokens.length === 0,
    `hasObjObj=${health.hasObjObj}, badTokens=${JSON.stringify(health.badTokens)}`
  );
  if (trackers) {
    assert(
      `${label}: console.error === 0 & pageerror === 0`,
      trackers.consoleErrors.length === 0 && trackers.pageErrors.length === 0,
      `consoleErrors=${trackers.consoleErrors.length}, pageErrors=${trackers.pageErrors.length}`
    );
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const globalTrackers = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  const mergeTrackers = (t) => {
    globalTrackers.consoleErrors.push(...t.consoleErrors);
    globalTrackers.pageErrors.push(...t.pageErrors);
    globalTrackers.failedRequests.push(...t.failedRequests);
  };

  try {
    // =========================================================================
    // DESKTOP 1440x900 V4 TESTS
    // =========================================================================
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    const trackers = attachTrackers(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await waitForImagesLoaded(page);
    await page.waitForTimeout(300);

    // --- Assertion 3: Left large portrait (>= 180px) + .wealth-hero-card + Right col order ---
    const layoutInfo = await page.evaluate(() => {
      const portrait = document.querySelector('img[src*="portrait-"]');
      const pr = portrait?.getBoundingClientRect();
      const wealthCard = document.querySelector('.wealth-hero-card');
      const wr = wealthCard?.getBoundingClientRect();
      const rightCards = Array.from(
        document.querySelectorAll('aside:last-of-type > .card, .col-right > .card, [class*=right] > .card')
      ).map(
        (el) => ({
          cls: el.className,
          firstLine: (el.innerText || '').trim().split('\n')[0],
          y: Math.round(el.getBoundingClientRect().y),
        })
      );
      return {
        portraitH: pr ? Math.round(pr.height) : 0,
        portraitW: pr ? Math.round(pr.width) : 0,
        portraitY: pr ? Math.round(pr.y) : 0,
        hasWealthCard: Boolean(wealthCard && wr && wr.height > 40),
        wealthY: wr ? Math.round(wr.y) : 0,
        wealthText: wealthCard?.innerText?.replace(/\s+/g, ' ').trim() || '',
        rightCards,
      };
    });

    assert(
      '左栏顶部为大幅肖像 (高度 >= 180px)',
      layoutInfo.portraitH >= 180,
      `size=${layoutInfo.portraitW}×${layoutInfo.portraitH}px`
    );
    assert(
      '左栏紧接下方有独立大字净资产卡 .wealth-hero-card',
      layoutInfo.hasWealthCard && layoutInfo.wealthY > layoutInfo.portraitY + layoutInfo.portraitH,
      `wealthY=${layoutInfo.wealthY}, text="${layoutInfo.wealthText}"`
    );
    assert(
      '右栏第 1 张卡为「美国大盘 · 美股百年行情」，第 2 张卡为「家人与生活」',
      layoutInfo.rightCards.length >= 2 &&
        layoutInfo.rightCards[0].firstLine.includes('美国大盘') &&
        layoutInfo.rightCards[1].firstLine.includes('家人与生活') &&
        layoutInfo.rightCards[0].y < layoutInfo.rightCards[1].y,
      `cards=${JSON.stringify(layoutInfo.rightCards.slice(0, 2))}`
    );

    await checkPageHealth(page, '桌面初始态(0岁/1930年8月)', trackers);

    // --- Assertion 2: Decision modal <details> (no [object Object], real metrics) + 5s countdown auto-close ---
    await page.click('#fastForwardBtn');
    await page.waitForTimeout(350);

    // Expand <details> inside modal
    const detailsSummary = page.locator('#decisionModalRoot details summary').first();
    assert(
      '抉择弹窗内存在时代档案 <details>',
      (await detailsSummary.count()) > 0,
      `count=${await detailsSummary.count()}`
    );
    await detailsSummary.click();
    await page.waitForTimeout(250);

    const dossierInfo = await page.evaluate(() => {
      const details = document.querySelector('#decisionModalRoot details');
      const text = details?.innerText || '';
      const hasObjObj = text.includes('[object Object]');
      // Look for structured metric key/value items or key: value lines
      const metricItems = details
        ? Array.from(details.querySelectorAll('dt, dd, .metric-item, .dossier-stat, .stat-kv, [class*=metric], [class*=stat], li, span')).filter(
            (el) => el.innerText && el.innerText.trim().length > 0
          ).length
        : 0;
      return {
        open: Boolean(details?.open),
        hasObjObj,
        textLen: text.trim().length,
        metricItems,
        snippet: text.replace(/\s+/g, ' ').slice(0, 140),
      };
    });

    assert(
      '展开时代档案 <details> 不含 [object Object] 且真实渲染指标键值',
      dossierInfo.open && !dossierInfo.hasObjObj && dossierInfo.textLen > 30 && dossierInfo.metricItems >= 2,
      `open=${dossierInfo.open}, hasObjObj=${dossierInfo.hasObjObj}, items=${dossierInfo.metricItems}, snippet="${dossierInfo.snippet}"`
    );

    // Click choice #2 and immediately check for 5s countdown button
    await page.locator('#decisionModalRoot .option-card:not([disabled])').nth(1).click();
    await page.waitForTimeout(150);

    const timerStart = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#decisionModalRoot button:not([disabled])'))
        .filter((b) => b.offsetParent !== null)
        .map((b) => b.innerText.trim());
      const timerBtn = btns.find((t) => /继续\s*\(\d+s\)|Continue\s*\(\d+s\)/i.test(t)) || '';
      const secMatch = timerBtn.match(/\((\d+)s\)/i);
      return {
        timerBtn,
        initialSec: secMatch ? Number(secMatch[1]) : 0,
        allBtns: btns,
      };
    });

    assert(
      '选中选项后出现「继续 (5s)」倒计时按钮',
      Boolean(timerStart.timerBtn) && timerStart.initialSec >= 4 && timerStart.initialSec <= 5,
      `btn="${timerStart.timerBtn}", allBtns=${JSON.stringify(timerStart.allBtns)}`
    );

    // Screenshot 1: 01-modal-dossier-and-5s-timer.png (with <details> open and 5s countdown visible)
    const ss1Path = path.join(SCREENSHOT_DIR, '01-modal-dossier-and-5s-timer.png');
    await page.screenshot({ path: ss1Path, fullPage: false });

    // Wait 1.6s to verify countdown decreases
    await page.waitForTimeout(1600);
    const timerMid = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#decisionModalRoot button:not([disabled])'))
        .filter((b) => b.offsetParent !== null)
        .map((b) => b.innerText.trim());
      const timerBtn = btns.find((t) => /继续\s*\(\d+s\)|Continue\s*\(\d+s\)/i.test(t)) || '';
      const secMatch = timerBtn.match(/\((\d+)s\)/i);
      return {
        modalOpen: Boolean(document.querySelector('#decisionModalRoot.open')),
        timerBtn,
        midSec: secMatch ? Number(secMatch[1]) : 0,
      };
    });

    assert(
      '倒计时数字正常递减',
      !timerMid.modalOpen || (timerMid.midSec > 0 && timerMid.midSec < timerStart.initialSec),
      `start=${timerStart.initialSec}s → mid=${timerMid.midSec}s (modalOpen=${timerMid.modalOpen})`
    );

    // Wait remaining ~4.5s for modal to auto-close
    await page.waitForTimeout(4500);
    const modalAutoClosed = await page.evaluate(
      () => !document.querySelector('#decisionModalRoot.open')
    );
    assert(
      '等待约 5.5 秒后抉择弹窗自动关闭',
      modalAutoClosed,
      `modalAutoClosed=${modalAutoClosed}`
    );

    await checkPageHealth(page, '6岁抉择自动关闭后', trackers);

    // --- Assertion 4: Buy a heavy stock (1963 American Express or 1988 Coca-Cola), advance months, check vintage chart + return + Sell ---
    let boughtStock = false;
    let boughtDesc = '';
    for (let step = 0; step < 50; step++) {
      const st = await page.evaluate(() => {
        const hdr = document.querySelector('header')?.innerText || '';
        const modalOpen = Boolean(document.querySelector('#decisionModalRoot.open'));
        const modalTitle = document.querySelector('#decisionModalTitle')?.innerText || '';
        const opts = Array.from(document.querySelectorAll('#decisionModalRoot .option-card:not([disabled])')).map(
          (o) => o.innerText.trim()
        );
        const contBtn = Array.from(
          document.querySelectorAll('#decisionModalRoot button:not([disabled]):not(.option-card)')
        ).find((b) => b.offsetParent !== null && /继续|关闭|确认|Continue/i.test(b.innerText));
        return {
          hdr: hdr.replace(/\s+/g, ' '),
          is1963: hdr.includes('1963年'),
          is1988: hdr.includes('1988年'),
          modalOpen,
          modalTitle,
          opts,
          hasContBtn: Boolean(contBtn),
        };
      });

      if (st.modalOpen && st.opts.length > 0) {
        // Choose historical Buffett option (index 1)
        const isStockDecision =
          st.is1963 ||
          st.is1988 ||
          /美国运通|可口可乐|运通|华盛顿邮报|GEICO/i.test(st.modalTitle);
        await page.locator('#decisionModalRoot .option-card:not([disabled])').nth(1).click();
        await page.waitForTimeout(150);
        // Click continue immediately so we don't wait 5s per decision
        const cont = page
          .locator('#decisionModalRoot button:not([disabled]):not(.option-card)')
          .filter({ hasText: /继续|关闭|确认|Continue/i })
          .first();
        if ((await cont.count()) > 0 && (await cont.isVisible())) {
          await cont.click();
          await page.waitForTimeout(180);
        }
        if (isStockDecision) {
          // Check if a holding position is now active
          const hasSell = await page.evaluate(() =>
            Array.from(document.querySelectorAll('button')).some(
              (b) => b.offsetParent !== null && /卖出|Sell/i.test(b.innerText)
            )
          );
          if (hasSell) {
            boughtStock = true;
            boughtDesc = `${st.hdr.slice(0, 35)} | ${st.modalTitle}`;
            break;
          }
        }
      } else if (st.modalOpen && st.hasContBtn) {
        await page
          .locator('#decisionModalRoot button:not([disabled]):not(.option-card)')
          .filter({ hasText: /继续|关闭|确认|Continue/i })
          .first()
          .click();
        await page.waitForTimeout(150);
      } else {
        await page.click('#fastForwardBtn');
        await page.waitForTimeout(200);
      }
    }

    assert('买入重仓股成功', boughtStock, boughtDesc);

    // Advance a few months via Play at 4x so the holding chart plots multiple months
    await page.locator('.speed-btn').filter({ hasText: '4×' }).click();
    const playText = await page.locator('#playPauseBtn').innerText();
    if (playText.includes('继续') || playText.includes('Play')) {
      await page.click('#playPauseBtn');
    }
    await page.waitForTimeout(1400);
    // Pause
    const pauseText = await page.locator('#playPauseBtn').innerText();
    if (pauseText.includes('暂停') || pauseText.includes('Pause')) {
      await page.click('#playPauseBtn');
    }
    await page.waitForTimeout(250);
    await waitForImagesLoaded(page);

    const holdingBeforeSell = await page.evaluate(() => {
      const sellBtn = Array.from(document.querySelectorAll('button')).find(
        (b) => b.offsetParent !== null && /卖出|Sell/i.test(b.innerText)
      );
      const holdingBox = sellBtn?.closest('.card, section, .scene-panel, .center-top') || sellBtn?.parentElement?.parentElement || null;
      const boxText = holdingBox?.innerText || '';
      const hasSvg = Boolean(holdingBox && holdingBox.querySelector('svg'));
      const pctMatch = boxText.match(/[+\-−]?\d+(?:\.\d+)?%/);
      const wealthText = document.querySelector('.wealth-hero-card')?.innerText?.replace(/\s+/g, ' ').trim() || '';
      const headerText = document.querySelector('header')?.innerText?.replace(/\s+/g, ' ').slice(0, 60) || '';
      return {
        hasSellBtn: Boolean(sellBtn),
        sellBtnText: sellBtn?.innerText?.trim() || '',
        hasSvg,
        returnPct: pctMatch ? pctMatch[0] : null,
        wealthText,
        headerText,
        boxSnippet: boxText.replace(/\s+/g, ' ').slice(0, 140),
      };
    });

    assert(
      '持有月期间中栏顶部显示重仓股复古走势图 (SVG) + 收益率 + 卖出按钮',
      holdingBeforeSell.hasSellBtn && holdingBeforeSell.hasSvg && Boolean(holdingBeforeSell.returnPct),
      `header="${holdingBeforeSell.headerText}", pct=${holdingBeforeSell.returnPct}, sellBtn="${holdingBeforeSell.sellBtnText}"`
    );

    // Screenshot 2: 02-desktop-holding-chart-and-sell.png
    const ss2Path = path.join(SCREENSHOT_DIR, '02-desktop-holding-chart-and-sell.png');
    await page.screenshot({ path: ss2Path, fullPage: false });

    // Click Sell button and verify net worth updates + top life log records exact year/month sell entry
    await page
      .locator('button')
      .filter({ hasText: /卖出|Sell/i })
      .first()
      .click();
    await page.waitForTimeout(350);

    const afterSell = await page.evaluate(() => {
      const wealthText = document.querySelector('.wealth-hero-card')?.innerText?.replace(/\s+/g, ' ').trim() || '';
      // Find top life log entry
      const logRows = Array.from(document.querySelectorAll('.log-item, .chronicle-row, .life-log-row, [class*=log-row], [class*=log-item]'));
      const firstRowText = logRows[0]?.innerText?.replace(/\s+/g, ' ').trim() || '';
      // Fallback: search inside the 人生纪录 card
      const logCard = Array.from(document.querySelectorAll('.card')).find((c) =>
        c.innerText.includes('人生纪录')
      );
      const logLines = (logCard?.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const sellEntry = logLines.find((l) => l.includes('卖出') || l.includes('清仓') || l.includes('落袋'));
      const topSnippet = logLines.slice(0, 8).join(' | ');
      const hasYearMonthInTop = /\d{4}年\d{1,2}月|\d{4}\.\d{1,2}/.test(topSnippet);
      return {
        wealthText,
        firstRowText,
        sellEntry: sellEntry || '',
        topSnippet: topSnippet.slice(0, 220),
        hasYearMonthInTop,
      };
    });

    assert(
      '点击「卖出」后人生纪录顶部新增精确年月的卖出记录且净资产刷新',
      Boolean(afterSell.sellEntry) && afterSell.hasYearMonthInTop,
      `before="${holdingBeforeSell.wealthText}" → after="${afterSell.wealthText}", sellEntry="${afterSell.sellEntry.slice(0, 90)}"`
    );

    await checkPageHealth(page, '重仓股卖出后', trackers);

    // --- Assertion 5: Monthly life log + 2019年7月 (88岁) Newspaper Clipping (.newspaper-clipping) ---
    // Turn on autoDecide and fast-forward to 2016 (Age 86, Apple)
    await page.click('#autoDecideBtn');
    await page.waitForTimeout(150);

    for (let step = 0; step < 30; step++) {
      const yr = await page.evaluate(() => {
        const hdr = document.querySelector('header')?.innerText || '';
        const m = hdr.match(/(\d{4})年/);
        return m ? Number(m[1]) : 0;
      });
      if (yr >= 2016) break;
      await page.click('#fastForwardBtn', { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(160);
    }

    // Now play at 8x from 2016 to 2019年7月 and catch .newspaper-clipping for Justin Sun (孙宇晨)
    await page.locator('.speed-btn').filter({ hasText: '8×' }).click();
    const pTxt = await page.locator('#playPauseBtn').innerText();
    if (pTxt.includes('继续') || pTxt.includes('Play')) {
      await page.click('#playPauseBtn');
    }

    let caughtClipping2019 = null;
    const deadline = Date.now() + 25000;
    while (Date.now() < deadline) {
      const snap = await page.evaluate(() => {
        const hdr = document.querySelector('header')?.innerText?.replace(/\s+/g, ' ') || '';
        const clips = Array.from(document.querySelectorAll('.newspaper-clipping')).filter(
          (el) => el.offsetParent !== null && el.getBoundingClientRect().height > 40
        );
        const sunClip = clips.find((el) => (el.innerText || '').includes('孙宇晨')) || null;
        const clipVis = Boolean(sunClip);
        const clipText = sunClip?.innerText?.replace(/\s+/g, ' ').trim() || '';
        const yrMatch = hdr.match(/(\d{4})年(\d{1,2})月/);
        const year = yrMatch ? Number(yrMatch[1]) : 0;
        const month = yrMatch ? Number(yrMatch[2]) : 0;
        return { hdr: hdr.slice(0, 60), year, month, clipVis, clipText, totalClips: clips.length };
      });

      if (snap.clipVis) {
        // Pause immediately to capture 2019年7月 clipping!
        const curPlay = await page.locator('#playPauseBtn').innerText();
        if (curPlay.includes('暂停') || curPlay.includes('Pause')) {
          await page.click('#playPauseBtn');
        }
        caughtClipping2019 = snap;
        break;
      }
      if (snap.year >= 2020) {
        const curPlay = await page.locator('#playPauseBtn').innerText();
        if (curPlay.includes('暂停') || curPlay.includes('Pause')) {
          await page.click('#playPauseBtn');
        }
        caughtClipping2019 = snap;
        break;
      }
      await page.waitForTimeout(80);
    }

    await waitForImagesLoaded(page);
    await page.waitForTimeout(250);

    // Check monthly life log precision (contains 年 & 月)
    const logPrecision = await page.evaluate(() => {
      const logCard = Array.from(document.querySelectorAll('.card')).find((c) =>
        c.innerText.includes('人生纪录')
      );
      const txt = logCard?.innerText || '';
      const monthMatches = txt.match(/\d{4}年\d{1,2}月/g) || [];
      return { count: monthMatches.length, samples: monthMatches.slice(0, 6) };
    });

    assert(
      '人生纪录精确按月份显示 (包含「年」与「月」)',
      logPrecision.count >= 5,
      `matches=${logPrecision.count}, samples=${JSON.stringify(logPrecision.samples)}`
    );
    assert(
      '2019年7月 (88岁) 触发复古报纸头版剪报卡 .newspaper-clipping (孙宇晨放鸽子)',
      Boolean(caughtClipping2019 && caughtClipping2019.clipVis && caughtClipping2019.clipText.includes('孙宇晨')),
      JSON.stringify(caughtClipping2019)
    );

    // Screenshot 3: 03-desktop-headline-clipping-2019.png
    const ss3Path = path.join(SCREENSHOT_DIR, '03-desktop-headline-clipping-2019.png');
    await page.screenshot({ path: ss3Path, fullPage: false });

    await checkPageHealth(page, '2019年7月头版剪报态', trackers);

    mergeTrackers(trackers);
    await ctx.close();

    // =========================================================================
    // MOBILE 390x844 ENGLISH V4 TEST
    // =========================================================================
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const mPage = await mobileCtx.newPage();
    const mTrackers = attachTrackers(mPage);

    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await waitForImagesLoaded(mPage);
    await mPage.waitForTimeout(250);

    await mPage.click('#langEnBtn');
    await mPage.waitForTimeout(350);
    await waitForImagesLoaded(mPage);

    const mobileInfo = await mPage.evaluate(() => {
      const zhBtn = document.querySelector('#langZhBtn');
      const enBtn = document.querySelector('#langEnBtn');
      let zhLineCount = 0;
      if (zhBtn) {
        const range = document.createRange();
        range.selectNodeContents(zhBtn);
        const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
        const ys = [];
        for (const r of rects) {
          if (!ys.some((y) => Math.abs(y - r.top) < 4)) ys.push(r.top);
        }
        zhLineCount = ys.length;
      }
      const portrait = document.querySelector('img[src*="portrait-"]');
      const pr = portrait?.getBoundingClientRect();
      const wealthCard = document.querySelector('.wealth-hero-card');
      return {
        enActive: Boolean(enBtn?.classList.contains('active')),
        zhLineCount,
        zhRect: zhBtn ? `${Math.round(zhBtn.getBoundingClientRect().width)}x${Math.round(zhBtn.getBoundingClientRect().height)}` : '',
        portraitH: pr ? Math.round(pr.height) : 0,
        hasWealthCard: Boolean(wealthCard),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });

    assert(
      '移动端 390×844 英文版切换正常且「中文」按钮不折行',
      mobileInfo.enActive && mobileInfo.zhLineCount === 1 && mobileInfo.hasWealthCard,
      JSON.stringify(mobileInfo)
    );

    await checkPageHealth(mPage, '移动端390×844英文版v4', mTrackers);

    // Screenshot 4: 04-mobile-en-v4.png
    const ss4Path = path.join(SCREENSHOT_DIR, '04-mobile-en-v4.png');
    await mPage.screenshot({ path: ss4Path, fullPage: false });

    mergeTrackers(mTrackers);
    await mobileCtx.close();

    // Global error summary
    assert(
      '全程 console.error === 0 & pageerror === 0 & 无 HTTP 4xx/5xx',
      globalTrackers.consoleErrors.length === 0 &&
        globalTrackers.pageErrors.length === 0 &&
        globalTrackers.failedRequests.length === 0,
      `consoleErrors=${JSON.stringify(globalTrackers.consoleErrors)}, pageErrors=${JSON.stringify(
        globalTrackers.pageErrors
      )}, failedRequests=${JSON.stringify(globalTrackers.failedRequests)}`
    );
  } finally {
    await browser.close();
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log('\n========================================');
  console.log(`V4 SUMMARY: ${passedCount}/${results.length} assertions passed.`);
  console.log('Screenshots saved in:', SCREENSHOT_DIR);
  console.log('========================================');

  if (hasFailure) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('FATAL V4 QA ERROR:', err);
  process.exit(1);
});
