import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/tmp/pw-qa/node_modules/playwright-core');

const BASE_URL = 'http://127.0.0.1:8765/';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = '/Users/kaze/buffett-life-interactive/qa/screenshots-v2';
const SCREENSHOT_V3_DIR = '/Users/kaze/buffett-life-interactive/qa/screenshots-v3';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
fs.mkdirSync(SCREENSHOT_V3_DIR, { recursive: true });

const results = [];
let hasFailure = false;

function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  if (!passed) hasFailure = true;
  const tag = passed ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail);
  return Boolean(condition);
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
        alt: img.alt,
        visible,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
    });
    const visibleImgs = imgs.filter((i) => i.visible);
    const brokenImgs = visibleImgs.filter((i) => !i.complete || i.naturalWidth <= 0);
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const bodyText = document.body.innerText || '';
    const badTokens = bodyText.match(/\b(null|undefined|NaN)\b/g) || [];
    return {
      visibleImgCount: visibleImgs.length,
      brokenImgs,
      scrollWidth,
      innerWidth,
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
    `${label}: 全文无 null/undefined/NaN`,
    health.badTokens.length === 0,
    health.badTokens.length ? `found: ${health.badTokens.join(', ')}` : 'clean'
  );
  if (trackers) {
    assert(
      `${label}: console.error === 0 & pageerror === 0`,
      trackers.consoleErrors.length === 0 && trackers.pageErrors.length === 0,
      `consoleErrors=${trackers.consoleErrors.length}, pageErrors=${trackers.pageErrors.length}`
    );
  }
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

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const globalTrackers = { consoleErrors: [], pageErrors: [], failedRequests: [] };

  function mergeTrackers(t) {
    globalTrackers.consoleErrors.push(...t.consoleErrors);
    globalTrackers.pageErrors.push(...t.pageErrors);
    globalTrackers.failedRequests.push(...t.failedRequests);
  }

  try {
    // =========================================================================
    // DESKTOP 1440x900 MAIN FLOW (Assertions 1, 2, 3, 4, 5)
    // =========================================================================
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await desktopCtx.newPage();
    const trackers = attachTrackers(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await waitForImagesLoaded(page);
    await page.waitForTimeout(300);

    // --- Assertion 2: Initial state (Age 0 / 1930, 3-column passport layout, no 12s curve canvas) ---
    const initialInfo = await page.evaluate(() => {
      const headerText = document.querySelector('header')?.innerText || '';
      const bodyText = document.body.innerText || '';
      const canvases = document.querySelectorAll('canvas').length;

      // Find most specific (smallest) container or heading by text
      const findBoxByText = (substr, preferSmallest = false) => {
        const els = Array.from(document.querySelectorAll('section, aside, article, main > div, [class*=col], [class*=panel], [class*=card], h2, h3, h4'));
        const matches = [];
        for (const el of els) {
          if (el.innerText && el.innerText.includes(substr)) {
            const r = el.getBoundingClientRect();
            if (r.width > 40 && r.width < 900 && r.height > 12) {
              matches.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cls: el.className, area: r.width * r.height });
            }
          }
        }
        if (!matches.length) return null;
        if (preferSmallest) {
          matches.sort((a, b) => a.area - b.area);
        }
        return matches[0];
      };

      const leftPassport = findBoxByText('身份记录');
      const leftStats = findBoxByText('状态面板');
      const centerSceneImg = document.querySelector('img[src*="scene-"]')?.getBoundingClientRect() || null;
      const centerLog = findBoxByText('人生纪录', true);
      const centerFocus = findBoxByText('今年的重心', true);
      const rightFamily = findBoxByText('家人与生活');
      const rightContemp = findBoxByText('在同一时代的人');
      const rightMap = findBoxByText('人生地图');

      return {
        headerText: headerText.replace(/\s+/g, ' '),
        hasAge0: headerText.includes('0 岁') || bodyText.includes('0 岁'),
        hasYear1930: headerText.includes('1930年') || bodyText.includes('1930'),
        hasPassportMRZ: bodyText.includes('P<USABUFFETT'),
        hasStats: bodyText.includes('状态面板') && bodyText.includes('健康') && bodyText.includes('幸福'),
        hasScene: Boolean(centerSceneImg),
        hasLifeLog: bodyText.includes('人生纪录'),
        hasFocus: bodyText.includes('今年的重心'),
        hasFamily: bodyText.includes('家人与生活'),
        hasContemp: bodyText.includes('在同一时代的人'),
        hasLifeMap: bodyText.includes('人生地图'),
        canvases,
        boxes: {
          leftPassport,
          leftStats,
          centerSceneY: centerSceneImg ? Math.round(centerSceneImg.y) : null,
          centerSceneX: centerSceneImg ? Math.round(centerSceneImg.x) : null,
          centerLog,
          centerFocus,
          rightFamily,
          rightContemp,
          rightMap,
        },
      };
    });

    assert(
      '初始状态从 0 岁 (1930年) 开始',
      initialInfo.hasAge0 && initialInfo.hasYear1930,
      `header="${initialInfo.headerText.slice(0, 80)}"`
    );

    const b = initialInfo.boxes;
    const is3Col =
      b.leftPassport &&
      b.centerLog &&
      b.rightFamily &&
      b.leftPassport.x < b.centerLog.x - 100 &&
      b.centerLog.x < b.rightFamily.x - 100;
    assert(
      '桌面端呈现三栏布局 (左栏护照+状态、中栏场景→纪录→重心、右栏家人+同代人+人生地图)',
      is3Col &&
        initialInfo.hasPassportMRZ &&
        initialInfo.hasStats &&
        initialInfo.hasScene &&
        initialInfo.hasLifeLog &&
        initialInfo.hasFocus &&
        initialInfo.hasFamily &&
        initialInfo.hasContemp &&
        initialInfo.hasLifeMap,
      `leftX=${b.leftPassport?.x}, centerX=${b.centerLog?.x}, rightX=${b.rightFamily?.x}`
    );

    const centerOrderOk =
      b.centerSceneY !== null &&
      b.centerLog &&
      b.centerFocus &&
      b.centerSceneY < b.centerLog.y &&
      b.centerLog.y < b.centerFocus.y;
    assert(
      '中栏纵向顺序为 场景图 → 人生纪录 → 今年的重心',
      centerOrderOk,
      `sceneY=${b.centerSceneY}, logY=${b.centerLog?.y}, focusY=${b.centerFocus?.y}`
    );

    assert(
      '首页无原 12 秒重合曲线 Canvas',
      initialInfo.canvases === 0,
      `canvas count=${initialInfo.canvases}`
    );

    await checkPageHealth(page, '桌面初始态(0岁/1930)', trackers);

    // --- Assertion 3: Fast-forward to Age 6 (1936), backfill 1930-1936, modal, focus pill, star toggle ---
    await page.click('#fastForwardBtn');
    await page.waitForTimeout(450);
    await waitForImagesLoaded(page);

    const age6State = await page.evaluate(() => {
      const headerText = document.querySelector('header')?.innerText || '';
      const modalOpen = Boolean(document.querySelector('#decisionModalRoot.open'));
      const modalOneliner = document.querySelector('.modal-oneliner')?.innerText?.trim() || '';
      const optionCount = document.querySelectorAll('#decisionModalRoot .option-card').length;
      const bodyText = document.body.innerText || '';
      const yearsPresent = ['1930', '1931', '1932', '1933', '1934', '1935', '1936'].filter((y) =>
        bodyText.includes(y)
      );
      return {
        headerText: headerText.replace(/\s+/g, ' '),
        isAge6: headerText.includes('6 岁') && headerText.includes('1936'),
        modalOpen,
        modalOneliner,
        optionCount,
        yearsPresent,
      };
    });

    assert(
      '点击「快转到下一个抉择 »」跳转到 6 岁 (1936年)',
      age6State.isAge6,
      `header="${age6State.headerText.slice(0, 80)}"`
    );
    assert(
      '沿途补记了 1930–1936 年的人生纪录',
      age6State.yearsPresent.length >= 6,
      `years found: ${age6State.yearsPresent.join(', ')}`
    );
    assert(
      '6 岁弹出抉择弹窗 (1 句速览 + 3 选 1)',
      age6State.modalOpen && age6State.modalOneliner.length > 5 && age6State.optionCount === 3,
      `modalOpen=${age6State.modalOpen}, options=${age6State.optionCount}, oneliner="${age6State.modalOneliner.slice(0, 40)}..."`
    );

    // Screenshot 2: 02-desktop-zh-decision-modal.png
    const ss2Path = path.join(SCREENSHOT_DIR, '02-desktop-zh-decision-modal.png');
    await page.screenshot({ path: ss2Path, fullPage: false });

    // Close modal via "稍后再选" to show the pending decision bar in the 3-column dashboard
    await page.click('#modalLaterBtn');
    await page.waitForTimeout(300);

    const pendingBarVisible = await page.evaluate(() => {
      const btn = document.querySelector('#expandDecisionBtn');
      return Boolean(btn && btn.offsetParent !== null);
    });
    assert(
      '关闭弹窗后中栏展示待办抉择提醒条 (#expandDecisionBtn)',
      pendingBarVisible,
      `pendingBarVisible=${pendingBarVisible}`
    );

    // Screenshot 1: 01-desktop-zh-3col-age6.png
    const ss1Path = path.join(SCREENSHOT_DIR, '01-desktop-zh-3col-age6.png');
    await page.screenshot({ path: ss1Path, fullPage: false });

    // Record 1936 market overlay + US market card S&P 500 value
    const market1936 = await page.evaluate(() => {
      const overlay = document.querySelector('.scene-market-overlay');
      const overlayHasSvg = Boolean(overlay && overlay.querySelector('svg'));
      const marketCard = document.querySelector('.market-card');
      const marketCardHasSvg = Boolean(marketCard && marketCard.querySelector('svg'));
      const spText = overlay?.querySelector('.scene-market-idx strong')?.innerText?.replace(/,/g, '') || '';
      const spVal = parseFloat(spText);
      return {
        hasOverlay: Boolean(overlay),
        overlayHasSvg,
        hasMarketCard: Boolean(marketCard),
        marketCardHasSvg,
        spText,
        spVal,
      };
    });
    assert(
      '1936年顶部场景图叠加 .scene-market-overlay 且含 SVG',
      market1936.hasOverlay && market1936.overlayHasSvg,
      `sp1936=${market1936.spText}`
    );
    assert(
      '1936年右栏「美国大盘 · 美股百年行情」(.market-card) 存在且含 SVG',
      market1936.hasMarketCard && market1936.marketCardHasSvg,
      `spVal1936=${market1936.spVal}`
    );

    // Test switching focus pill ("今年的重心")
    const focusSwitchResult = await page.evaluate(() => {
      const pills = Array.from(document.querySelectorAll('.focus-pill'));
      const beforeIdx = pills.findIndex((p) => p.classList.contains('active'));
      const targetIdx = beforeIdx === 1 ? 2 : 1;
      if (!pills[targetIdx]) return { ok: false, count: pills.length };
      pills[targetIdx].click();
      const afterPills = Array.from(document.querySelectorAll('.focus-pill'));
      const afterIdx = afterPills.findIndex((p) => p.classList.contains('active'));
      return { ok: afterIdx === targetIdx && afterIdx !== beforeIdx, beforeIdx, targetIdx, afterIdx };
    });
    assert(
      '点击重心小标签 (.focus-pill) 切换正常',
      focusSwitchResult.ok,
      JSON.stringify(focusSwitchResult)
    );

    // Test clicking a life log row to star it (☆ -> ★)
    const starResult = await page.evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('li, div, button, tr')).filter((el) => {
        const txt = el.innerText || '';
        return txt.includes('☆') && (txt.includes('193') || txt.includes('岁')) && el.children.length <= 5;
      });
      // Pick the most specific (smallest text length) row containing ☆
      candidates.sort((a, b) => a.innerText.length - b.innerText.length);
      const row = candidates[0];
      if (!row) return { ok: false, reason: 'no log row with ☆ found' };
      const before = row.innerText.trim().replace(/\s+/g, ' ');
      row.click();
      // Re-check document for ★
      const hasStarNow = document.body.innerText.includes('★');
      return { ok: hasStarNow, clickedText: before.slice(0, 60), hasStarNow };
    });
    assert(
      '点击人生纪录行加星标 ★ 正常',
      starResult.ok,
      JSON.stringify(starResult)
    );

    // Re-open decision modal and select choice #2 (historical Buffett choice)
    await page.click('#expandDecisionBtn');
    await page.waitForTimeout(250);
    await page.locator('#decisionModalRoot .option-card').nth(1).click();
    await page.waitForTimeout(300);

    // Handle post-decision feedback / continue button if modal stays open with outcome
    const afterChoiceState = await page.evaluate(() => {
      const modalOpen = Boolean(document.querySelector('#decisionModalRoot.open'));
      const btns = Array.from(document.querySelectorAll('#decisionModalRoot button'))
        .filter((b) => b.offsetParent !== null)
        .map((b) => ({ id: b.id, cls: b.className, text: b.innerText.trim() }));
      return { modalOpen, btns };
    });
    if (afterChoiceState.modalOpen) {
      const continueBtn = page
        .locator('#decisionModalRoot button:not([disabled]):not(.option-card)')
        .filter({ hasText: /继续|关闭|确认|Continue|Proceed/i })
        .first();
      if ((await continueBtn.count()) > 0 && (await continueBtn.isVisible())) {
        await continueBtn.click();
        await page.waitForTimeout(250);
      }
    }

    await checkPageHealth(page, '6岁抉择交互后', trackers);

    // --- Assertion 4: Fast-forward to 2008 (Age 78) ---
    let reached2008 = false;
    for (let step = 0; step < 100; step++) {
      const cur = await page.evaluate(() => {
        const header = document.querySelector('header')?.innerText || '';
        const modalOpen = Boolean(document.querySelector('#decisionModalRoot.open'));
        const hasEnabledOptions =
          document.querySelectorAll('#decisionModalRoot .option-card:not([disabled])').length > 0;
        const hasContinue = Array.from(
          document.querySelectorAll('#decisionModalRoot button:not([disabled]):not(.option-card)')
        ).some((b) => b.offsetParent !== null && /继续|关闭|确认|Continue|Proceed/i.test(b.innerText));
        return {
          is2008: header.includes('2008') || header.includes('78 岁'),
          is95: header.includes('2025') || header.includes('95 岁'),
          header: header.replace(/\s+/g, ' ').slice(0, 60),
          modalOpen,
          hasOptions: hasEnabledOptions,
          hasContinue,
        };
      });

      if (cur.is2008) {
        reached2008 = true;
        // If decision modal popped up at 2008, close via "稍后再选" so we can inspect & screenshot the 3-column dashboard
        if (cur.modalOpen) {
          const laterBtn = page.locator('#modalLaterBtn');
          if ((await laterBtn.count()) > 0 && (await laterBtn.isVisible())) {
            await laterBtn.click();
            await page.waitForTimeout(250);
          }
        }
        break;
      }
      if (cur.is95) break;

      if (cur.modalOpen) {
        if (cur.hasOptions) {
          await page.locator('#decisionModalRoot .option-card:not([disabled])').nth(1).click();
          await page.waitForTimeout(200);
        } else if (cur.hasContinue) {
          await page
            .locator('#decisionModalRoot button:not([disabled]):not(.option-card)')
            .filter({ hasText: /继续|关闭|确认|Continue|Proceed/i })
            .first()
            .click();
          await page.waitForTimeout(200);
        } else {
          await page.click('#modalLaterBtn');
          await page.waitForTimeout(200);
        }
      } else {
        await page.click('#fastForwardBtn');
        await page.waitForTimeout(250);
      }
    }

    await waitForImagesLoaded(page);
    await page.waitForTimeout(300);

    const age78Info = await page.evaluate(() => {
      const headerText = document.querySelector('header')?.innerText || '';
      const bodyText = document.body.innerText || '';
      const portrait = document.querySelector('img[src*="portrait-"]');
      const scene = document.querySelector('img[src*="scene-"]');
      const overlay = document.querySelector('.scene-market-overlay');
      const overlayHasSvg = Boolean(overlay && overlay.querySelector('svg'));
      const yoyEl = overlay?.querySelector('.scene-market-yoy');
      const yoyDown = Boolean(yoyEl && yoyEl.classList.contains('down'));
      const yoyText = yoyEl?.innerText?.trim() || '';
      const marketCard = document.querySelector('.market-card');
      const marketCardHasSvg = Boolean(marketCard && marketCard.querySelector('svg'));
      const hasZhaoDanyang = bodyText.includes('赵丹阳');
      const hasDuanYongping = bodyText.includes('段永平');
      return {
        headerText: headerText.replace(/\s+/g, ' '),
        isAge78: headerText.includes('78 岁') && headerText.includes('2008'),
        portraitSrc: portrait?.getAttribute('src') || '',
        portraitAlt: portrait?.alt || '',
        sceneSrc: scene?.getAttribute('src') || '',
        sceneAlt: scene?.alt || '',
        hasMunger: bodyText.includes('Charlie Munger'),
        hasSusan: bodyText.includes('Susan'),
        overlayHasSvg,
        yoyDown,
        yoyText,
        hasMarketCard: Boolean(marketCard),
        marketCardHasSvg,
        hasZhaoDanyang,
        hasDuanYongping,
      };
    });

    assert(
      '快转到 2008 年 (78 岁)',
      reached2008 && age78Info.isAge78,
      `header="${age78Info.headerText.slice(0, 70)}"`
    );
    assert(
      '78 岁左侧切换为高龄巴菲特肖像 (非 portrait-child.png)',
      Boolean(age78Info.portraitSrc) && !age78Info.portraitSrc.includes('portrait-child'),
      `portraitSrc="${age78Info.portraitSrc}", alt="${age78Info.portraitAlt}"`
    );
    assert(
      '2008 年中栏切换为 2008 银行危机场景图',
      Boolean(age78Info.sceneSrc) &&
        !age78Info.sceneSrc.includes('scene-depression') &&
        /(2008|crisis|bank)/i.test(age78Info.sceneSrc + ' ' + age78Info.sceneAlt),
      `sceneSrc="${age78Info.sceneSrc}", sceneAlt="${age78Info.sceneAlt}"`
    );
    assert(
      '2008 年场景图叠加暗红暴跌股市波动条 (.scene-market-overlay + SVG + .down)',
      age78Info.overlayHasSvg && age78Info.yoyDown,
      `yoy="${age78Info.yoyText}", down=${age78Info.yoyDown}`
    );
    assert(
      '2008 年人生纪录包含赵丹阳饭局与 2006 段永平饭局',
      age78Info.hasZhaoDanyang && age78Info.hasDuanYongping,
      `赵丹阳=${age78Info.hasZhaoDanyang}, 段永平=${age78Info.hasDuanYongping}`
    );
    assert(
      '2008 年右栏显示 Charlie Munger 与 Susan 且含美国大盘卡',
      age78Info.hasMunger && age78Info.hasSusan && age78Info.hasMarketCard && age78Info.marketCardHasSvg,
      `hasMunger=${age78Info.hasMunger}, hasSusan=${age78Info.hasSusan}, marketCard=${age78Info.hasMarketCard}`
    );

    await checkPageHealth(page, '78岁/2008危机态', trackers);

    // Screenshot 3 (v2) + v3 Screenshot 1: 01-desktop-zh-2008-market.png
    const ss3Path = path.join(SCREENSHOT_DIR, '03-desktop-zh-age78-2008.png');
    await page.screenshot({ path: ss3Path, fullPage: false });
    const ssV3_1Path = path.join(SCREENSHOT_V3_DIR, '01-desktop-zh-2008-market.png');
    await page.screenshot({ path: ssV3_1Path, fullPage: false });

    // --- Assertion 5: Test autoDecide ON + consecutive fast-forward clicks (must NOT stall!) up to 2020 (Age 90) & 2025 (Age 95) ---
    await page.click('#autoDecideBtn');
    await page.waitForTimeout(150);

    const autoFfAges = [78];
    let reached2020 = false;
    let market2020 = null;
    for (let step = 0; step < 25; step++) {
      const ffDisabled = await page.evaluate(() => Boolean(document.querySelector('#fastForwardBtn')?.disabled));
      if (ffDisabled) break;
      await page.click('#fastForwardBtn', { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(220);

      const st = await page.evaluate(() => {
        const hdr = document.querySelector('header')?.innerText || '';
        const m = hdr.match(/(\d+)\s*岁/);
        const age = m ? Number(m[1]) : 0;
        const bodyText = document.body.innerText || '';
        const overlay = document.querySelector('.scene-market-overlay');
        const spText = overlay?.querySelector('.scene-market-idx strong')?.innerText?.replace(/,/g, '') || '';
        const marketCard = document.querySelector('.market-card');
        return {
          age,
          is2020: hdr.includes('2020') || age === 90,
          hasSun2019: bodyText.includes('孙宇晨'),
          hasBtc2020: bodyText.includes('比特币') || bodyText.includes('午餐'),
          spText,
          spVal: parseFloat(spText),
          overlayHasSvg: Boolean(overlay && overlay.querySelector('svg')),
          marketCardHasSvg: Boolean(marketCard && marketCard.querySelector('svg')),
        };
      });

      if (st.age > autoFfAges[autoFfAges.length - 1]) {
        autoFfAges.push(st.age);
      }

      if (st.is2020 && !reached2020) {
        reached2020 = true;
        market2020 = st;
        await waitForImagesLoaded(page);
        await page.waitForTimeout(250);
        // v3 Screenshot 2: 02-desktop-zh-2020-sun-lunch.png
        const ssV3_2Path = path.join(SCREENSHOT_V3_DIR, '02-desktop-zh-2020-sun-lunch.png');
        await page.screenshot({ path: ssV3_2Path, fullPage: false });
      }

      if (st.age >= 95) break;
    }

    assert(
      'autoDecide 开启下连续点击「快转到下一个抉择 »」持续推进年份不卡死',
      autoFfAges.length >= 4 && autoFfAges[autoFfAges.length - 1] >= 90,
      `age progression: ${autoFfAges.join(' → ')}`
    );
    assert(
      '2020 年 (90岁) 人生纪录包含 2019 孙宇晨放鸽子 + 2020 补吃午餐/比特币钱包',
      Boolean(reached2020 && market2020?.hasSun2019 && market2020?.hasBtc2020),
      `reached2020=${reached2020}, 孙宇晨=${market2020?.hasSun2019}, 比特币/午餐=${market2020?.hasBtc2020}`
    );
    assert(
      '右栏美国大盘卡 2020 点位远高于 1936 (百年趋势抬升)',
      Boolean(market2020 && market2020.marketCardHasSvg && market2020.spVal > market1936.spVal * 10),
      `1936 S&P=${market1936.spVal} → 2020 S&P=${market2020?.spVal}`
    );

    // Turn off 自动抉择 if needed and ensure we enter the Final Report at Age 95 (2025)
    let reachedFinal = false;
    for (let step = 0; step < 30; step++) {
      const check = await page.evaluate(() => {
        const text = document.body.innerText || '';
        const hasRadar = document.querySelectorAll('svg polygon, svg path, canvas').length > 0;
        const modalOpen = Boolean(document.querySelector('#decisionModalRoot.open'));
        const hasOptions =
          document.querySelectorAll('#decisionModalRoot .option-card:not([disabled])').length > 0;
        const ffBtn = document.querySelector('#fastForwardBtn');
        const ffVisible = Boolean(ffBtn && ffBtn.offsetParent !== null && !ffBtn.disabled);
        const expandBtn = document.querySelector('#expandDecisionBtn');
        const expandVisible = Boolean(expandBtn && expandBtn.offsetParent !== null);
        const viewReportBtn = Array.from(document.querySelectorAll('button:not([disabled])')).find(
          (b) =>
            b.offsetParent !== null &&
            /查看《奥马哈终局号外》|查看.*报告|终局报告|完整报告|生成报告|Final Report|View.*Report/i.test(
              b.innerText
            )
        );
        const isReport =
          hasRadar &&
          (text.includes('相似度') || text.includes('Similarity')) &&
          !text.includes('你已完整走完沃伦·巴菲特 0–95 岁的一生');
        return {
          isReport,
          modalOpen,
          hasOptions,
          ffVisible,
          expandVisible,
          hasViewReportBtn: Boolean(viewReportBtn),
          viewReportText: viewReportBtn?.innerText?.trim() || '',
        };
      });

      if (check.isReport) {
        reachedFinal = true;
        break;
      }

      if (check.hasViewReportBtn) {
        await page
          .locator('button:not([disabled])')
          .filter({
            hasText:
              /查看《奥马哈终局号外》|查看.*报告|终局报告|完整报告|生成报告|Final Report|View.*Report/i,
          })
          .first()
          .click({ timeout: 3000 })
          .catch(() => {});
        await page.waitForTimeout(450);
        continue;
      }

      if (check.modalOpen) {
        if (check.hasOptions) {
          await page.locator('#decisionModalRoot .option-card:not([disabled])').nth(1).click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(120);
        } else {
          const btn = page
            .locator('#decisionModalRoot button:not([disabled]):not(.option-card)')
            .filter({ hasText: /继续|关闭|确认|查看|报告|Continue|Proceed/i })
            .first();
          if ((await btn.count()) > 0 && (await btn.isVisible())) {
            await btn.click({ timeout: 3000 }).catch(() => {});
          }
          await page.waitForTimeout(120);
        }
      } else if (check.expandVisible) {
        await page.click('#expandDecisionBtn', { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(120);
      } else if (check.ffVisible) {
        await page.click('#fastForwardBtn', { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(180);
      } else {
        await page.waitForTimeout(250);
      }
    }

    await waitForImagesLoaded(page);
    await page.waitForTimeout(400);

    // Scroll to top of report for clean first-screen capture
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    // Screenshot 5: 05-desktop-zh-final-report.png
    const ss5Path = path.join(SCREENSHOT_DIR, '05-desktop-zh-final-report.png');
    await page.screenshot({ path: ss5Path, fullPage: false });

    const reportInfo = await page.evaluate(() => {
      const text = document.body.innerText || '';
      const url = window.location.href;
      const simMatch = text.match(/(\d{1,3})\s*%/);
      const hasRadarSvg = document.querySelectorAll('svg polygon, svg path, svg circle').length > 0;
      const hasRadarCanvas = document.querySelectorAll('canvas').length > 0;
      // Find share buttons / links
      const shareEls = Array.from(document.querySelectorAll('button, a')).filter((el) => {
        if (el.offsetParent === null) return false;
        const t = (el.innerText + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.title || '') + ' ' + el.className).toLowerCase();
        return /(share|分享|微信|wechat|小红书|xhs|微博|weibo|twitter|x\b|linkedin|复制链接|copy|海报|poster|卡片|保存图片|download|whatsapp|telegram|reddit|facebook)/i.test(t);
      });
      const shareTexts = shareEls.map((e) => e.innerText.trim().replace(/\s+/g, ' ') || e.className);
      // Also check any explicit ?r= links in DOM or current URL
      const rLinks = Array.from(document.querySelectorAll('a[href*="?r="], input[value*="?r="]')).map(
        (el) => el.getAttribute('href') || el.value
      );
      return {
        url,
        hasSimilarity: Boolean(simMatch) && (text.includes('相似度') || text.includes('Similarity')),
        similarity: simMatch ? simMatch[0] : null,
        hasRadar: hasRadarSvg || hasRadarCanvas,
        radarDetail: `svg=${hasRadarSvg}, canvas=${hasRadarCanvas}`,
        shareCount: shareEls.length,
        shareTexts,
        rLinks,
      };
    });

    assert(
      '走完至 95 岁 (2025年) 进入终局报告页',
      reachedFinal,
      `url=${reportInfo.url}`
    );
    assert(
      '终局报告页显示巴菲特相似度',
      reportInfo.hasSimilarity,
      `similarity=${reportInfo.similarity}`
    );
    assert(
      '终局报告页渲染五维雷达图',
      reportInfo.hasRadar,
      reportInfo.radarDetail
    );
    assert(
      '终局报告页包含 7 大分享入口',
      reportInfo.shareCount >= 7,
      `count=${reportInfo.shareCount}, items=${JSON.stringify(reportInfo.shareTexts)}`
    );

    await checkPageHealth(page, '终局报告页(95岁/2025)', trackers);

    // Get ?r= share URL (from current URL, DOM, or by clicking Copy Link with clipboard intercepted)
    let replayUrl = reportInfo.url.includes('?r=') ? reportInfo.url : reportInfo.rLinks[0] || '';
    if (!replayUrl) {
      await page.evaluate(() => {
        window.__copiedText = '';
        if (navigator.clipboard) {
          navigator.clipboard.writeText = async (txt) => {
            window.__copiedText = txt;
          };
        }
      });
      const copyBtn = page
        .locator('button')
        .filter({ hasText: /复制链接|复制.*链接|Copy Link|分享链接/i })
        .first();
      if ((await copyBtn.count()) > 0) {
        await copyBtn.click();
        await page.waitForTimeout(250);
        const copied = await page.evaluate(() => window.__copiedText || window.location.href);
        if (copied && copied.includes('?r=')) {
          replayUrl = copied;
        }
      }
    }
    if (replayUrl && replayUrl.startsWith('?')) {
      replayUrl = BASE_URL + replayUrl;
    }

    assert(
      '终局报告可获取 ?r= 分享重放链接',
      Boolean(replayUrl && replayUrl.includes('?r=')),
      `replayUrl=${replayUrl || '(none)'}`
    );

    // Cross-context replay test
    if (replayUrl && replayUrl.includes('?r=')) {
      const replayCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      });
      const replayPage = await replayCtx.newPage();
      const replayTrackers = attachTrackers(replayPage);
      await replayPage.goto(replayUrl, { waitUntil: 'networkidle' });
      await waitForImagesLoaded(replayPage);
      await replayPage.waitForTimeout(400);

      const replayCheck = await replayPage.evaluate(() => {
        const text = document.body.innerText || '';
        const simMatch = text.match(/(\d{1,3})\s*%/);
        return {
          hasReport: text.includes('相似度') || text.includes('Similarity'),
          similarity: simMatch ? simMatch[0] : null,
          hasRadar: document.querySelectorAll('svg polygon, svg path, canvas').length > 0,
        };
      });

      assert(
        '?r= 链接跨上下文重放正常 (一致相似度 + 报告渲染)',
        replayCheck.hasReport &&
          replayCheck.hasRadar &&
          (!reportInfo.similarity || replayCheck.similarity === reportInfo.similarity),
        `expected=${reportInfo.similarity}, got=${replayCheck.similarity}, hasRadar=${replayCheck.hasRadar}`
      );
      await checkPageHealth(replayPage, '?r=跨上下文重放页', replayTrackers);
      mergeTrackers(replayTrackers);
      await replayCtx.close();
    }

    mergeTrackers(trackers);
    await desktopCtx.close();

    // =========================================================================
    // MOBILE 390x844 ENGLISH TEST (Assertion 6)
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
    await mPage.waitForTimeout(300);

    await mPage.click('#langEnBtn');
    await page.waitForTimeout(0).catch(() => {});
    await mPage.waitForTimeout(350);
    await waitForImagesLoaded(mPage);

    const mobileInfo = await mPage.evaluate(() => {
      const zhBtn = document.querySelector('#langZhBtn');
      const enBtn = document.querySelector('#langEnBtn');
      const zhRect = zhBtn?.getBoundingClientRect();
      const zhStyle = zhBtn ? getComputedStyle(zhBtn) : null;
      // Check text node rects inside #langZhBtn to verify zero line-wrapping
      let zhLineCount = 0;
      if (zhBtn) {
        const range = document.createRange();
        range.selectNodeContents(zhBtn);
        const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
        // Count distinct vertical lines (tolerance 4px)
        const ys = [];
        for (const r of rects) {
          if (!ys.some((y) => Math.abs(y - r.top) < 4)) ys.push(r.top);
        }
        zhLineCount = ys.length;
      }

      const bodyText = document.body.innerText || '';
      const isEnglish =
        bodyText.includes('Identity Record') ||
        bodyText.includes('Life Chronicle') ||
        bodyText.includes('Age') ||
        bodyText.includes('Health') ||
        bodyText.includes('Fast-forward') ||
        bodyText.includes('Skip to next');

      // Check single-column stacking: major cards should not sit side-by-side
      const leftCard = document.querySelector('[class*=passport], [class*=identity]')?.getBoundingClientRect();
      const sceneImg = document.querySelector('img[src*="scene-"]')?.getBoundingClientRect();
      const singleCol = !leftCard || !sceneImg || Math.abs(leftCard.x - sceneImg.x) < 40;

      return {
        isEnglish,
        zhText: zhBtn?.innerText?.trim(),
        zhWidth: zhRect ? Math.round(zhRect.width) : 0,
        zhHeight: zhRect ? Math.round(zhRect.height) : 0,
        zhWhiteSpace: zhStyle?.whiteSpace,
        zhLineCount,
        enActive: enBtn?.classList.contains('active'),
        singleCol,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });

    assert(
      '移动端 390×844 切换英文 (EN) 生效',
      mobileInfo.enActive && mobileInfo.isEnglish,
      `enActive=${mobileInfo.enActive}, isEnglish=${mobileInfo.isEnglish}`
    );
    assert(
      '移动端顶栏「中文」按钮不折行',
      mobileInfo.zhLineCount === 1 && mobileInfo.zhHeight <= 40,
      `zhText="${mobileInfo.zhText}", lines=${mobileInfo.zhLineCount}, size=${mobileInfo.zhWidth}x${mobileInfo.zhHeight}, whiteSpace=${mobileInfo.zhWhiteSpace}`
    );
    assert(
      '移动端单栏流式布局清晰可读',
      mobileInfo.singleCol,
      `singleCol=${mobileInfo.singleCol}`
    );

    await checkPageHealth(mPage, '移动端390×844英文版', mTrackers);

    // Screenshot 4: 04-mobile-en-390.png
    const ss4Path = path.join(SCREENSHOT_DIR, '04-mobile-en-390.png');
    await mPage.screenshot({ path: ss4Path, fullPage: false });

    mergeTrackers(mTrackers);
    await mobileCtx.close();

    // Global error summary assertion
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
  console.log(`SUMMARY: ${passedCount}/${results.length} assertions passed.`);
  console.log('Screenshots saved in:', SCREENSHOT_DIR);
  console.log('========================================');

  if (hasFailure) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('FATAL QA ERROR:', err);
  process.exit(1);
});
