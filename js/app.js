(function () {
  const App = window.BuffettApp;
  const CHAPTERS = App.CHAPTERS;
  const Chronicle = App.Chronicle;
  const Scoring = App.Scoring;
  const Share = App.Share;
  const Poster = App.Poster;
  const LifeSimEngine = App.LifeSimEngine;

  const STORAGE_KEY = 'buffett_life_sim_v4';
  const SPEED_INTERVALS = { 1: 360, 2: 180, 4: 90, 8: 45 };
  const HEADLINE_PAUSE_MS = { 1: 2600, 2: 2600, 4: 1500, 8: 800 };

  const engine = new LifeSimEngine({
    chapters: CHAPTERS,
    chronicle: Chronicle,
    scoring: Scoring,
  });

  const ui = {
    lang: 'zh',
    view: 'sim', // 'sim' | 'report'
    playing: false,
    modalChapterId: null,
    modalResult: null, // { chapter, chosenOption } after choosing inside modal
    modalCountdown: null, // 5 -> 1 -> 0 auto-close countdown
    heroViewOverride: null, // null | 'stock' | 'scene'
    lastSpecialYear: null,
    reviewFilter: 'all',
    sharedMode: false,
    sharedAnswers: null,
    feedbackOpen: false,
    feedbackCategory: 'feature',
    feedbackMessage: '',
    feedbackContact: '',
    feedbackSubmitting: false,
    feedbackError: '',
    feedbackSuccess: false,
    reportTrackedKey: null,
  };

  let tickTimer = null;
  let autoDecideTimer = null;
  let modalCountdownTimer = null;
  let feedbackAutoCloseTimer = null;

  function trackEvent(name, params) {
    try {
      if (typeof window.trackBuffettEvent === 'function') {
        window.trackBuffettEvent(name, params || {});
      }
    } catch (_) {
      // Never block UI on analytics
    }
  }

  function formatYearMonth(year, month, lang) {
    const m = typeof month === 'number' && month >= 1 && month <= 12 ? month : 8;
    if (lang === 'zh') {
      return `${year}年${m}月`;
    }
    const shortMonths = (App.I18N.en.sim && App.I18N.en.sim.monthsShort) || [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return `${shortMonths[m - 1]} ${year}`;
  }

  function formatDossierItemHtml(item, lang) {
    if (item && typeof item === 'object') {
      const sep = lang === 'zh' ? '：' : ': ';
      return `<li><span class="dossier-k">${escapeHtml(item.k || '')}</span>${sep}<span class="dossier-v">${escapeHtml(item.v || '')}</span></li>`;
    }
    return `<li>${escapeHtml(String(item || ''))}</li>`;
  }

  function formatDossierStripHtml(items, lang) {
    const sep = lang === 'zh' ? '：' : ': ';
    return (items || [])
      .map((item) => {
        if (item && typeof item === 'object') {
          return `<span class="context-strip-item"><span class="context-strip-k">${escapeHtml(item.k || '')}</span>${sep}<span class="context-strip-v">${escapeHtml(item.v || '')}</span></span>`;
        }
        return `<span class="context-strip-item">${escapeHtml(String(item || ''))}</span>`;
      })
      .join('<span class="context-strip-sep" aria-hidden="true"> · </span>');
  }

  function shortLocationText(locStr, lang) {
    if (!locStr) return '';
    if (lang === 'zh') {
      const parts = String(locStr).split('·');
      return parts[parts.length - 1].trim().replace(/^内布拉斯加州/, '');
    }
    return String(locStr).replace(/,?\s*USA$/i, '').trim();
  }

  function formatStockPrice(currency, price) {
    const cur = currency || '$';
    if (price >= 1000) {
      return `${cur}${Math.round(price).toLocaleString('en-US')}`;
    }
    return `${cur}${Number(price).toFixed(2)}`;
  }

  App.formatDossierItemHtml = formatDossierItemHtml;

  function t(key) {
    return App.I18N[ui.lang][key];
  }

  function ts(key) {
    return App.I18N[ui.lang].sim[key];
  }

  function formatStr(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, (_, k) =>
      vars[k] !== undefined ? String(vars[k]) : ''
    );
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function saveProgress() {
    if (ui.sharedMode) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          lang: ui.lang,
          engine: engine.serialize(),
        })
      );
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.lang === 'zh' || parsed.lang === 'en') {
        ui.lang = parsed.lang;
      }
      if (parsed.engine) {
        engine.hydrate(parsed.engine);
      }
    } catch (_) {
      // Ignore corrupted localStorage
    }
  }

  function clearModalCountdown() {
    if (modalCountdownTimer) {
      clearInterval(modalCountdownTimer);
      modalCountdownTimer = null;
    }
    ui.modalCountdown = null;
  }

  function stopTimers() {
    if (tickTimer) {
      clearTimeout(tickTimer);
      tickTimer = null;
    }
    if (autoDecideTimer) {
      clearTimeout(autoDecideTimer);
      autoDecideTimer = null;
    }
  }

  function closeModalAndResume() {
    clearModalCountdown();
    ui.modalChapterId = null;
    ui.modalResult = null;
    const nextPending = engine.getPendingChapter();
    if (nextPending) {
      ui.modalChapterId = nextPending.id;
      render();
      return;
    }
    render();
    if (!engine.completed) {
      startTicker();
    }
  }

  function startModalCountdown() {
    clearModalCountdown();
    ui.modalCountdown = 5;
    modalCountdownTimer = setInterval(() => {
      if (!ui.modalChapterId || !ui.modalResult) {
        clearModalCountdown();
        return;
      }
      ui.modalCountdown -= 1;
      if (ui.modalCountdown <= 0) {
        closeModalAndResume();
        return;
      }
      const btn = document.getElementById('modalContinueBtn');
      if (btn) {
        btn.textContent = formatStr(ts('modalContinueCountdown'), { s: ui.modalCountdown });
      }
    }, 1000);
  }

  function scheduleAutoDecisionIfNeeded() {
    if (autoDecideTimer) {
      clearTimeout(autoDecideTimer);
      autoDecideTimer = null;
    }
    const pending = engine.getPendingChapter();
    if (!pending || !engine.autoDecide || ui.view !== 'sim') return;

    autoDecideTimer = setTimeout(() => {
      autoDecideTimer = null;
      const stillPending = engine.getPendingChapter();
      if (!stillPending || !engine.autoDecide) return;
      const optId = engine.pickAutoOption(stillPending);
      if (optId) {
        const res = engine.submitDecision(stillPending.id, optId);
        if (res.ok) {
          trackEvent('decision_made', {
            chapter_id: stillPending.id,
            option_id: optId,
            year: stillPending.year,
            age: stillPending.age,
            auto: true,
          });
        }
        if (res.openedHolding) {
          ui.heroViewOverride = null;
        }
        clearModalCountdown();
        ui.modalChapterId = null;
        ui.modalResult = null;
        saveProgress();
        render();
        if (engine.getPendingChapter()) {
          scheduleAutoDecisionIfNeeded();
        } else if (ui.playing && !engine.completed) {
          startTicker();
        }
      }
    }, 750);
  }

  function scheduleNextTick(delayMs) {
    if (tickTimer) {
      clearTimeout(tickTimer);
      tickTimer = null;
    }
    if (ui.view !== 'sim' || !ui.playing || engine.completed) return;

    tickTimer = setTimeout(() => {
      tickTimer = null;
      if (ui.view !== 'sim' || !ui.playing) return;

      const stepsThisTick = engine.speed === 8 ? 2 : 1;
      let res = null;
      let hitHeadline = false;

      for (let i = 0; i < stepsThisTick; i++) {
        res = engine.stepMonth();
        if (res.hasHeadline) hitHeadline = true;
        if (res.status !== 'advanced' || hitHeadline) break;
      }

      // Reset hero view override when entering a new special crisis/milestone year
      if (Chronicle.isSpecialSceneYear(engine.currentYear) && ui.lastSpecialYear !== engine.currentYear) {
        ui.lastSpecialYear = engine.currentYear;
        ui.heroViewOverride = null;
      }

      saveProgress();

      if (res.status === 'pending_decision') {
        if (engine.autoDecide) {
          render();
          scheduleAutoDecisionIfNeeded();
        } else {
          ui.playing = false;
          ui.modalChapterId = res.chapter.id;
          ui.modalResult = null;
          clearModalCountdown();
          render();
        }
        return;
      }

      if (res.status === 'completed') {
        ui.playing = false;
        stopTimers();
        render();
        return;
      }

      render();
      const baseDelay = SPEED_INTERVALS[engine.speed] || 360;
      const nextDelay = hitHeadline ? (HEADLINE_PAUSE_MS[engine.speed] || 2600) : baseDelay;
      scheduleNextTick(nextDelay);
    }, delayMs);
  }

  function startTicker() {
    stopTimers();
    if (ui.view !== 'sim' || engine.completed) {
      ui.playing = false;
      return;
    }

    const pending = engine.getPendingChapter();
    if (pending) {
      if (engine.autoDecide) {
        ui.playing = true;
        scheduleAutoDecisionIfNeeded();
        renderTopBar();
      } else {
        ui.playing = false;
        ui.modalChapterId = pending.id;
        ui.modalResult = null;
        clearModalCountdown();
        render();
      }
      return;
    }

    ui.playing = true;
    const ms = SPEED_INTERVALS[engine.speed] || 360;
    scheduleNextTick(ms);
    renderTopBar();
  }

  function pauseTicker() {
    ui.playing = false;
    stopTimers();
    renderTopBar();
  }

  function handlePlayPause() {
    if (ui.view !== 'sim') return;
    if (engine.completed) {
      ui.view = 'report';
      render();
      return;
    }
    if (ui.playing) {
      pauseTicker();
    } else {
      startTicker();
    }
  }

  function handleFastForward() {
    if (ui.view !== 'sim' || engine.completed) return;
    pauseTicker();
    clearModalCountdown();
    if (engine.autoDecide) {
      ui.modalChapterId = null;
      ui.modalResult = null;
    }
    const res = engine.fastForwardToNextDecision();
    if (Chronicle.isSpecialSceneYear(engine.currentYear)) {
      ui.lastSpecialYear = engine.currentYear;
      ui.heroViewOverride = null;
    }
    saveProgress();

    if (res.status === 'pending_decision') {
      if (engine.autoDecide) {
        ui.playing = true;
        render();
        scheduleAutoDecisionIfNeeded();
      } else {
        ui.modalChapterId = res.chapter.id;
        ui.modalResult = null;
        render();
      }
      return;
    }

    render();
  }

  function handleRestart() {
    pauseTicker();
    clearModalCountdown();
    ui.sharedMode = false;
    ui.sharedAnswers = null;
    ui.view = 'sim';
    ui.modalChapterId = null;
    ui.modalResult = null;
    ui.heroViewOverride = null;
    ui.lastSpecialYear = null;
    ui.reportTrackedKey = null;
    engine.reset();
    try {
      const cleanUrl = window.location.href.split('?')[0].split('#')[0];
      window.history.replaceState({}, '', cleanUrl);
    } catch (_) {
      // Ignore history errors on file://
    }
    saveProgress();
    render();
  }

  function setLang(lang) {
    if (lang !== 'zh' && lang !== 'en') return;
    ui.lang = lang;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    saveProgress();
    render();
  }

  function bindImgFallback(wrapId) {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return;
    const img = wrap.querySelector('img');
    if (!img) return;
    img.addEventListener('error', () => wrap.classList.add('img-fallback'));
    if (img.complete && img.naturalWidth === 0) {
      wrap.classList.add('img-fallback');
    }
  }

  /* =========================================================
     TOP BAR RENDERER (1in8b.life style)
     ========================================================= */
  function renderTopBar() {
    const topBar = document.getElementById('topBar');
    if (!topBar) return;

    const snap = engine.getSnapshot();
    const ageDisplay =
      ui.lang === 'zh'
        ? `${snap.age} ${ts('ageSuffix')}`
        : `Age ${snap.age}`;
    const ymText = formatYearMonth(snap.currentYear, snap.currentMonth, ui.lang);
    const yearDisplay = `${ymText} · ${ts('personName')}`;
    const currentMonthNum =
      typeof snap.currentMonth === 'number' && snap.currentMonth >= 1 && snap.currentMonth <= 12
        ? snap.currentMonth
        : 8;
    const yearProgressPct = ((currentMonthNum / 12) * 100).toFixed(1);

    const hasUpcomingDecision = Boolean(snap.pendingChapter || snap.nextUpcomingChapter);
    const ffLabel = hasUpcomingDecision ? ts('ffDecision') : ts('ffFinish');

    const controlsHtml =
      ui.view === 'sim'
        ? `
          <div class="topbar-controls">
            <button id="playPauseBtn" class="ctrl-btn primary" type="button" ${snap.completed ? 'disabled' : ''}>
              ${escapeHtml(ui.playing ? ts('pause') : ts('play'))}
            </button>
            <div class="speed-group" role="group" aria-label="Playback speed">
              ${[1, 2, 4, 8]
                .map(
                  (spd) =>
                    `<button class="speed-btn ${snap.speed === spd ? 'active' : ''}" data-speed="${spd}" type="button">${spd}×</button>`
                )
                .join('')}
            </div>
            <button id="fastForwardBtn" class="ctrl-btn accent-ff" type="button" ${snap.completed ? 'disabled' : ''}>
              ${escapeHtml(ffLabel)}
            </button>
            <button id="autoDecideBtn" class="ctrl-btn ${snap.autoDecide ? 'toggle-on' : ''}" type="button" aria-pressed="${snap.autoDecide ? 'true' : 'false'}">
              ${snap.autoDecide ? '● ' : '○ '}${escapeHtml(ts('autoDecide'))}
            </button>
          </div>
        `
        : '';

    const reportToggleBtn =
      ui.view === 'report'
        ? `<button id="backToSimBtn" class="ctrl-btn" type="button">${escapeHtml(ts('backToLife'))}</button>`
        : snap.completed
        ? `<button id="openReportTopBtn" class="ctrl-btn primary" type="button">${escapeHtml(ts('viewReport'))}</button>`
        : '';

    topBar.innerHTML = `
      <div class="topbar-inner">
        <div class="topbar-left">
          <button id="brandHomeBtn" class="brand-pill" type="button">
            <span class="brand-dot" aria-hidden="true"></span>
            <span>${escapeHtml(ts('brand'))}</span>
          </button>
          <span class="age-hero">${escapeHtml(ageDisplay)}</span>
          <div class="topbar-meta">
            <span class="year-meta">${escapeHtml(yearDisplay)}</span>
            <div class="year-progress-track" aria-hidden="true">
              <div class="year-progress-fill" style="width:${yearProgressPct}%"></div>
            </div>
          </div>
        </div>

        ${controlsHtml}

        <div class="topbar-right">
          <div class="lang-switch" role="group" aria-label="Language switcher">
            <button id="langZhBtn" class="lang-btn ${ui.lang === 'zh' ? 'active' : ''}" type="button">中文</button>
            <button id="langEnBtn" class="lang-btn ${ui.lang === 'en' ? 'active' : ''}" type="button">EN</button>
          </div>
          <button id="restartTopBtn" class="ctrl-btn" type="button">${escapeHtml(ts('restart'))}</button>
          <button id="feedbackTopBtn" class="ctrl-btn feedback-top-btn" type="button">${escapeHtml(ts('feedbackBtn'))}</button>
          ${reportToggleBtn}
        </div>
      </div>
    `;

    // Bind top bar events
    const brandBtn = document.getElementById('brandHomeBtn');
    if (brandBtn) {
      brandBtn.addEventListener('click', () => {
        if (ui.view === 'report' && !ui.sharedMode) {
          ui.view = 'sim';
          render();
        }
      });
    }

    const playBtn = document.getElementById('playPauseBtn');
    if (playBtn) playBtn.addEventListener('click', handlePlayPause);

    topBar.querySelectorAll('.speed-btn[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spd = Number(btn.getAttribute('data-speed'));
        engine.setSpeed(spd);
        saveProgress();
        if (ui.playing) {
          startTicker();
        } else {
          renderTopBar();
        }
      });
    });

    const ffBtn = document.getElementById('fastForwardBtn');
    if (ffBtn) ffBtn.addEventListener('click', handleFastForward);

    const autoBtn = document.getElementById('autoDecideBtn');
    if (autoBtn) {
      autoBtn.addEventListener('click', () => {
        engine.toggleAutoDecide();
        saveProgress();
        renderTopBar();
        if (engine.autoDecide && engine.getPendingChapter()) {
          ui.modalChapterId = null;
          renderModal();
          scheduleAutoDecisionIfNeeded();
        }
      });
    }

    document.getElementById('langZhBtn').addEventListener('click', () => setLang('zh'));
    document.getElementById('langEnBtn').addEventListener('click', () => setLang('en'));
    document.getElementById('restartTopBtn').addEventListener('click', handleRestart);
    const feedbackTopBtn = document.getElementById('feedbackTopBtn');
    if (feedbackTopBtn) feedbackTopBtn.addEventListener('click', openFeedbackModal);
    syncFooterFeedbackLink();

    const openReportTopBtn = document.getElementById('openReportTopBtn');
    if (openReportTopBtn) {
      openReportTopBtn.addEventListener('click', () => {
        pauseTicker();
        ui.view = 'report';
        render();
      });
    }

    const backToSimBtn = document.getElementById('backToSimBtn');
    if (backToSimBtn) {
      backToSimBtn.addEventListener('click', () => {
        ui.sharedMode = false;
        ui.view = 'sim';
        render();
      });
    }
  }

  function formatIndexPoint(val) {
    if (val >= 1000) {
      return Math.round(val).toLocaleString('en-US');
    }
    return val >= 100 ? val.toFixed(1) : val.toFixed(1);
  }

  function formatYoyPct(yoy) {
    const sign = yoy > 0 ? '+' : '';
    return `${sign}${yoy.toFixed(1)}%`;
  }

  function formatSince1930(sp500) {
    const base = Chronicle.US_MARKET_HISTORY[0].sp500 || 15.3;
    const mult = sp500 / base;
    if (mult >= 100) return `${Math.round(mult)}×`;
    return `${mult.toFixed(1)}×`;
  }

  function buildRecentMarketSparklineSvg(historyUpToYear) {
    const slice = historyUpToYear.slice(-12);
    const W = 112;
    const H = 26;
    const padX = 3;
    const padY = 4;
    const latest = slice[slice.length - 1];
    const strokeColor = latest && latest.yoy < 0 ? '#e38d93' : '#8fd4ad';

    if (slice.length === 1) {
      const y = H / 2;
      return `
        <svg class="scene-sparkline-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
          <line x1="${padX}" y1="${y}" x2="${W - padX}" y2="${y}" stroke="${strokeColor}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="2 2" />
          <circle cx="${W - padX}" cy="${y}" r="2.4" fill="${strokeColor}" />
        </svg>
      `;
    }

    const vals = slice.map((d) => d.sp500);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(0.01, maxV - minV);

    const coords = slice.map((d, i) => {
      const x = padX + (i / (slice.length - 1)) * (W - padX * 2);
      const y = H - padY - ((d.sp500 - minV) / span) * (H - padY * 2);
      return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });

    const polyPoints = coords.map(([x, y]) => `${x},${y}`).join(' ');
    const areaPoints = `${coords[0][0]},${H - 1} ${polyPoints} ${coords[coords.length - 1][0]},${H - 1}`;
    const [lastX, lastY] = coords[coords.length - 1];

    return `
      <svg class="scene-sparkline-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
        <polygon points="${areaPoints}" fill="${strokeColor}" fill-opacity="0.16" />
        <polyline points="${polyPoints}" fill="none" stroke="${strokeColor}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${lastX}" cy="${lastY}" r="2.3" fill="${strokeColor}" />
      </svg>
    `;
  }

  function buildCenturyMarketChartSvg(historyUpToYear) {
    const W = 258;
    const H = 74;
    const padX = 6;
    const padTop = 8;
    const padBottom = 16;
    const plotH = H - padTop - padBottom;
    const latest = historyUpToYear[historyUpToYear.length - 1];
    const strokeColor = latest && latest.yoy < 0 ? '#8f3544' : '#184231';
    const fillColor = latest && latest.yoy < 0 ? 'rgba(143, 53, 68, 0.12)' : 'rgba(24, 66, 49, 0.12)';

    // Use log10 scale so 1930s-1970s growth and 1980s-2025 compounding are both clearly readable
    const logVals = historyUpToYear.map((d) => Math.log10(Math.max(1, d.sp500)));
    const minLog = Math.min(Math.log10(6.5), ...logVals);
    const maxLog = Math.max(Math.log10(22), ...logVals);
    const span = Math.max(0.1, maxLog - minLog);
    const baseLog = Math.log10(Chronicle.US_MARKET_HISTORY[0].sp500);
    const baseY = Number((padTop + plotH - ((baseLog - minLog) / span) * plotH).toFixed(1));

    const coords = historyUpToYear.map((d, i) => {
      const denom = Math.max(1, historyUpToYear.length - 1);
      const x = historyUpToYear.length === 1
        ? W - padX
        : padX + (i / denom) * (W - padX * 2);
      const lv = Math.log10(Math.max(1, d.sp500));
      const y = padTop + plotH - ((lv - minLog) / span) * plotH;
      return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });

    const [lastX, lastY] = coords[coords.length - 1];
    const polyHtml =
      coords.length > 1
        ? `
          <polygon points="${coords[0][0]},${padTop + plotH} ${coords.map(([x, y]) => `${x},${y}`).join(' ')} ${lastX},${padTop + plotH}" fill="${fillColor}" />
          <polyline points="${coords.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        `
        : `<line x1="${padX}" y1="${lastY}" x2="${W - padX}" y2="${lastY}" stroke="${strokeColor}" stroke-width="1.5" stroke-dasharray="3 2" />`;

    return `
      <svg class="market-century-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="S&P 500 1930 to ${latest.year}">
        <line x1="${padX}" y1="${baseY}" x2="${W - padX}" y2="${baseY}" stroke="#cdd1c8" stroke-width="1" stroke-dasharray="2.5 2.5" />
        ${polyHtml}
        <circle cx="${lastX}" cy="${lastY}" r="3" fill="${strokeColor}" stroke="#ffffff" stroke-width="1.2" />
        <text x="${padX}" y="${H - 3}" fill="#7b8278" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">1930</text>
        <text x="${W - padX}" y="${H - 3}" text-anchor="end" fill="#4e544c" font-size="9.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${latest.year}</text>
      </svg>
    `;
  }

  function buildHoldingChartSvg(holding) {
    const W = 560;
    const H = 164;
    const padL = 48;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = holding.points || [];
    const buyP = Math.max(0.01, holding.buyPrice);
    const pctSeries = pts.map((p) => ((p.price - buyP) / buyP) * 100);
    if (pctSeries.length === 0) pctSeries.push(0);

    const minRaw = Math.min(0, ...pctSeries);
    const maxRaw = Math.max(0, ...pctSeries);
    const padSpan = Math.max(12, (maxRaw - minRaw) * 0.16);
    const yMin = minRaw - padSpan * 0.5;
    const yMax = maxRaw + padSpan;
    const ySpan = Math.max(1, yMax - yMin);

    const mapY = (pct) => Number((padT + plotH - ((pct - yMin) / ySpan) * plotH).toFixed(1));
    const zeroY = mapY(0);

    const isDown = (holding.pnlPct || 0) < 0;
    const strokeColor = isDown ? '#8f3544' : '#184231';
    const gradId = `holdingFill_${holding.id}`;
    const fillTop = isDown ? 'rgba(143, 53, 68, 0.22)' : 'rgba(24, 66, 49, 0.20)';
    const fillBot = isDown ? 'rgba(143, 53, 68, 0.01)' : 'rgba(24, 66, 49, 0.01)';

    const coords = pctSeries.map((pct, i) => {
      const x =
        pctSeries.length === 1
          ? padL + plotW * 0.15
          : padL + (i / (pctSeries.length - 1)) * plotW;
      return [Number(x.toFixed(1)), mapY(pct)];
    });

    const [lastX, lastY] = coords[coords.length - 1];
    const polyPoints = coords.map(([x, y]) => `${x},${y}`).join(' ');
    const areaPoints = `${coords[0][0]},${padT + plotH} ${polyPoints} ${lastX},${padT + plotH}`;

    // Y-axis ticks (top, zero, bottom)
    const fmtTick = (v) => {
      const rounded = Math.round(v);
      return `${rounded > 0 ? '+' : ''}${rounded}%`;
    };
    const ticks = [
      { y: padT + 2, label: fmtTick(yMax) },
      { y: zeroY, label: '0%' },
      { y: padT + plotH, label: fmtTick(yMin) },
    ];
    // Avoid overlapping labels if 0% is close to top/bottom
    const filteredTicks = ticks.filter((tk, idx) => {
      if (idx === 1) return true;
      return Math.abs(tk.y - zeroY) > 16;
    });

    const tickHtml = filteredTicks
      .map(
        (tk) =>
          `<text x="${padL - 6}" y="${(tk.y + 3).toFixed(1)}" text-anchor="end" fill="#7b8278" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(tk.label)}</text>`
      )
      .join('');

    const startLabel = pts[0] ? pts[0].label : '';
    const endLabel = pts[pts.length - 1] ? pts[pts.length - 1].label : '';

    return `
      <svg class="holding-chart-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${escapeHtml(holding.ticker)} live chart">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${fillTop}" />
            <stop offset="100%" stop-color="${fillBot}" />
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#eceee8" stroke-width="1" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#e2e4de" stroke-width="1" />
        <line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="#b8beb4" stroke-width="1.2" stroke-dasharray="4 3" />
        ${tickHtml}
        ${
          coords.length > 1
            ? `
              <polygon points="${areaPoints}" fill="url(#${gradId})" />
              <polyline points="${polyPoints}" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            `
            : `<line x1="${padL}" y1="${zeroY}" x2="${lastX}" y2="${lastY}" stroke="${strokeColor}" stroke-width="2" />`
        }
        <circle cx="${lastX}" cy="${lastY}" r="4" fill="${strokeColor}" stroke="#ffffff" stroke-width="1.6" />
        <text x="${padL}" y="${H - 5}" fill="#7b8278" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(startLabel)}</text>
        <text x="${W - padR}" y="${H - 5}" text-anchor="end" fill="#4e544c" font-size="10" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(endLabel)}</text>
      </svg>
    `;
  }

  /* =========================================================
     3-COLUMN SIMULATOR DASHBOARD RENDERER
     ========================================================= */
  function renderDashboard() {
    const snap = engine.getSnapshot();
    const lang = ui.lang;
    const identity = Chronicle.getIdentityForYear(snap.currentYear);
    const portraitSrc = Chronicle.getPortraitForAge(snap.age);
    const sceneInfo = Chronicle.getSceneForYear(snap.currentYear, snap.pendingChapter);
    const familyInfo = Chronicle.getFamilyForYear(snap.currentYear, snap.stats.knowledge);
    const contemporaries = Chronicle.getContemporariesForYear(snap.currentYear);
    const focusOptions = Chronicle.getFocusOptionsForAge(snap.age);
    const market = Chronicle.getMarketForYear(snap.currentYear);
    const marketHistory = Chronicle.getMarketHistoryUpTo(snap.currentYear);
    const tagLabels = ts('tagLabels') || {};

    const wealthText = Scoring.formatWealth(snap.wealth, lang);
    const moodBadge = (App.I18N[lang].moodBadges || {})[sceneInfo.mood] || '';
    const isCrisisMood = ['depression', 'crash', 'crisis2008', 'covid2020'].includes(sceneInfo.mood);
    const marketDirClass = market.yoy < 0 ? 'down' : market.yoy > 0 ? 'up' : 'flat';
    const recentSparkSvg = buildRecentMarketSparklineSvg(marketHistory);
    const centuryChartSvg = buildCenturyMarketChartSvg(marketHistory);
    const cityShort = shortLocationText(identity.location[lang], lang);
    const portraitBadgeText =
      lang === 'zh'
        ? `${snap.currentYear} · ${snap.age}岁 · ${cityShort}`
        : `${snap.currentYear} · Age ${snap.age} · ${cityShort}`;

    // Determine middle-top hero display mode: 'stock' vs 'scene'
    const holdings = Array.isArray(snap.holdings) ? snap.holdings : [];
    const hasHolding = holdings.length > 0 && Boolean(snap.activeHolding && !snap.activeHolding.sold);
    const isSpecialYear = Chronicle.isSpecialSceneYear(snap.currentYear);
    const defaultHeroMode = hasHolding && !isSpecialYear ? 'stock' : 'scene';
    const heroMode = hasHolding ? ui.heroViewOverride || defaultHeroMode : 'scene';
    const stockTabLabel =
      holdings.length > 1 ? `${ts('viewTabStock')} (${holdings.length})` : ts('viewTabStock');

    const viewToggleHtml = hasHolding
      ? `
        <div class="hero-view-toggle" role="group" aria-label="View toggle">
          <button class="hero-toggle-btn ${heroMode === 'stock' ? 'active' : ''}" data-hero-mode="stock" type="button">${escapeHtml(stockTabLabel)}</button>
          <button class="hero-toggle-btn ${heroMode === 'scene' ? 'active' : ''}" data-hero-mode="scene" type="button">${escapeHtml(ts('viewTabScene'))}</button>
        </div>
      `
      : '';

    let middleHeroHtml = '';
    if (heroMode === 'stock' && hasHolding) {
      const h = snap.activeHolding;
      const pnl = typeof h.pnlPct === 'number' ? h.pnlPct : 0;
      const pnlSign = pnl > 0 ? '+' : '';
      const pnlText = `${pnlSign}${pnl.toFixed(1)}%`;
      const pnlClass = pnl < 0 ? 'down' : pnl > 0 ? 'up' : 'flat';
      const costStr = formatStockPrice(h.currency, h.buyPrice);
      const currStr = formatStockPrice(h.currency, h.currentPrice);
      const buyYm = formatYearMonth(h.buyYear, h.buyMonth, lang);
      const nowYm = formatYearMonth(snap.currentYear, snap.currentMonth, lang);
      const holdingChartSvg = buildHoldingChartSvg(h);

      const holdingTabsHtml = `
        <div class="holding-tabs" role="tablist" aria-label="Active stock holdings">
          ${holdings
            .map((item) => {
              const isSel = item.id === h.id;
              const p = typeof item.pnlPct === 'number' ? item.pnlPct : 0;
              const pSign = p > 0 ? '+' : '';
              const pText = `${pSign}${Math.round(p)}%`;
              const pDir = p < 0 ? 'down' : p > 0 ? 'up' : 'flat';
              return `
                <button class="holding-tab ${isSel ? 'active' : ''}" data-holding-id="${escapeHtml(item.id)}" role="tab" aria-selected="${isSel ? 'true' : 'false'}" type="button">
                  <span class="holding-tab-name">${escapeHtml(item.name[lang])}</span>
                  <span class="holding-tab-pct ${pDir}">${escapeHtml(pText)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;

      middleHeroHtml = `
        <section class="card holding-card" aria-label="Active Stock Holding">
          ${holdingTabsHtml}
          <div class="holding-head">
            <div class="holding-title-group">
              <div class="holding-kicker">
                <span class="holding-live-dot" aria-hidden="true"></span>
                <span>${escapeHtml(ts('holdingLiveTag'))}</span>
                <span>·</span>
                <span>${escapeHtml(nowYm)}</span>
              </div>
              <div class="holding-name-row">
                <h2 class="holding-name">${escapeHtml(h.name[lang])}</h2>
                <span class="holding-ticker">${escapeHtml(h.ticker)}</span>
              </div>
            </div>
            <div class="holding-head-right">
              <div class="holding-pnl-hero ${pnlClass}">${escapeHtml(pnlText)}</div>
              <div class="holding-actions">
                ${viewToggleHtml}
                <button id="sellHoldingBtn" class="btn-sell-holding" type="button">${escapeHtml(ts('sellBtn'))}</button>
              </div>
            </div>
          </div>
          <div class="holding-chart-body">
            ${holdingChartSvg}
          </div>
          <div class="holding-footer">
            <span>${escapeHtml(ts('holdingCost'))} <strong>${escapeHtml(costStr)}</strong> → ${escapeHtml(ts('holdingCurrent'))} <strong>${escapeHtml(currStr)}</strong></span>
            <span>${escapeHtml(ts('holdingSince'))} ${escapeHtml(buyYm)}</span>
          </div>
        </section>
      `;
    } else {
      middleHeroHtml = `
        <section class="card" aria-label="Era Scene">
          <div class="scene-card-img-wrap scene-banner">
            <img src="${escapeHtml(sceneInfo.image)}" alt="${escapeHtml(sceneInfo.caption[lang])}" width="960" height="536" decoding="async" />
            ${moodBadge ? `<span class="scene-mood-pill ${isCrisisMood ? 'crisis' : ''}">${escapeHtml(moodBadge)}</span>` : ''}
            ${hasHolding ? `<div class="scene-toggle-float">${viewToggleHtml}</div>` : ''}
            <div class="scene-market-overlay" aria-label="U.S. Stock Market Ticker">
              <div class="scene-market-left">
                <span class="scene-market-idx">S&amp;P 500 <strong>${escapeHtml(formatIndexPoint(market.sp500))}</strong></span>
                <span class="scene-market-yoy ${marketDirClass}">${escapeHtml(formatYoyPct(market.yoy))}</span>
              </div>
              <div class="scene-market-right">
                <span class="scene-market-spark-lbl">${escapeHtml(ts('sceneSparkLabel'))}</span>
                ${recentSparkSvg}
              </div>
            </div>
          </div>
          <div class="scene-caption">${escapeHtml(sceneInfo.caption[lang])}</div>
        </section>
      `;
    }

    // Reverse chronological records (newest first) with exact YYYY年M月 · N岁 + vintage newspaper clippings
    const reversedRecords = snap.records.slice().reverse();
    const recordsHtml = reversedRecords
      .map((rec) => {
        const ymLbl = formatYearMonth(rec.year, rec.month, lang);
        const dateAgeLbl = lang === 'zh' ? `${ymLbl} · ${rec.age}岁` : `${ymLbl} · ${rec.age}y`;

        if (rec.headline && rec.headline.title) {
          return `
            <article class="newspaper-clipping ${rec.starred ? 'is-starred' : ''}" data-rec-id="${escapeHtml(rec.id)}" role="button" tabindex="0">
              <div class="clipping-masthead">
                <span class="clipping-paper">${escapeHtml(rec.headline.paper[lang])}</span>
                <div class="clipping-meta-right">
                  <span class="clipping-date">${escapeHtml(dateAgeLbl)}</span>
                  <span class="clipping-extra-badge">${escapeHtml(ts('extraBadge'))}</span>
                  <span class="record-star" aria-label="Star">${rec.starred ? '★' : '☆'}</span>
                </div>
              </div>
              <h3 class="clipping-title">${escapeHtml(rec.headline.title[lang])}</h3>
              <p class="clipping-deck">${escapeHtml(rec.headline.deck[lang])}</p>
            </article>
          `;
        }

        const recTag = rec.type === 'life' ? rec.tag || null : null;
        const tagBadgeHtml =
          recTag && tagLabels[recTag]
            ? `<span class="record-tag tag-${escapeHtml(recTag)}">${escapeHtml(tagLabels[recTag])}</span>`
            : '';
        const rowClass =
          rec.type === 'decision'
            ? 'is-decision'
            : rec.type === 'trade'
            ? 'is-trade'
            : '';
        return `
          <div class="record-row ${rowClass} ${rec.starred ? 'is-starred' : ''}" data-rec-id="${escapeHtml(rec.id)}" role="button" tabindex="0">
            <div class="record-year">${escapeHtml(dateAgeLbl)}</div>
            <div class="record-text">${tagBadgeHtml}${escapeHtml(rec.text[lang])}</div>
            <div class="record-star" aria-label="Star">${rec.starred ? '★' : '☆'}</div>
          </div>
        `;
      })
      .join('');

    const pendingBarHtml = snap.pendingChapter
      ? `
        <div class="pending-decision-bar">
          <div class="pending-decision-text">
            <div class="pending-decision-kicker">${escapeHtml(ts('pendingAlert'))} (${escapeHtml(formatYearMonth(snap.currentYear, snap.currentMonth, lang))})</div>
            <div class="pending-decision-title">${escapeHtml(snap.pendingChapter.title[lang])}</div>
          </div>
          ${
            snap.autoDecide
              ? `<span class="pending-decision-kicker">${escapeHtml(ts('autoDecidingHint'))}</span>`
              : `<button id="expandDecisionBtn" class="btn-expand-decision" type="button">${escapeHtml(ts('expandDecision'))}</button>`
          }
        </div>
      `
      : '';

    const completedBannerHtml = snap.completed
      ? `
        <div class="completed-banner">
          <div>
            <div class="completed-banner-title">${escapeHtml(ts('completedBannerTitle'))}</div>
            <div class="completed-banner-sub">${escapeHtml(ts('completedBannerSub'))}</div>
          </div>
          <button id="openFinalReportBtn" class="btn-primary" type="button">${escapeHtml(ts('openFinalReport'))}</button>
        </div>
      `
      : '';

    const focusPillsHtml = focusOptions
      .map(
        (opt) => `
          <button class="focus-pill ${snap.activeFocus === opt.id ? 'active' : ''}" data-focus-id="${escapeHtml(opt.id)}" type="button">
            <span>${escapeHtml(opt.label[lang])}</span>
            <span class="focus-pill-hint">${escapeHtml(opt.hint[lang])}</span>
          </button>
        `
      )
      .join('');

    const familyHtml = familyInfo.members
      .map(
        (m) => `
          <div class="person-row ${m.deceased ? 'deceased' : ''}">
            <div class="person-main">
              <span class="person-rel">${escapeHtml(m.relation[lang])}</span>
              <span class="person-name">${escapeHtml(m.name)}</span>
            </div>
            <div class="person-status">${escapeHtml(m.status[lang])}</div>
          </div>
        `
      )
      .join('');

    const interestsHtml = familyInfo.interests
      .map((it) => `<span class="interest-tag">${escapeHtml(it[lang])}</span>`)
      .join('');

    const contemporariesHtml = contemporaries
      .map(
        (c) => `
          <div class="contemp-item">
            <div class="contemp-head">
              <span>${escapeHtml(c.name)}</span>
              <span class="contemp-age">${c.deceased ? (lang === 'zh' ? '已故' : 'Passed') : lang === 'zh' ? `${c.age} 岁` : `Age ${c.age}`}</span>
            </div>
            <div class="contemp-desc">${escapeHtml(c.status[lang])}</div>
          </div>
        `
      )
      .join('');

    const progressPct = Math.round((snap.age / 95) * 100);
    const lifeMapNodesHtml = Chronicle.LIFE_MAP_MILESTONES.map((m, idx) => {
      const nextMilestone = Chronicle.LIFE_MAP_MILESTONES[idx + 1];
      const isReached = snap.currentYear >= m.year;
      const isCurrent = isReached && (!nextMilestone || snap.currentYear < nextMilestone.year);
      return `
        <div class="lifemap-node ${isReached ? 'reached' : ''} ${isCurrent ? 'current' : ''}">
          <span class="lifemap-dot"></span>
          <span>${m.age}${lang === 'zh' ? '岁' : 'y'} · ${escapeHtml(m.label[lang])}</span>
        </div>
      `;
    }).join('');

    const root = document.getElementById('appRoot');
    root.innerHTML = `
      <div class="dashboard-grid">
        <!-- LEFT COLUMN: Large Portrait Passport + Prominent Net Worth Card + Status -->
        <aside class="dash-col">
          <section class="card passport-card" aria-label="Identity Record">
            <div class="passport-banner">
              <span>${escapeHtml(ts('passportHeader'))}</span>
              <span>BRK-A</span>
            </div>
            <div id="passportPhotoWrap" class="passport-portrait-wrap passport-hero-photo">
              <img src="${escapeHtml(portraitSrc)}" alt="Warren Buffett age ${snap.age}" width="512" height="512" fetchpriority="high" decoding="async" />
              <div class="passport-photo-fallback">WB</div>
              <span class="passport-era-badge">${escapeHtml(portraitBadgeText)}</span>
            </div>
            <div class="passport-mrz" aria-hidden="true">
              <div>${escapeHtml(identity.mrz1)}</div>
              <div>${escapeHtml(identity.mrz2)}</div>
            </div>
          </section>

          <section class="card wealth-hero-card" aria-label="Estimated Net Worth">
            <div class="wealth-hero-kicker">${escapeHtml(ts('netWorthLabel'))}</div>
            <div class="wealth-hero-value">${escapeHtml(wealthText)}</div>
            <div class="wealth-hero-sub">${escapeHtml(identity.stage[lang])} · ${escapeHtml(formatYearMonth(snap.currentYear, snap.currentMonth, lang))}</div>
          </section>

          <section class="card" aria-label="Status Panel">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('statusTitle'))}</h2>
              <span class="card-sub">${escapeHtml(ts('statusScale'))}</span>
            </div>
            <div class="card-body">
              <div class="stat-list">
                <div>
                  <div class="stat-item-head"><span class="stat-item-name">${escapeHtml(ts('statHealth'))}</span><span class="stat-item-val">${snap.stats.health}</span></div>
                  <div class="stat-track"><div class="stat-fill health" style="width:${snap.stats.health}%"></div></div>
                </div>
                <div>
                  <div class="stat-item-head"><span class="stat-item-name">${escapeHtml(ts('statHappiness'))}</span><span class="stat-item-val">${snap.stats.happiness}</span></div>
                  <div class="stat-track"><div class="stat-fill happiness" style="width:${snap.stats.happiness}%"></div></div>
                </div>
                <div>
                  <div class="stat-item-head"><span class="stat-item-name">${escapeHtml(ts('statKnowledge'))}</span><span class="stat-item-val">${snap.stats.knowledge}</span></div>
                  <div class="stat-track"><div class="stat-fill knowledge" style="width:${snap.stats.knowledge}%"></div></div>
                </div>
                <div>
                  <div class="stat-item-head"><span class="stat-item-name">${escapeHtml(ts('statRelationships'))}</span><span class="stat-item-val">${snap.stats.relationships}</span></div>
                  <div class="stat-track"><div class="stat-fill relationships" style="width:${snap.stats.relationships}%"></div></div>
                </div>
              </div>

              <details class="stat-help">
                <summary>${escapeHtml(ts('statHelpSummary'))}</summary>
                <p>${escapeHtml(ts('statHelpBody'))}</p>
              </details>
            </div>
          </section>
        </aside>

        <!-- MIDDLE COLUMN: Live Heavy-Stock Chart / Era Scene -> Monthly Life Chronicle -> This Year's Focus -->
        <div class="dash-col">
          ${middleHeroHtml}

          <section class="card" aria-label="Life Chronicle">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('recordsTitle'))}</h2>
              <span class="card-sub">${escapeHtml(ts('recordsHint'))}</span>
            </div>
            ${completedBannerHtml}
            ${pendingBarHtml}
            <div class="records-scroll" id="recordsScroll">
              ${recordsHtml}
            </div>
          </section>

          <section class="card" aria-label="This Year's Focus">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('focusTitle'))}</h2>
              <span class="card-sub">${escapeHtml(formatStr(ts('focusSub'), { stage: identity.stage[lang], year: snap.currentYear }))}</span>
            </div>
            <div class="card-body">
              <div class="focus-pills">
                ${focusPillsHtml}
              </div>
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN: U.S. Market (1st) -> Family (2nd) -> Contemporaries (3rd) -> Life Map (4th) -->
        <aside class="dash-col">
          <section class="card market-card" aria-label="U.S. Stock Market History">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('marketTitle'))}</h2>
              <span class="card-sub">${escapeHtml(formatStr(ts('marketSub'), { year: snap.currentYear }))}</span>
            </div>
            <div class="card-body">
              <div class="market-metrics-grid">
                <div class="market-metric">
                  <div class="market-metric-lbl">${escapeHtml(ts('marketSp500'))}</div>
                  <div class="market-metric-val">${escapeHtml(formatIndexPoint(market.sp500))}</div>
                </div>
                <div class="market-metric">
                  <div class="market-metric-lbl">${escapeHtml(ts('marketDow'))}</div>
                  <div class="market-metric-val">${escapeHtml(formatIndexPoint(market.dow))}</div>
                </div>
                <div class="market-metric">
                  <div class="market-metric-lbl">${escapeHtml(ts('marketYoy'))}</div>
                  <div class="market-metric-val ${marketDirClass}">${escapeHtml(formatYoyPct(market.yoy))}</div>
                </div>
                <div class="market-metric">
                  <div class="market-metric-lbl">${escapeHtml(ts('marketSince1930'))}</div>
                  <div class="market-metric-val accent">${escapeHtml(formatSince1930(market.sp500))}</div>
                </div>
              </div>
              <div class="market-chart-wrap">
                <div class="market-chart-caption">${escapeHtml(formatStr(ts('marketChartLabel'), { year: snap.currentYear }))}</div>
                ${centuryChartSvg}
              </div>
              <div class="market-note">${escapeHtml(market.note[lang])}</div>
            </div>
          </section>

          <section class="card" aria-label="Family and Life">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('familyTitle'))}</h2>
              <span class="card-sub">${snap.currentYear}</span>
            </div>
            <div class="card-body">
              <div class="person-list">${familyHtml}</div>
              <div class="interests-wrap">
                <div class="interests-title">${escapeHtml(ts('interestsLabel'))}</div>
                <div class="interest-tags">${interestsHtml}</div>
              </div>
            </div>
          </section>

          <section class="card" aria-label="People of the Same Era">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('contemporariesTitle'))}</h2>
              <span class="card-sub">1930–2025</span>
            </div>
            <div class="card-body">
              ${contemporariesHtml}
            </div>
          </section>

          <section class="card" aria-label="Life Map">
            <div class="card-head">
              <h2 class="card-title">${escapeHtml(ts('lifeMapTitle'))}</h2>
              <span class="card-sub">${escapeHtml(formatStr(ts('lifeMapSub'), { done: snap.answeredCount, total: snap.totalChapters }))}</span>
            </div>
            <div class="card-body">
              <div class="lifemap-progress-bar">
                <div class="lifemap-progress-fill" style="width:${progressPct}%"></div>
              </div>
              <div class="lifemap-list">${lifeMapNodesHtml}</div>
            </div>
          </section>
        </aside>
      </div>
    `;

    bindImgFallback('passportPhotoWrap');

    // Bind hero view toggle ([重仓走势 / 时代场景])
    root.querySelectorAll('.hero-toggle-btn[data-hero-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.heroViewOverride = btn.getAttribute('data-hero-mode');
        renderDashboard();
      });
    });

    // Bind holding tabs switcher
    root.querySelectorAll('.holding-tab[data-holding-id]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const stockId = tab.getAttribute('data-holding-id');
        if (engine.selectHolding(stockId)) {
          saveProgress();
          renderDashboard();
        }
      });
    });

    // Bind autonomous sell button (ZERO hints, immediate settlement)
    const sellBtn = document.getElementById('sellHoldingBtn');
    if (sellBtn) {
      sellBtn.addEventListener('click', () => {
        const res = engine.sellActiveHolding();
        if (res.ok) {
          trackEvent('stock_sold', {
            ticker: res.sold && res.sold.ticker ? res.sold.ticker : '',
            year: engine.currentYear,
            return_pct: res.sold && typeof res.sold.returnPct === 'number' ? res.sold.returnPct : 0,
          });
          if (engine.holdings.length === 0) {
            ui.heroViewOverride = null;
          }
          saveProgress();
          renderTopBar();
          renderDashboard();
        }
      });
    }

    // Bind record starring (both normal rows & newspaper clippings)
    root.querySelectorAll('[data-rec-id]').forEach((row) => {
      const toggle = () => {
        const recId = row.getAttribute('data-rec-id');
        engine.toggleStar(recId);
        saveProgress();
        renderDashboard();
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
    });

    // Bind expand decision button
    const expandBtn = document.getElementById('expandDecisionBtn');
    if (expandBtn && snap.pendingChapter) {
      expandBtn.addEventListener('click', () => {
        pauseTicker();
        clearModalCountdown();
        ui.modalChapterId = snap.pendingChapter.id;
        ui.modalResult = null;
        renderModal();
      });
    }

    // Bind completed report button
    const openFinalReportBtn = document.getElementById('openFinalReportBtn');
    if (openFinalReportBtn) {
      openFinalReportBtn.addEventListener('click', () => {
        pauseTicker();
        ui.view = 'report';
        render();
      });
    }

    // Bind focus pills
    root.querySelectorAll('.focus-pill[data-focus-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.getAttribute('data-focus-id');
        engine.setFocus(fid);
        saveProgress();
        renderDashboard();
      });
    });
  }

  /* =========================================================
     DECISION MODAL RENDERER (Clean Editorial + 5s Auto-Close)
     ========================================================= */
  function renderModal() {
    const modalRoot = document.getElementById('decisionModalRoot');
    if (!modalRoot) return;

    const ch = ui.modalChapterId
      ? CHAPTERS.find((c) => c.id === ui.modalChapterId)
      : null;

    if (!ch || ui.view !== 'sim') {
      clearModalCountdown();
      modalRoot.classList.remove('open');
      modalRoot.setAttribute('aria-hidden', 'true');
      modalRoot.innerHTML = '';
      return;
    }

    const lang = ui.lang;
    const chosenId = engine.answers[ch.id] || (ui.modalResult && ui.modalResult.chosenOption.id);
    const chosenOpt = chosenId ? ch.options.find((o) => o.id === chosenId) : null;
    const chDate = engine.getChapterDate(ch);
    const ageYearLabel =
      lang === 'zh'
        ? `${ch.age}岁 · ${chDate.year}年`
        : `Age ${ch.age} · ${chDate.year}`;

    const optionsHtml = ch.options
      .map((opt, idx) => {
        const isSelected = chosenOpt && chosenOpt.id === opt.id;
        return `
          <button class="option-card ${isSelected ? 'selected' : ''}" data-opt-id="${escapeHtml(opt.id)}" type="button" ${chosenOpt ? 'disabled' : ''}>
            <span class="option-key">${idx + 1}</span>
            <span class="option-label">${escapeHtml(opt.label[lang])}</span>
          </button>
        `;
      })
      .join('');

    const continueBtnText =
      typeof ui.modalCountdown === 'number' && ui.modalCountdown > 0
        ? formatStr(ts('modalContinueCountdown'), { s: ui.modalCountdown })
        : ts('modalContinueNow');

    const consequenceHtml = chosenOpt
      ? `
        <div class="consequence-box">
          <div class="consequence-tag">${escapeHtml(t('consequenceTag'))}</div>
          <p class="consequence-text">${escapeHtml(chosenOpt.consequence[lang])}</p>
          <button id="modalContinueBtn" class="btn-primary modal-continue-btn" type="button">${escapeHtml(continueBtnText)}</button>
        </div>
      `
      : `
        <div class="modal-footer-actions">
          <button id="modalAutoDecideBtn" class="modal-auto-btn" type="button">${escapeHtml(ts('modalAutoFromNow'))}</button>
        </div>
      `;

    const contextStripHtml = formatDossierStripHtml(ch.dossier[lang], lang);

    modalRoot.classList.add('open');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="decision-modal" role="dialog" aria-modal="true" aria-labelledby="decisionModalTitle">
        <div class="modal-header">
          <span class="modal-badge">${escapeHtml(ts('modalBadge'))}</span>
          <div class="modal-header-right">
            <span class="modal-age-year">${escapeHtml(ageYearLabel)}</span>
            ${
              chosenOpt
                ? ''
                : `<button id="modalLaterBtn" class="modal-minimize-btn" type="button">${escapeHtml(ts('modalMinimize'))}</button>`
            }
          </div>
        </div>
        <div class="modal-body">
          <h2 id="decisionModalTitle" class="modal-title">${escapeHtml(ch.title[lang])}</h2>
          <p class="modal-oneliner">${escapeHtml(ch.oneLiner[lang])}</p>
          <div class="modal-context-strip">${contextStripHtml}</div>
          <div class="option-list">${optionsHtml}</div>
          ${consequenceHtml}
        </div>
      </div>
    `;

    const laterBtn = document.getElementById('modalLaterBtn');
    if (laterBtn) {
      laterBtn.addEventListener('click', () => {
        clearModalCountdown();
        ui.modalChapterId = null;
        ui.modalResult = null;
        renderModal();
      });
    }

    const autoFromNowBtn = document.getElementById('modalAutoDecideBtn');
    if (autoFromNowBtn) {
      autoFromNowBtn.addEventListener('click', () => {
        if (!engine.autoDecide) {
          engine.toggleAutoDecide(true);
        }
        if (!engine.answers[ch.id]) {
          const optId = engine.pickAutoOption(ch);
          if (optId) {
            const res = engine.submitDecision(ch.id, optId);
            if (res.ok) {
              trackEvent('decision_made', {
                chapter_id: ch.id,
                option_id: optId,
                year: ch.year,
                age: ch.age,
                auto: true,
              });
            }
            if (res.openedHolding) {
              ui.heroViewOverride = null;
            }
          }
        }
        clearModalCountdown();
        ui.modalChapterId = null;
        ui.modalResult = null;
        saveProgress();
        render();
        if (engine.getPendingChapter()) {
          ui.playing = true;
          renderTopBar();
          scheduleAutoDecisionIfNeeded();
        } else if (!engine.completed) {
          startTicker();
        }
      });
    }

    modalRoot.querySelectorAll('.option-card[data-opt-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (engine.answers[ch.id]) return;
        const optId = btn.getAttribute('data-opt-id');
        const res = engine.submitDecision(ch.id, optId);
        if (res.ok) {
          trackEvent('decision_made', {
            chapter_id: ch.id,
            option_id: optId,
            year: ch.year,
            age: ch.age,
            auto: false,
          });
          if (res.openedHolding) {
            ui.heroViewOverride = null;
          }
          ui.modalResult = { chapter: ch, chosenOption: res.chosenOption };
          saveProgress();
          startModalCountdown();
          renderTopBar();
          renderDashboard();
          renderModal();
        }
      });
    });

    const continueBtn = document.getElementById('modalContinueBtn');
    if (continueBtn) {
      continueBtn.addEventListener('click', () => {
        closeModalAndResume();
      });
    }
  }

  /* =========================================================
     FINAL REPORT VIEW (Preserves 100% of Scoring, Radar, 7 Shares, HD Poster)
     ========================================================= */
  function buildRadarSvg(userTraits, buffettTraits, labels) {
    const keys = Scoring.TRAIT_KEYS;
    const width = 420;
    const height = 320;
    const cx = width / 2;
    const cy = height / 2;
    const maxR = 86;

    function polarPoint(index, pct) {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / keys.length;
      const r = (pct / 100) * maxR;
      return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    }

    function polygonPoints(valuesObj) {
      return keys
        .map((k, i) => {
          const p = polarPoint(i, valuesObj[k]);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ');
    }

    function splitRadarLabel(text) {
      if (text.length <= 12 || !text.includes(' ')) return [text];
      const words = text.split(' ');
      if (words.length === 2) return words;
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }

    const rings = [25, 50, 75, 100]
      .map((pct) => {
        const pts = keys
          .map((_, i) => {
            const p = polarPoint(i, pct);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return `<polygon points="${pts}" fill="none" stroke="#d8d0c0" stroke-width="1" />`;
      })
      .join('');

    const spokes = keys
      .map((_, i) => {
        const p = polarPoint(i, 100);
        return `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="#d8d0c0" stroke-width="1" />`;
      })
      .join('');

    const textLabels = keys
      .map((k, i) => {
        const p = polarPoint(i, 124);
        const anchor = Math.abs(p.x - cx) < 12 ? 'middle' : p.x > cx ? 'start' : 'end';
        const lines = splitRadarLabel(labels[k]);
        if (lines.length === 1) {
          return `<text x="${p.x.toFixed(1)}" y="${(p.y + 4).toFixed(1)}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="#1c1a17">${escapeHtml(lines[0])}</text>`;
        }
        const startY = i === 0 ? p.y - 6 : p.y - 2;
        return `<text x="${p.x.toFixed(1)}" y="${startY.toFixed(1)}" text-anchor="${anchor}" font-size="11.5" font-weight="700" fill="#1c1a17"><tspan x="${p.x.toFixed(1)}" dy="0">${escapeHtml(lines[0])}</tspan><tspan x="${p.x.toFixed(1)}" dy="14">${escapeHtml(lines[1])}</tspan></text>`;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;max-width:380px;height:auto;overflow:visible;" role="img" aria-label="Investor Radar Chart">
        ${rings}
        ${spokes}
        <polygon points="${polygonPoints(buffettTraits)}" fill="rgba(154, 116, 52, 0.08)" stroke="#9a7434" stroke-width="2" stroke-dasharray="5 4" />
        <polygon points="${polygonPoints(userTraits)}" fill="rgba(24, 66, 49, 0.28)" stroke="#184231" stroke-width="2.5" />
        ${textLabels}
      </svg>
    `;
  }

  function renderReport() {
    const lang = ui.lang;
    const activeAnswers = ui.sharedMode && ui.sharedAnswers ? ui.sharedAnswers : engine.answers;
    const report = Scoring.evaluateReport(CHAPTERS, activeAnswers, lang);
    const reportKey = `${ui.sharedMode ? 'shared' : 'self'}:${Object.keys(activeAnswers).length}:${report.similarity}`;
    if (ui.reportTrackedKey !== reportKey) {
      ui.reportTrackedKey = reportKey;
      trackEvent('final_report_viewed', {
        similarity: report.similarity,
        exact_count: report.exactCount,
        shared_mode: ui.sharedMode,
      });
    }
    const traitLabels = t('traits');
    const total = CHAPTERS.length;

    const baseUrl = window.location.href.split('?')[0].split('#')[0];
    const shareUrl = Share.buildShareUrl(baseUrl, CHAPTERS, activeAnswers, lang);
    const shareText = Share.buildShareText(report, shareUrl, lang);
    const shareTitle = Share.buildShareTitle(report, lang);
    const platformLinks = Share.buildPlatformLinks(report, shareUrl, lang);
    const radarSvg = buildRadarSvg(report.userTraits, report.buffettTraits, traitLabels);

    const traitBarsHtml = Scoring.TRAIT_KEYS.map((k) => {
      const uVal = report.userTraits[k];
      const bVal = report.buffettTraits[k];
      return `
        <div>
          <div class="trait-row-head">
            <span class="trait-name">${escapeHtml(traitLabels[k])}</span>
            <span class="trait-scores">${escapeHtml(t('radarYou'))} ${uVal} · ${escapeHtml(t('radarBuffett'))} ${bVal}</span>
          </div>
          <div class="trait-track">
            <div class="trait-bar-fill" style="width:${uVal}%"></div>
            <div class="trait-benchmark-pin" style="left:${bVal}%" title="${escapeHtml(t('radarBuffett'))}: ${bVal}"></div>
          </div>
        </div>
      `;
    }).join('');

    const divergenceHtml = report.keyDivergence
      ? `
        <div class="divergence-card">
          <div class="divergence-kicker">${escapeHtml(t('divergenceTitle'))} · ${escapeHtml(report.keyDivergence.chapter.year)}</div>
          <div class="divergence-body">
            <strong>${escapeHtml(report.keyDivergence.chapter.title[lang])}</strong><br/>
            ${escapeHtml(t('yourChoiceLabel'))}：${escapeHtml(report.keyDivergence.chosen.label[lang])}<br/>
            ${escapeHtml(t('buffettChoiceLabel'))}：${escapeHtml(report.keyDivergence.chapter.review.buffettChoice[lang])}
          </div>
        </div>
      `
      : `
        <div class="divergence-card">
          <div class="divergence-kicker">${escapeHtml(t('divergencePerfectTitle'))}</div>
          <div class="divergence-body">${escapeHtml(t('divergencePerfectDesc'))}</div>
        </div>
      `;

    const sharedBannerHtml = ui.sharedMode
      ? `
        <div class="shared-replay-banner">
          <div>
            <div class="shared-banner-title">${escapeHtml(t('sharedBannerTitle'))}</div>
            <div class="shared-banner-sub">${escapeHtml(t('sharedBannerSub'))}</div>
          </div>
          <button id="takeChallengeBtn" class="btn-gold" type="button">${escapeHtml(t('takeChallengeBtn'))}</button>
        </div>
      `
      : '';

    const snap = engine.getSnapshot();
    const soldHoldings = Array.isArray(snap.soldHoldings) ? snap.soldHoldings : [];
    const openHoldings = Array.isArray(snap.holdings) ? snap.holdings : [];
    let tradeReviewHtml = '';
    if (!ui.sharedMode && soldHoldings.length > 0) {
      const tradeItemsHtml = soldHoldings
        .map((s) => {
          const retPct = typeof s.returnPct === 'number' ? s.returnPct : s.pnlPct || 0;
          const retSign = retPct > 0 ? '+' : '';
          const retStr = `${retSign}${retPct.toFixed(1)}%`;
          const retClass = retPct < 0 ? 'down' : retPct > 0 ? 'up' : 'flat';
          const afterPct = typeof s.afterSellPct === 'number' ? s.afterSellPct : 0;
          const isSoldEarly = afterPct > 0;
          const badgeClass = isSoldEarly ? 'sold-early' : 'great-exit';
          const badgeText = isSoldEarly ? t('tradeBadgeSoldEarly') : t('tradeBadgeGreatExit');
          const afterPctStr = `${afterPct > 0 ? '+' : ''}${afterPct.toFixed(1)}%`;
          const verdictDesc = isSoldEarly
            ? formatStr(t('tradeSoldEarlyDesc'), { pct: afterPctStr })
            : formatStr(t('tradeGreatExitDesc'), { pct: afterPctStr });
          const sellYm = formatYearMonth(s.sellYear, s.sellMonth, lang);
          const sellPriceStr = formatStockPrice(s.currency, s.sellPrice);
          const laterPriceStr = formatStockPrice(
            s.currency,
            typeof s.peakOrFinalPrice === 'number' ? s.peakOrFinalPrice : s.sellPrice
          );
          return `
            <article class="trade-review-item">
              <div class="trade-review-main">
                <div class="trade-review-stock">
                  <span class="trade-stock-name">${escapeHtml(s.name[lang])}</span>
                  <span class="holding-ticker">${escapeHtml(s.ticker)}</span>
                </div>
                <div class="trade-review-meta">
                  <span>${escapeHtml(t('tradeSoldAt'))} ${escapeHtml(sellYm)}</span>
                  <span>·</span>
                  <span>${escapeHtml(t('tradeSoldPrice'))} <strong>${escapeHtml(sellPriceStr)}</strong></span>
                  <span>·</span>
                  <span>${escapeHtml(t('tradeReturnLabel'))} <strong class="trade-ret ${retClass}">${escapeHtml(retStr)}</strong></span>
                </div>
              </div>
              <div class="trade-review-verdict">
                <span class="trade-verdict-badge ${badgeClass}">${escapeHtml(badgeText)}</span>
                <div class="trade-verdict-desc">${escapeHtml(verdictDesc)}</div>
                <div class="trade-verdict-ref">${escapeHtml(t('tradeLaterPrice'))} ${escapeHtml(laterPriceStr)}</div>
              </div>
            </article>
          `;
        })
        .join('');

      tradeReviewHtml = `
        <section class="trade-review-card" aria-label="Trade Timing Review">
          <h2 class="section-heading">${escapeHtml(t('tradeReviewTitle'))}</h2>
          <p class="section-sub">${escapeHtml(t('tradeReviewSubtitle'))}</p>
          <div class="trade-review-list">${tradeItemsHtml}</div>
        </section>
      `;
    } else if (!ui.sharedMode && openHoldings.length > 0) {
      tradeReviewHtml = `
        <section class="trade-review-card diamond-hands-card" aria-label="Diamond Hands Badge">
          <div class="diamond-hands-inner">
            <span class="diamond-hands-pill">${escapeHtml(t('diamondHandsBadge'))}</span>
            <div class="diamond-hands-text">
              <div class="diamond-hands-title">${escapeHtml(t('diamondHandsTitle'))}</div>
              <div class="diamond-hands-desc">${escapeHtml(formatStr(t('diamondHandsDesc'), { n: openHoldings.length }))}</div>
            </div>
          </div>
        </section>
      `;
    }

    const filteredChapters = CHAPTERS.filter((ch) => {
      const chosen = ch.options.find((o) => o.id === activeAnswers[ch.id]) || ch.options[0];
      if (ui.reviewFilter === 'exact') return chosen.matchLevel === 'exact';
      if (ui.reviewFilter === 'diff') return chosen.matchLevel !== 'exact';
      return true;
    });

    const reviewItemsHtml =
      filteredChapters.length === 0
        ? `<p class="section-sub">${escapeHtml(t('emptyFilter'))}</p>`
        : filteredChapters
            .map((ch) => {
              const chosen = ch.options.find((o) => o.id === activeAnswers[ch.id]) || ch.options[0];
              const badgeText =
                chosen.matchLevel === 'exact'
                  ? t('badgeExact')
                  : chosen.matchLevel === 'close'
                  ? t('badgeClose')
                  : t('badgeDiff');

              return `
                <article class="review-item">
                  <div class="review-item-head">
                    <div class="review-item-title">
                      <span class="review-year-tag">${escapeHtml(ch.year)}</span>
                      ${escapeHtml(ch.title[lang])}
                    </div>
                    <span class="match-badge ${chosen.matchLevel}">${escapeHtml(badgeText)}</span>
                  </div>
                  <div class="compare-grid">
                    <div class="compare-col">
                      <div class="compare-lbl">${escapeHtml(t('yourChoiceLabel'))}</div>
                      <div class="compare-val">${escapeHtml(chosen.label[lang])}</div>
                    </div>
                    <div class="compare-col buffett-col">
                      <div class="compare-lbl">${escapeHtml(t('buffettChoiceLabel'))}</div>
                      <div class="compare-val">${escapeHtml(ch.review.buffettChoice[lang])}</div>
                    </div>
                  </div>
                  <p class="history-note"><strong>${escapeHtml(t('historyLabel'))}：</strong>${escapeHtml(ch.review.historyOutcome[lang])}</p>
                  <div class="lesson-memo"><strong>${escapeHtml(t('lessonLabel'))}：</strong>${escapeHtml(ch.review.lesson[lang])}</div>
                </article>
              `;
            })
            .join('');

    const root = document.getElementById('appRoot');
    root.innerHTML = `
      <div class="report-wrap">
        ${sharedBannerHtml}

        <section class="report-hero">
          <div class="chronicle-kicker">${escapeHtml(t('reportBanner'))}</div>
          <div class="report-score-grid">
            <div class="score-medallion">
              <div class="score-number">${report.similarity}<span class="score-percent">%</span></div>
              <div class="score-caption">${escapeHtml(t('reportTitle'))}</div>
            </div>
            <div>
              <div class="archetype-tag">${escapeHtml(report.archetype.enTag)}</div>
              <h2 class="archetype-title">${escapeHtml(report.archetype.title)}</h2>
              <p class="archetype-desc">${escapeHtml(report.archetype.desc)}</p>
            </div>
          </div>

          <div class="stats-strip">
            <div class="stat-cell"><div class="stat-val">${report.exactCount} / ${total}</div><div class="stat-lbl">${escapeHtml(t('exactMatches'))}</div></div>
            <div class="stat-cell"><div class="stat-val">${report.closeCount} / ${total}</div><div class="stat-lbl">${escapeHtml(t('closeMatches'))}</div></div>
            <div class="stat-cell"><div class="stat-val">${escapeHtml(report.finalWealthText)}</div><div class="stat-lbl">${escapeHtml(t('parallelWealth'))}</div></div>
            <div class="stat-cell"><div class="stat-val">${escapeHtml(report.buffettPathWealthText)}</div><div class="stat-lbl">${escapeHtml(t('buffettPathWealth'))}</div></div>
          </div>

          <p class="wealth-note">${escapeHtml(t('wealthNote'))}</p>
          ${divergenceHtml}
        </section>

        <section class="share-panel">
          <h2 class="section-heading">${escapeHtml(t('shareTitle'))}</h2>
          <p class="section-sub">${escapeHtml(t('shareSubtitle'))}</p>
          <div id="shareToast" class="share-toast" aria-live="polite"></div>

          <div class="share-grid">
            <a class="share-btn" data-platform="X" href="${escapeHtml(platformLinks.twitter)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('shareX'))}</a>
            <a class="share-btn" data-platform="Facebook" href="${escapeHtml(platformLinks.facebook)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('shareFacebook'))}</a>
            <a class="share-btn" data-platform="LinkedIn" href="${escapeHtml(platformLinks.linkedin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('shareLinkedIn'))}</a>
            <a class="share-btn" data-platform="Reddit" href="${escapeHtml(platformLinks.reddit)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('shareReddit'))}</a>
            <a class="share-btn" data-platform="WhatsApp" href="${escapeHtml(platformLinks.whatsapp)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('shareWhatsApp'))}</a>
            <button id="copyShareLinkBtn" class="share-btn" type="button">${escapeHtml(t('shareCopyLink'))}</button>
            <button id="copyShareTextBtn" class="share-btn" type="button">${escapeHtml(t('shareCopyText'))}</button>
            <button id="nativeShareBtn" class="share-btn primary-share" type="button">${escapeHtml(t('shareSystem'))}</button>
          </div>

          <div class="report-actions">
            <button id="exportPosterBtn" class="btn-primary" type="button">${escapeHtml(t('exportCardBtn'))}</button>
            <button id="replayBtn" class="btn-secondary" type="button">${escapeHtml(ui.sharedMode ? t('takeChallengeBtn') : t('replayBtn'))}</button>
          </div>
        </section>

        <section class="radar-card">
          <h2 class="section-heading">${escapeHtml(t('radarTitle'))}</h2>
          <p class="section-sub">${escapeHtml(t('radarSubtitle'))}</p>
          <div class="radar-layout">
            <div class="radar-svg-wrap">
              ${radarSvg}
              <div class="radar-legend">
                <span class="legend-item"><span class="legend-swatch you"></span>${escapeHtml(t('radarYou'))}</span>
                <span class="legend-item"><span class="legend-swatch buffett"></span>${escapeHtml(t('radarBuffett'))}</span>
              </div>
            </div>
            <div class="trait-bars">${traitBarsHtml}</div>
          </div>
        </section>

        ${tradeReviewHtml}

        <section class="timeline-card">
          <h2 class="section-heading">${escapeHtml(t('timelineTitle'))}</h2>
          <p class="section-sub">${escapeHtml(t('timelineSubtitle'))}</p>
          <div class="filter-bar">
            <button class="filter-btn ${ui.reviewFilter === 'all' ? 'active' : ''}" data-filter="all" type="button">${escapeHtml(t('filterAll'))}</button>
            <button class="filter-btn ${ui.reviewFilter === 'exact' ? 'active' : ''}" data-filter="exact" type="button">${escapeHtml(t('filterExact'))} (${report.exactCount})</button>
            <button class="filter-btn ${ui.reviewFilter === 'diff' ? 'active' : ''}" data-filter="diff" type="button">${escapeHtml(t('filterDiff'))} (${total - report.exactCount})</button>
          </div>
          <div class="review-list">${reviewItemsHtml}</div>
        </section>
      </div>
    `;

    const setToast = (msg) => {
      const el = document.getElementById('shareToast');
      if (el) el.textContent = msg;
    };

    root.querySelectorAll('.share-btn[data-platform]').forEach((a) => {
      a.addEventListener('click', () => {
        setToast(formatStr(t('openedFeedback'), { platform: a.getAttribute('data-platform') }));
      });
    });

    document.getElementById('copyShareLinkBtn').addEventListener('click', async () => {
      if (await Share.copyToClipboard(shareUrl)) setToast(t('copiedFeedback'));
    });

    document.getElementById('copyShareTextBtn').addEventListener('click', async () => {
      if (await Share.copyToClipboard(shareText)) setToast(t('copiedFeedback'));
    });

    document.getElementById('nativeShareBtn').addEventListener('click', async () => {
      const res = await Share.nativeShare({ title: shareTitle, text: shareText, url: shareUrl });
      if (res === 'cancelled') setToast(t('shareCancelled'));
      else if (res === 'unsupported') {
        await Share.copyToClipboard(shareUrl);
        setToast(t('shareUnsupported'));
      }
    });

    const exportBtn = document.getElementById('exportPosterBtn');
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      exportBtn.textContent = t('exporting');
      try {
        await Poster.exportMemorialPoster(report, lang);
      } finally {
        exportBtn.disabled = false;
        exportBtn.textContent = t('exportCardBtn');
      }
    });

    document.getElementById('replayBtn').addEventListener('click', handleRestart);
    const takeChallengeBtn = document.getElementById('takeChallengeBtn');
    if (takeChallengeBtn) takeChallengeBtn.addEventListener('click', handleRestart);

    root.querySelectorAll('.filter-btn[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.reviewFilter = btn.getAttribute('data-filter');
        renderReport();
      });
    });
  }

  /* =========================================================
     FEEDBACK MODAL (Clean Paper-White Editorial Style)
     ========================================================= */
  function clearFeedbackAutoClose() {
    if (feedbackAutoCloseTimer) {
      clearTimeout(feedbackAutoCloseTimer);
      feedbackAutoCloseTimer = null;
    }
  }

  function syncFooterFeedbackLink() {
    const footerBtn = document.getElementById('feedbackFooterBtn');
    if (footerBtn) {
      footerBtn.textContent = ts('footerFeedbackLink');
    }
  }

  function buildFeedbackContext() {
    const snap = engine.getSnapshot();
    const identity = Chronicle.getIdentityForYear(snap.currentYear);
    const stageStr =
      ui.view === 'report'
        ? ui.lang === 'zh'
          ? '终局报告'
          : 'Final Report'
        : identity && identity.stage
        ? identity.stage[ui.lang] || identity.stage.en || ''
        : '';
    const ageStr = ui.lang === 'zh' ? `${snap.age}岁` : `Age ${snap.age}`;
    return `${snap.currentYear}·${ageStr}·${stageStr}`;
  }

  function openFeedbackModal() {
    clearFeedbackAutoClose();
    if (ui.feedbackSuccess) {
      ui.feedbackSuccess = false;
      ui.feedbackError = '';
      ui.feedbackMessage = '';
      ui.feedbackContact = '';
    }
    ui.feedbackError = '';
    ui.feedbackOpen = true;
    renderFeedbackModal();
    const textarea = document.getElementById('feedbackMessageInput');
    if (textarea) {
      try {
        textarea.focus();
      } catch (_) {}
    }
  }

  function closeFeedbackModal() {
    if (ui.feedbackSubmitting) return;
    clearFeedbackAutoClose();
    ui.feedbackOpen = false;
    if (ui.feedbackSuccess) {
      ui.feedbackSuccess = false;
      ui.feedbackMessage = '';
      ui.feedbackContact = '';
      ui.feedbackError = '';
    }
    renderFeedbackModal();
  }

  async function submitFeedback() {
    if (ui.feedbackSubmitting) return;
    const fb = ts('feedback');
    const trimmed = String(ui.feedbackMessage || '').trim();
    if (trimmed.length < 2) {
      ui.feedbackError = fb.errTooShort;
      renderFeedbackModal();
      const ta = document.getElementById('feedbackMessageInput');
      if (ta) ta.focus();
      return;
    }
    if (trimmed.length > 2000) {
      ui.feedbackError = fb.errTooLong;
      renderFeedbackModal();
      return;
    }

    ui.feedbackSubmitting = true;
    ui.feedbackError = '';
    renderFeedbackModal();

    const endpoint = window.BUFFETT_FEEDBACK_API || 'https://buffett.life/api/feedback';
    const payload = {
      category: ui.feedbackCategory || 'feature',
      message: trimmed,
      contact: String(ui.feedbackContact || '').trim().slice(0, 160),
      lang: ui.lang,
      context: buildFeedbackContext(),
    };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let json = null;
      try {
        json = await res.json();
      } catch (_) {
        json = null;
      }

      if (res.ok && json && json.ok) {
        trackEvent('feedback_submitted', {
          category: payload.category,
          lang: payload.lang,
        });
        ui.feedbackSubmitting = false;
        ui.feedbackSuccess = true;
        ui.feedbackError = '';
        ui.feedbackMessage = '';
        ui.feedbackContact = '';
        renderFeedbackModal();
        clearFeedbackAutoClose();
        feedbackAutoCloseTimer = setTimeout(() => {
          feedbackAutoCloseTimer = null;
          ui.feedbackOpen = false;
          ui.feedbackSuccess = false;
          renderFeedbackModal();
        }, 2500);
      } else {
        ui.feedbackSubmitting = false;
        ui.feedbackError = (json && json.error) ? String(json.error) : fb.errNetwork;
        renderFeedbackModal();
      }
    } catch (_) {
      ui.feedbackSubmitting = false;
      ui.feedbackError = fb.errNetwork;
      renderFeedbackModal();
    }
  }

  function renderFeedbackModal() {
    const modalRoot = document.getElementById('feedbackModalRoot');
    if (!modalRoot) return;

    if (!ui.feedbackOpen) {
      modalRoot.classList.remove('open');
      modalRoot.setAttribute('aria-hidden', 'true');
      modalRoot.innerHTML = '';
      return;
    }

    const fb = ts('feedback');
    const categoriesHtml = fb.categories
      .map(
        (cat) => `
          <button
            class="feedback-cat-pill ${ui.feedbackCategory === cat.id ? 'active' : ''}"
            data-fb-cat="${escapeHtml(cat.id)}"
            type="button"
            aria-pressed="${ui.feedbackCategory === cat.id ? 'true' : 'false'}"
            ${ui.feedbackSubmitting ? 'disabled' : ''}
          >${escapeHtml(cat.label)}</button>
        `
      )
      .join('');

    const charCount = String(ui.feedbackMessage || '').length;

    const bodyHtml = ui.feedbackSuccess
      ? `
        <div class="feedback-success-box" role="status" aria-live="polite">
          <div class="feedback-success-icon" aria-hidden="true">✓</div>
          <h3 class="feedback-success-title">${escapeHtml(fb.successTitle)}</h3>
          <p class="feedback-success-desc">${escapeHtml(fb.successDesc)}</p>
        </div>
      `
      : `
        <form id="feedbackForm" class="feedback-form" novalidate>
          <div class="feedback-field">
            <span class="feedback-label">${escapeHtml(fb.categoryLabel)}</span>
            <div class="feedback-cat-group" role="group" aria-label="${escapeHtml(fb.categoryLabel)}">
              ${categoriesHtml}
            </div>
          </div>

          <div class="feedback-field">
            <div class="feedback-label-row">
              <label class="feedback-label" for="feedbackMessageInput">
                ${escapeHtml(fb.messageLabel)}
                <span class="feedback-tag-req">${escapeHtml(fb.messageRequired)}</span>
              </label>
              <span id="feedbackCharCount" class="feedback-char-count">${charCount} / 2000</span>
            </div>
            <textarea
              id="feedbackMessageInput"
              class="feedback-textarea"
              rows="4"
              maxlength="2000"
              required
              placeholder="${escapeHtml(fb.messagePlaceholder)}"
              ${ui.feedbackSubmitting ? 'disabled' : ''}
            >${escapeHtml(ui.feedbackMessage)}</textarea>
          </div>

          <div class="feedback-field">
            <label class="feedback-label" for="feedbackContactInput">
              ${escapeHtml(fb.contactLabel)}
              <span class="feedback-tag-opt">${escapeHtml(fb.contactOptional)}</span>
            </label>
            <input
              id="feedbackContactInput"
              class="feedback-input"
              type="text"
              maxlength="160"
              placeholder="${escapeHtml(fb.contactPlaceholder)}"
              value="${escapeHtml(ui.feedbackContact)}"
              ${ui.feedbackSubmitting ? 'disabled' : ''}
            />
          </div>

          ${
            ui.feedbackError
              ? `<div class="feedback-error-alert" role="alert">${escapeHtml(ui.feedbackError)}</div>`
              : ''
          }

          <div class="feedback-actions">
            <span class="feedback-context-chip">${escapeHtml(buildFeedbackContext())}</span>
            <button
              id="feedbackSubmitBtn"
              class="btn-primary feedback-submit-btn"
              type="submit"
              ${ui.feedbackSubmitting ? 'disabled' : ''}
            >${escapeHtml(ui.feedbackSubmitting ? fb.submittingBtn : fb.submitBtn)}</button>
          </div>
        </form>
      `;

    modalRoot.classList.add('open');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="decision-modal feedback-modal" role="dialog" aria-modal="true" aria-labelledby="feedbackModalTitle">
        <div class="modal-header">
          <span class="modal-badge">${escapeHtml(fb.badge)}</span>
          <button
            id="feedbackCloseBtn"
            class="feedback-close-btn"
            type="button"
            aria-label="${escapeHtml(fb.closeAria)}"
            ${ui.feedbackSubmitting ? 'disabled' : ''}
          >×</button>
        </div>
        <div class="modal-body feedback-modal-body">
          <h2 id="feedbackModalTitle" class="feedback-modal-title">${escapeHtml(fb.title)}</h2>
          <p class="feedback-modal-subtitle">${escapeHtml(fb.subtitle)}</p>
          ${bodyHtml}
        </div>
      </div>
    `;

    // Backdrop click closes modal
    modalRoot.onclick = (e) => {
      if (e.target === modalRoot && !ui.feedbackSubmitting) {
        closeFeedbackModal();
      }
    };

    const closeBtn = document.getElementById('feedbackCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeFeedbackModal);
    }

    modalRoot.querySelectorAll('.feedback-cat-pill[data-fb-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (ui.feedbackSubmitting) return;
        ui.feedbackCategory = btn.getAttribute('data-fb-cat');
        modalRoot.querySelectorAll('.feedback-cat-pill[data-fb-cat]').forEach((b) => {
          const active = b.getAttribute('data-fb-cat') === ui.feedbackCategory;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });

    const msgInput = document.getElementById('feedbackMessageInput');
    const countEl = document.getElementById('feedbackCharCount');
    if (msgInput) {
      msgInput.addEventListener('input', () => {
        ui.feedbackMessage = msgInput.value;
        if (countEl) countEl.textContent = `${msgInput.value.length} / 2000`;
        if (ui.feedbackError) {
          ui.feedbackError = '';
          const alertEl = modalRoot.querySelector('.feedback-error-alert');
          if (alertEl) alertEl.remove();
        }
      });
    }

    const contactInput = document.getElementById('feedbackContactInput');
    if (contactInput) {
      contactInput.addEventListener('input', () => {
        ui.feedbackContact = contactInput.value;
      });
    }

    const form = document.getElementById('feedbackForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submitFeedback();
      });
    }
  }

  function render() {
    renderTopBar();
    if (ui.view === 'report') {
      renderReport();
    } else {
      renderDashboard();
    }
    renderModal();
    if (ui.feedbackOpen) {
      renderFeedbackModal();
    }
  }

  /* =========================================================
     KEYBOARD SHORTCUTS (with IME isComposing protection)
     ========================================================= */
  document.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;

    if (ui.feedbackOpen) {
      if (e.key === 'Escape' && !ui.feedbackSubmitting) {
        closeFeedbackModal();
      }
      return;
    }

    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;

    if (ui.modalChapterId) {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const optBtn = document.querySelectorAll('#decisionModalRoot .option-card[data-opt-id]')[idx];
        if (optBtn && !optBtn.disabled) optBtn.click();
      } else if (e.key === 'Enter') {
        const contBtn = document.getElementById('modalContinueBtn');
        if (contBtn) contBtn.click();
      } else if (e.key === 'Escape') {
        const laterBtn = document.getElementById('modalLaterBtn');
        if (laterBtn) laterBtn.click();
      }
      return;
    }

    if (ui.view === 'sim') {
      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleFastForward();
      }
    }
  });

  /* =========================================================
     BOOTSTRAP
     ========================================================= */
  function init() {
    const footerFbBtn = document.getElementById('feedbackFooterBtn');
    if (footerFbBtn) {
      footerFbBtn.addEventListener('click', openFeedbackModal);
    }

    const shared = Share.parseShareFromUrl(window.location.href, CHAPTERS);
    if (shared) {
      ui.lang = shared.lang;
      ui.sharedMode = true;
      ui.sharedAnswers = shared.answers;
      ui.view = 'report';
      document.documentElement.lang = ui.lang === 'zh' ? 'zh-CN' : 'en';
      render();
      return;
    }

    loadProgress();
    document.documentElement.lang = ui.lang === 'zh' ? 'zh-CN' : 'en';
    render();
  }

  init();
})();
