window.BuffettApp = window.BuffettApp || {};

(function () {
  function clampStat(val) {
    return Math.max(0, Math.min(100, Math.round(val)));
  }

  function formatMonthKey(year, month) {
    return `${year}-${String(month).padStart(2, '0')}`;
  }

  function formatStockPrice(currency, price) {
    const cur = currency || '$';
    if (price >= 1000) {
      return `${cur}${Math.round(price).toLocaleString('en-US')}`;
    }
    return `${cur}${Number(price).toFixed(2)}`;
  }

  // Smooth baseline wealth curve by age (USD) before decision multiplier
  const AGE_WEALTH_ANCHORS = [
    [0, 0],
    [5, 0.25],
    [6, 0.30],
    [11, 120],
    [15, 1800],
    [17, 5000],
    [20, 10000],
    [26, 174000],
    [28, 260000],
    [33, 1800000],
    [35, 7000000],
    [39, 25000000],
    [42, 35000000],
    [43, 65000000],
    [50, 350000000],
    [58, 2300000000],
    [63, 8300000000],
    [69, 30000000000],
    [74, 42000000000],
    [78, 55000000000],
    [81, 58000000000],
    [86, 75000000000],
    [90, 88000000000],
    [94, 145000000000],
    [95, 148000000000],
  ];

  function interpolateBaselineWealth(ageDecimal) {
    if (ageDecimal <= 0) return 0;
    for (let i = 1; i < AGE_WEALTH_ANCHORS.length; i++) {
      const [a1, w1] = AGE_WEALTH_ANCHORS[i - 1];
      const [a2, w2] = AGE_WEALTH_ANCHORS[i];
      if (ageDecimal <= a2) {
        const t = (ageDecimal - a1) / Math.max(1, a2 - a1);
        if (w1 <= 0 || w2 <= 0) return w1 + (w2 - w1) * t;
        // Geometric interpolation for realistic compounding feel
        return w1 * Math.pow(w2 / w1, t);
      }
    }
    return AGE_WEALTH_ANCHORS[AGE_WEALTH_ANCHORS.length - 1][1];
  }

  class LifeSimEngine {
    constructor(options) {
      const opts = options || {};
      this.chapters = opts.chapters || window.BuffettApp.CHAPTERS || [];
      this.chronicle = opts.chronicle || window.BuffettApp.Chronicle;
      this.scoring = opts.scoring || window.BuffettApp.Scoring;
      this.rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
      this.reset();
    }

    reset() {
      this.currentYear = this.chronicle.START_YEAR; // 1930
      this.currentMonth = this.chronicle.START_MONTH || 8; // August 1930
      this.age = this._computeAge(this.currentYear, this.currentMonth);
      this.speed = 1;
      this.autoDecide = false;
      this.completed = false;
      this.focusWealthBonus = 1;
      this.realizedStockFactor = 1;

      this.holdings = [];
      this.selectedHoldingId = null;
      this.soldHoldings = [];

      const initFocuses = this.chronicle.getFocusOptionsForAge(0);
      this.activeFocus = initFocuses[0].id;

      this.stats = {
        health: 86,
        happiness: 78,
        knowledge: 18,
        relationships: 82,
      };

      this.answers = {};
      this.wealth = 0;
      this.records = [];
      this._recordSeq = 1;

      this._recordMonthEvents(this.currentYear, this.currentMonth);
      return this.getSnapshot();
    }

    _computeAge(year, month) {
      if (typeof this.chronicle.computeAge === 'function') {
        return this.chronicle.computeAge(year, month);
      }
      return month >= 8 ? Math.max(0, year - this.chronicle.START_YEAR) : Math.max(0, year - this.chronicle.START_YEAR - 1);
    }

    _dateOrdinal(year, month) {
      return year * 12 + (month - 1);
    }

    _recordMonthEvents(year, month) {
      const events =
        typeof this.chronicle.getEventsForMonth === 'function'
          ? this.chronicle.getEventsForMonth(year, month)
          : [];
      let hasHeadline = false;
      events.forEach((ev) => {
        if (ev.headline) hasHeadline = true;
        this.records.push({
          id: `rec_${this._recordSeq++}`,
          year,
          month,
          age: this._computeAge(year, month),
          type: 'life',
          tag: ev.tag || null,
          headline: ev.headline || null,
          text: { zh: ev.zh, en: ev.en },
          starred: false,
        });
      });
      return { count: events.length, hasHeadline };
    }

    getChapterDate(chapter) {
      if (!chapter) {
        return { year: this.chronicle.END_YEAR, month: this.chronicle.END_MONTH || 12 };
      }
      if (this.chronicle.CHAPTER_DATES && this.chronicle.CHAPTER_DATES[chapter.id]) {
        return this.chronicle.CHAPTER_DATES[chapter.id];
      }
      const mapped = this.chronicle.CHAPTER_YEARS[chapter.id];
      const y = typeof mapped === 'number' ? mapped : parseInt(String(chapter.year), 10) || this.chronicle.END_YEAR;
      return { year: y, month: 6 };
    }

    getChapterYear(chapter) {
      return this.getChapterDate(chapter).year;
    }

    getPendingChapter() {
      const nowOrd = this._dateOrdinal(this.currentYear, this.currentMonth);
      for (let i = 0; i < this.chapters.length; i++) {
        const ch = this.chapters[i];
        if (!this.answers[ch.id]) {
          const d = this.getChapterDate(ch);
          if (this._dateOrdinal(d.year, d.month) <= nowOrd) {
            return ch;
          }
        }
      }
      return null;
    }

    getNextUpcomingChapter() {
      for (let i = 0; i < this.chapters.length; i++) {
        const ch = this.chapters[i];
        if (!this.answers[ch.id]) {
          return ch;
        }
      }
      return null;
    }

    getAnsweredCount() {
      return Object.keys(this.answers).length;
    }

    setSpeed(speed) {
      if ([1, 2, 4, 8].includes(speed)) {
        this.speed = speed;
      }
      return this.speed;
    }

    toggleAutoDecide(forceValue) {
      this.autoDecide = typeof forceValue === 'boolean' ? forceValue : !this.autoDecide;
      return this.autoDecide;
    }

    setFocus(focusId) {
      const options = this.chronicle.getFocusOptionsForAge(this.age);
      if (options.some((o) => o.id === focusId)) {
        this.activeFocus = focusId;
      }
      return this.activeFocus;
    }

    toggleStar(recordId) {
      const rec = this.records.find((r) => r.id === recordId);
      if (rec) {
        rec.starred = !rec.starred;
        return rec.starred;
      }
      return false;
    }

    _syncFocusForAge() {
      const options = this.chronicle.getFocusOptionsForAge(this.age);
      if (!options.some((o) => o.id === this.activeFocus)) {
        this.activeFocus = options[0].id;
      }
      return options.find((o) => o.id === this.activeFocus) || options[0];
    }

    get activeHolding() {
      return this._getSelectedHolding();
    }

    _getSelectedHolding() {
      if (!Array.isArray(this.holdings) || this.holdings.length === 0) return null;
      if (this.selectedHoldingId) {
        const found = this.holdings.find((h) => h.id === this.selectedHoldingId);
        if (found) return found;
      }
      this.selectedHoldingId = this.holdings[0].id;
      return this.holdings[0];
    }

    _getStockProfile(stockId) {
      const catalog =
        (this.chronicle && (this.chronicle.STOCK_CATALOG || this.chronicle.STOCK_PROFILES)) || {};
      return catalog[stockId] || null;
    }

    selectHolding(stockId) {
      if (!stockId || !Array.isArray(this.holdings)) return null;
      const found = this.holdings.find((h) => h.id === stockId);
      if (!found) return null;
      this.selectedHoldingId = found.id;
      return found;
    }

    _updateHoldingsPrices() {
      if (!Array.isArray(this.holdings) || this.holdings.length === 0) return;
      if (typeof this.chronicle.getStockPriceAt !== 'function') return;

      const label = formatMonthKey(this.currentYear, this.currentMonth);
      this.holdings.forEach((h) => {
        if (!h || h.sold) return;
        const price = this.chronicle.getStockPriceAt(h.id, this.currentYear, this.currentMonth);
        h.currentPrice = price;
        const buyP = Math.max(0.01, h.buyPrice);
        h.pnlPct = Number((((price - buyP) / buyP) * 100).toFixed(1));

        const pts = h.points || (h.points = []);
        if (pts.length === 0 || pts[pts.length - 1].label !== label) {
          pts.push({
            year: this.currentYear,
            month: this.currentMonth,
            label,
            price,
          });
          // Cap stored chart points at 180 months (15 years) for crisp rendering & lean serialization
          if (pts.length > 180) {
            h.points = pts.slice(-180);
          }
        } else {
          pts[pts.length - 1].price = price;
        }
      });
    }

    _openHoldingFromDecision(chapterId, optionId) {
      if (typeof this.chronicle.getStockConfigForDecision !== 'function') return null;
      const cfg = this.chronicle.getStockConfigForDecision(chapterId, optionId);
      if (!cfg) return null;

      // Ignore duplicate if this stock is already in current holdings
      if (this.holdings.some((h) => h.id === cfg.id)) {
        return null;
      }

      const buyPrice = this.chronicle.getStockPriceAt(cfg.id, this.currentYear, this.currentMonth);
      const label = formatMonthKey(this.currentYear, this.currentMonth);
      const newHolding = {
        id: cfg.id,
        chapterId,
        ticker: cfg.ticker,
        currency: cfg.currency || '$',
        name: { zh: cfg.name.zh, en: cfg.name.en },
        buyYear: this.currentYear,
        buyMonth: this.currentMonth,
        buyPrice,
        currentPrice: buyPrice,
        pnlPct: 0,
        points: [
          {
            year: this.currentYear,
            month: this.currentMonth,
            label,
            price: buyPrice,
          },
        ],
        sold: false,
        sellPrice: null,
        sellYear: null,
        sellMonth: null,
        sellDate: null,
      };
      this.holdings.push(newHolding);
      this.selectedHoldingId = newHolding.id;
      return newHolding;
    }

    sellActiveHolding(stockId) {
      const h = stockId
        ? this.holdings.find((item) => item.id === stockId)
        : this._getSelectedHolding();
      if (!h || h.sold) {
        return { ok: false, error: 'no_active_holding' };
      }

      const buyP = Math.max(0.01, h.buyPrice);
      const returnPct = Number((((h.currentPrice - buyP) / buyP) * 100).toFixed(1));
      const sign = returnPct > 0 ? '+' : '';
      const pctStr = `${sign}${returnPct.toFixed(1)}%`;
      const priceStr = formatStockPrice(h.currency, h.currentPrice);

      const profile = this._getStockProfile(h.id);
      const anchors = profile && Array.isArray(profile.anchors) ? profile.anchors : [];
      const peakOrFinalPrice =
        anchors.length > 0 ? anchors[anchors.length - 1][1] : h.currentPrice;
      const sellBase = Math.max(0.01, h.currentPrice);
      const afterSellPct = Number((((peakOrFinalPrice - sellBase) / sellBase) * 100).toFixed(1));

      const soldRecord = {
        ...h,
        sold: true,
        sellPrice: h.currentPrice,
        sellYear: this.currentYear,
        sellMonth: this.currentMonth,
        sellDate: formatMonthKey(this.currentYear, this.currentMonth),
        returnPct,
        pnlPct: returnPct,
        peakOrFinalPrice,
        afterSellPct,
        points: h.points.slice(),
      };

      this.soldHoldings.push(soldRecord);
      this.holdings = this.holdings.filter((item) => item.id !== h.id);
      if (this.selectedHoldingId === h.id) {
        this.selectedHoldingId = this.holdings.length > 0 ? this.holdings[0].id : null;
      }

      // Settle realized P&L into net worth multiplier
      const tradeMult = Math.max(0.72, Math.min(1.42, 1 + (returnPct / 100) * 0.12));
      this.realizedStockFactor = Math.max(0.55, Math.min(1.85, this.realizedStockFactor * tradeMult));

      this.records.push({
        id: `rec_${this._recordSeq++}`,
        year: this.currentYear,
        month: this.currentMonth,
        age: this.age,
        type: 'trade',
        ticker: soldRecord.ticker,
        pnlPct: returnPct,
        text: {
          zh: `你主动卖出了${soldRecord.name.zh} (${soldRecord.ticker})，成交价 ${priceStr}，累计收益 ${pctStr}。`,
          en: `You sold ${soldRecord.name.en} (${soldRecord.ticker}) at ${priceStr}, locking in ${pctStr}.`,
        },
        starred: false,
      });

      this._recomputeWealth();
      return { ok: true, sold: soldRecord, wealth: this.wealth };
    }

    _recomputeWealth() {
      const answeredCount = this.getAnsweredCount();
      if (answeredCount === this.chapters.length && this.completed && this.scoring) {
        // At 20/20 answered and finished, align with Scoring.calculateProgressWealth adjusted by autonomous trades
        this.wealth =
          this.scoring.calculateProgressWealth(this.chapters, this.answers) *
          this.realizedStockFactor;
        return this.wealth;
      }

      const ageDecimal = Math.max(
        0,
        (this.currentYear - this.chronicle.START_YEAR) + (this.currentMonth - 8) / 12
      );
      const baseline = interpolateBaselineWealth(ageDecimal);
      if (baseline <= 0) {
        this.wealth = 0;
        return 0;
      }

      let ratio = 1;
      this.chapters.forEach((ch) => {
        const chosenId = this.answers[ch.id];
        if (!chosenId) return;
        const chosen = ch.options.find((o) => o.id === chosenId);
        const buffett = ch.options.find((o) => o.isBuffett);
        if (chosen && buffett && buffett.wealthFactor > 0) {
          ratio *= Math.pow(chosen.wealthFactor / buffett.wealthFactor, 0.55);
        }
      });
      ratio = Math.max(0.04, Math.min(2.6, ratio));

      // Subtle live reflection of all active holdings' unrealized P&L
      let liveFactor = 1;
      if (this.holdings.length > 0) {
        const avgPnl =
          this.holdings.reduce((sum, item) => sum + (item.pnlPct || 0), 0) / this.holdings.length;
        liveFactor = Math.max(0.84, Math.min(1.28, 1 + (avgPnl / 100) * 0.06));
      }

      this.wealth =
        baseline *
        ratio *
        Math.min(1.18, this.focusWealthBonus) *
        this.realizedStockFactor *
        liveFactor;
      return this.wealth;
    }

    _applyAnnualEvolution() {
      const focus = this._syncFocusForAge();
      const d = focus.delta || {};

      let healthDrift = 0;
      if (this.age >= 75) healthDrift = -1;
      else if (this.age <= 25) healthDrift = 0.4;

      const knowledgeDrift = this.age >= 6 ? 0.6 : 0.3;

      this.stats.health = clampStat(this.stats.health + (d.health || 0) + healthDrift);
      this.stats.happiness = clampStat(this.stats.happiness + (d.happiness || 0));
      this.stats.knowledge = clampStat(this.stats.knowledge + (d.knowledge || 0) + knowledgeDrift);
      this.stats.relationships = clampStat(this.stats.relationships + (d.relationships || 0));

      if (focus.wealthBoost > 0) {
        this.focusWealthBonus = Math.min(1.18, this.focusWealthBonus + focus.wealthBoost * 0.004);
      }

      if (this.currentYear === 1952 || this.currentYear === 1959 || this.currentYear === 2006) {
        this.stats.relationships = clampStat(this.stats.relationships + 5);
        this.stats.happiness = clampStat(this.stats.happiness + 4);
      }
      if (this.currentYear === 1964 || this.currentYear === 2004 || this.currentYear === 2023) {
        this.stats.happiness = clampStat(this.stats.happiness - 6);
      }
      if (this.currentYear === 2012) {
        this.stats.health = clampStat(this.stats.health - 5);
      }
    }

    stepMonth() {
      if (this.completed) {
        return { status: 'completed', year: this.currentYear, month: this.currentMonth };
      }

      const existingPending = this.getPendingChapter();
      if (existingPending) {
        return {
          status: 'pending_decision',
          chapter: existingPending,
          year: this.currentYear,
          month: this.currentMonth,
        };
      }

      const endYear = this.chronicle.END_YEAR;
      const endMonth = this.chronicle.END_MONTH || 12;
      if (this.currentYear > endYear || (this.currentYear === endYear && this.currentMonth >= endMonth)) {
        this.completed = true;
        this._recomputeWealth();
        return { status: 'completed', year: this.currentYear, month: this.currentMonth };
      }

      // Advance exactly 1 calendar month
      if (this.currentMonth >= 12) {
        this.currentYear += 1;
        this.currentMonth = 1;
      } else {
        this.currentMonth += 1;
      }

      this.age = this._computeAge(this.currentYear, this.currentMonth);

      // Apply annual stat evolution once per birthday year (August)
      if (this.currentMonth === 8) {
        this._applyAnnualEvolution();
      }

      // Update live stock prices for all active heavy positions
      this._updateHoldingsPrices();

      // Record any authentic monthly chronicle events
      const evMeta = this._recordMonthEvents(this.currentYear, this.currentMonth);

      this._recomputeWealth();

      const newPending = this.getPendingChapter();
      if (newPending) {
        return {
          status: 'pending_decision',
          chapter: newPending,
          year: this.currentYear,
          month: this.currentMonth,
          hasHeadline: evMeta.hasHeadline,
        };
      }

      if (
        this.currentYear >= endYear &&
        this.currentMonth >= endMonth &&
        this.getAnsweredCount() >= this.chapters.length
      ) {
        this.completed = true;
        this._recomputeWealth();
        return {
          status: 'completed',
          year: this.currentYear,
          month: this.currentMonth,
          hasHeadline: evMeta.hasHeadline,
        };
      }

      return {
        status: 'advanced',
        year: this.currentYear,
        month: this.currentMonth,
        hasHeadline: evMeta.hasHeadline,
      };
    }

    stepYear() {
      let lastRes = { status: 'advanced', year: this.currentYear, month: this.currentMonth };
      for (let i = 0; i < 12; i++) {
        lastRes = this.stepMonth();
        if (lastRes.status !== 'advanced') {
          return lastRes;
        }
      }
      return lastRes;
    }

    fastForwardToNextDecision() {
      if (this.completed) {
        return { status: 'completed', jumpedMonths: 0, year: this.currentYear, month: this.currentMonth };
      }

      const existingPending = this.getPendingChapter();
      let autoResolved = null;
      if (existingPending) {
        if (!this.autoDecide) {
          return {
            status: 'pending_decision',
            chapter: existingPending,
            jumpedMonths: 0,
            year: this.currentYear,
            month: this.currentMonth,
          };
        }
        const optId = this.pickAutoOption(existingPending);
        if (optId) {
          this.submitDecision(existingPending.id, optId);
          autoResolved = existingPending.id;
        }
        if (this.completed) {
          return {
            status: 'completed',
            jumpedMonths: 0,
            autoResolved,
            year: this.currentYear,
            month: this.currentMonth,
          };
        }
        const nextSameMonth = this.getPendingChapter();
        if (nextSameMonth) {
          return {
            status: 'pending_decision',
            chapter: nextSameMonth,
            jumpedMonths: 0,
            autoResolved,
            year: this.currentYear,
            month: this.currentMonth,
          };
        }
      }

      let jumpedMonths = 0;
      while (!this.completed) {
        const res = this.stepMonth();
        if (res.status === 'advanced') {
          jumpedMonths++;
          continue;
        }
        if (res.status === 'pending_decision') {
          jumpedMonths++;
          return {
            status: 'pending_decision',
            chapter: res.chapter,
            jumpedMonths,
            autoResolved,
            year: this.currentYear,
            month: this.currentMonth,
          };
        }
        if (res.status === 'completed') {
          return {
            status: 'completed',
            jumpedMonths,
            autoResolved,
            year: this.currentYear,
            month: this.currentMonth,
          };
        }
      }
      return {
        status: 'completed',
        jumpedMonths,
        autoResolved,
        year: this.currentYear,
        month: this.currentMonth,
      };
    }

    submitDecision(chapterId, optionId) {
      const ch = this.chapters.find((c) => c.id === chapterId);
      if (!ch) return { ok: false, error: 'chapter_not_found' };
      const opt = ch.options.find((o) => o.id === optionId);
      if (!opt) return { ok: false, error: 'option_not_found' };
      if (this.answers[chapterId]) return { ok: false, error: 'already_answered' };

      this.answers[chapterId] = optionId;

      const tr = opt.traits || {};
      const knowDelta = ((tr.insight || 5) + (tr.competence || 5) - 10) * 0.45;
      const happyDelta = ((tr.patience || 5) - 5) * 0.4;
      const relDelta = ((tr.margin || 5) - 5) * 0.35;
      const healthDelta = (tr.contrarian || 5) >= 8 ? -1 : 1;

      this.stats.knowledge = clampStat(this.stats.knowledge + knowDelta);
      this.stats.happiness = clampStat(this.stats.happiness + happyDelta);
      this.stats.relationships = clampStat(this.stats.relationships + relDelta);
      this.stats.health = clampStat(this.stats.health + healthDelta);

      // Open heavy stock position if this decision buys/holds a core stock
      const openedHolding = this._openHoldingFromDecision(chapterId, optionId);

      this.records.push({
        id: `rec_${this._recordSeq++}`,
        year: this.currentYear,
        month: this.currentMonth,
        age: this.age,
        type: 'decision',
        chapterId: ch.id,
        text: {
          zh: `抉择 · ${ch.title.zh} — 你选择了「${opt.label.zh}」。${opt.consequence.zh}`,
          en: `Decision · ${ch.title.en} — You chose "${opt.label.en}". ${opt.consequence.en}`,
        },
        starred: false,
      });

      this._recomputeWealth();

      const endYear = this.chronicle.END_YEAR;
      const endMonth = this.chronicle.END_MONTH || 12;
      const nextPending = this.getPendingChapter();
      if (
        !nextPending &&
        this.currentYear >= endYear &&
        this.currentMonth >= endMonth &&
        this.getAnsweredCount() >= this.chapters.length
      ) {
        this.completed = true;
      }

      return {
        ok: true,
        chapter: ch,
        chosenOption: opt,
        openedHolding,
        nextPending,
        completed: this.completed,
      };
    }

    pickAutoOption(chapter) {
      if (!chapter || !Array.isArray(chapter.options) || chapter.options.length === 0) return null;
      const roll = this.rng();
      const buffettOpt = chapter.options.find((o) => o.isBuffett);
      if (buffettOpt && roll < 0.65) {
        return buffettOpt.id;
      }
      const idx = Math.floor(this.rng() * chapter.options.length);
      return chapter.options[Math.min(idx, chapter.options.length - 1)].id;
    }

    getSnapshot() {
      const selected = this._getSelectedHolding();
      return {
        currentYear: this.currentYear,
        currentMonth: this.currentMonth,
        age: this.age,
        speed: this.speed,
        autoDecide: this.autoDecide,
        activeFocus: this._syncFocusForAge().id,
        stats: { ...this.stats },
        wealth: this.wealth,
        answers: { ...this.answers },
        answeredCount: this.getAnsweredCount(),
        totalChapters: this.chapters.length,
        pendingChapter: this.getPendingChapter(),
        nextUpcomingChapter: this.getNextUpcomingChapter(),
        holdings: this.holdings.map((h) => ({ ...h, points: h.points.slice() })),
        selectedHoldingId: this.selectedHoldingId,
        activeHolding: selected
          ? { ...selected, points: selected.points.slice() }
          : null,
        soldHoldings: this.soldHoldings.slice(),
        records: this.records.slice(),
        completed: this.completed,
      };
    }

    serialize() {
      return {
        v: 4,
        currentYear: this.currentYear,
        currentMonth: this.currentMonth,
        speed: this.speed,
        autoDecide: this.autoDecide,
        activeFocus: this.activeFocus,
        focusWealthBonus: this.focusWealthBonus,
        realizedStockFactor: this.realizedStockFactor,
        holdings: this.holdings,
        selectedHoldingId: this.selectedHoldingId,
        activeHolding: this._getSelectedHolding(),
        soldHoldings: this.soldHoldings,
        stats: { ...this.stats },
        answers: { ...this.answers },
        records: this.records,
        completed: this.completed,
      };
    }

    hydrate(data) {
      if (!data || (data.v !== 4 && data.v !== 3)) return false;
      const year = Number(data.currentYear);
      if (!Number.isFinite(year) || year < this.chronicle.START_YEAR || year > this.chronicle.END_YEAR) {
        return false;
      }
      const rawMonth = Number(data.currentMonth);
      const month = Number.isFinite(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : 8;
      this.currentYear = year;
      this.currentMonth = month;
      this.age = this._computeAge(year, month);
      this.speed = [1, 2, 4, 8].includes(data.speed) ? data.speed : 1;
      this.autoDecide = Boolean(data.autoDecide);
      this.activeFocus = data.activeFocus || this.chronicle.getFocusOptionsForAge(this.age)[0].id;
      this.focusWealthBonus = typeof data.focusWealthBonus === 'number' ? data.focusWealthBonus : 1;
      this.realizedStockFactor =
        typeof data.realizedStockFactor === 'number' ? data.realizedStockFactor : 1;
      if (Array.isArray(data.holdings)) {
        this.holdings = data.holdings.filter((h) => h && !h.sold);
      } else if (data.activeHolding && !data.activeHolding.sold) {
        this.holdings = [data.activeHolding];
      } else {
        this.holdings = [];
      }
      if (data.selectedHoldingId && this.holdings.some((h) => h.id === data.selectedHoldingId)) {
        this.selectedHoldingId = data.selectedHoldingId;
      } else {
        this.selectedHoldingId = this.holdings.length > 0 ? this.holdings[0].id : null;
      }
      this.soldHoldings = Array.isArray(data.soldHoldings) ? data.soldHoldings : [];
      if (data.stats) {
        this.stats = {
          health: clampStat(data.stats.health ?? 86),
          happiness: clampStat(data.stats.happiness ?? 78),
          knowledge: clampStat(data.stats.knowledge ?? 18),
          relationships: clampStat(data.stats.relationships ?? 82),
        };
      }
      this.answers = data.answers && typeof data.answers === 'object' ? { ...data.answers } : {};
      if (Array.isArray(data.records) && data.records.length > 0) {
        this.records = data.records.map((r) => ({
          ...r,
          month: typeof r.month === 'number' && r.month >= 1 && r.month <= 12 ? r.month : 8,
        }));
      }
      this._recordSeq = this.records.length + 1;
      this.completed = Boolean(data.completed);
      this._recomputeWealth();
      return true;
    }
  }

  window.BuffettApp.LifeSimEngine = LifeSimEngine;
})();
