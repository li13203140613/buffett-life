window.BuffettApp = window.BuffettApp || {};

(function () {
  /**
   * Pure deterministic state machine for the 12-second holding curve animation.
   * Supports injected clock (`now`) for unit testing, 1x/2x speed, skip, and single-settlement guard.
   */
  class TimelineEngine {
    constructor(options) {
      const opts = options || {};
      this.points = Array.isArray(opts.points) ? opts.points : [];
      this.durationMs = typeof opts.durationMs === 'number' && opts.durationMs > 0 ? opts.durationMs : 12000;
      this.now = typeof opts.now === 'function' ? opts.now : () => Date.now();
      this.onUpdate = typeof opts.onUpdate === 'function' ? opts.onUpdate : () => {};
      this.onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : () => {};

      this.speed = 1;
      this.virtualElapsed = 0;
      this.lastTickAt = null;
      this.running = false;
      this.completed = false;
      this.progress = 0;
    }

    start() {
      if (this.completed) return;
      this.running = true;
      this.lastTickAt = this.now();
      this.onUpdate(this.getState());
    }

    setSpeed(mult) {
      const valid = mult === 2 ? 2 : 1;
      if (this.running && !this.completed && this.lastTickAt !== null) {
        this.tick(this.now());
      }
      this.speed = valid;
    }

    tick(timestamp) {
      if (!this.running || this.completed) return this.getState();
      const nowTs = typeof timestamp === 'number' ? timestamp : this.now();
      if (this.lastTickAt === null) {
        this.lastTickAt = nowTs;
      }
      const rawDelta = Math.max(0, nowTs - this.lastTickAt);
      this.lastTickAt = nowTs;

      this.virtualElapsed += rawDelta * this.speed;
      this.progress = Math.min(1, this.virtualElapsed / this.durationMs);

      const state = this.getState();
      this.onUpdate(state);

      if (this.progress >= 1 && !this.completed) {
        this.completed = true;
        this.running = false;
        this.onComplete(this.getState());
      }
      return this.getState();
    }

    skip() {
      if (this.completed) return this.getState();
      this.virtualElapsed = this.durationMs;
      this.progress = 1;
      this.running = false;
      this.completed = true;
      const finalState = this.getState();
      this.onUpdate(finalState);
      this.onComplete(finalState);
      return finalState;
    }

    stop() {
      this.running = false;
    }

    getState() {
      const pts = this.points;
      if (!pts.length) {
        return {
          progress: this.progress,
          currentYear: 0,
          currentValue: 100,
          pctChange: 0,
          activeIndex: 0,
          activeCaption: { zh: '', en: '' },
          completed: this.completed,
          speed: this.speed,
          points: pts,
        };
      }

      const segments = Math.max(1, pts.length - 1);
      const scaled = this.progress * segments;
      const idx = Math.min(pts.length - 1, Math.floor(scaled));
      const nextIdx = Math.min(pts.length - 1, idx + 1);
      const localT = idx === nextIdx ? 0 : scaled - idx;

      const p0 = pts[idx];
      const p1 = pts[nextIdx];
      const currentValue = p0.value + (p1.value - p0.value) * localT;
      const currentYear = Math.round(p0.year + (p1.year - p0.year) * localT);
      const baseValue = pts[0].value || 100;
      const pctChange = ((currentValue - baseValue) / baseValue) * 100;

      const captionIdx = this.progress >= 1 ? pts.length - 1 : idx;

      return {
        progress: this.progress,
        currentYear,
        currentValue: Math.round(currentValue * 10) / 10,
        pctChange: Math.round(pctChange * 10) / 10,
        activeIndex: captionIdx,
        activeCaption: pts[captionIdx].caption,
        completed: this.completed,
        speed: this.speed,
        points: pts,
      };
    }
  }

  /**
   * 2D Canvas chart controller with ResizeObserver + window.resize auto-redraw.
   */
  class TimelineChart {
    constructor(canvas, points, lang) {
      this.canvas = canvas;
      this.points = points || [];
      this.lang = lang || 'zh';
      this.lastProgress = 0;
      this._ro = null;
      this._onWindowResize = () => this.draw(this.lastProgress);

      if (typeof ResizeObserver !== 'undefined' && canvas && canvas.parentElement) {
        this._ro = new ResizeObserver(() => this.draw(this.lastProgress));
        this._ro.observe(canvas.parentElement);
      }
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('resize', this._onWindowResize);
      }
    }

    setLang(lang) {
      this.lang = lang;
      this.draw(this.lastProgress);
    }

    destroy() {
      if (this._ro) {
        this._ro.disconnect();
        this._ro = null;
      }
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('resize', this._onWindowResize);
      }
    }

    draw(progress) {
      this.lastProgress = Math.max(0, Math.min(1, progress));
      if (!this.canvas || !this.points.length) return;

      const parent = this.canvas.parentElement;
      const cssW = Math.max(260, Math.floor((parent ? parent.clientWidth : 520) || 520));
      const cssH = 210;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(cssW * dpr);
      this.canvas.height = Math.floor(cssH * dpr);
      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;

      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#faf6ee';
      ctx.fillRect(0, 0, cssW, cssH);

      const padL = 48;
      const padR = 20;
      const padT = 22;
      const padB = 34;
      const plotW = cssW - padL - padR;
      const plotH = cssH - padT - padB;

      const values = this.points.map((p) => p.value);
      const minVal = Math.min(100, ...values) * 0.9;
      const maxVal = Math.max(100, ...values) * 1.08;
      const span = Math.max(10, maxVal - minVal);

      const xFor = (i) => padL + (i / Math.max(1, this.points.length - 1)) * plotW;
      const yFor = (v) => padT + plotH - ((v - minVal) / span) * plotH;

      // Subtle horizontal grid lines
      ctx.strokeStyle = '#e4dccb';
      ctx.lineWidth = 1;
      for (let g = 0; g <= 3; g++) {
        const gy = padT + (plotH * g) / 3;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(cssW - padR, gy);
        ctx.stroke();

        const labelVal = maxVal - (span * g) / 3;
        const pct = Math.round(((labelVal - 100) / 100) * 100);
        ctx.fillStyle = '#7e766b';
        ctx.font = '11px Georgia, serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${pct >= 0 ? '+' : ''}${pct}%`, padL - 6, gy + 4);
      }

      // Baseline 100 dashed line
      const yBase = yFor(100);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#8d6a32';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, yBase);
      ctx.lineTo(cssW - padR, yBase);
      ctx.stroke();
      ctx.restore();

      // Year x-axis labels
      ctx.fillStyle = '#544e45';
      ctx.font = '11px Georgia, serif';
      ctx.textAlign = 'center';
      this.points.forEach((pt, idx) => {
        if (this.points.length <= 6 || idx === 0 || idx === this.points.length - 1 || idx % 2 === 0) {
          ctx.fillText(String(pt.year), xFor(idx), cssH - 12);
        }
      });

      // Compute visible path up to progress
      const segments = Math.max(1, this.points.length - 1);
      const scaled = this.lastProgress * segments;
      const wholeIdx = Math.min(this.points.length - 1, Math.floor(scaled));
      const frac = wholeIdx < this.points.length - 1 ? scaled - wholeIdx : 0;

      const drawnPts = [];
      for (let i = 0; i <= wholeIdx; i++) {
        drawnPts.push({ x: xFor(i), y: yFor(this.points[i].value), v: this.points[i].value });
      }
      if (frac > 0 && wholeIdx < this.points.length - 1) {
        const p0 = this.points[wholeIdx];
        const p1 = this.points[wholeIdx + 1];
        const ix = xFor(wholeIdx) + (xFor(wholeIdx + 1) - xFor(wholeIdx)) * frac;
        const iv = p0.value + (p1.value - p0.value) * frac;
        drawnPts.push({ x: ix, y: yFor(iv), v: iv });
      }

      const lastPt = drawnPts[drawnPts.length - 1];
      const isDown = lastPt && lastPt.v < 100;
      const strokeColor = isDown ? '#8b3328' : '#184231';
      const fillColor = isDown ? 'rgba(139, 51, 40, 0.12)' : 'rgba(24, 66, 49, 0.14)';

      if (drawnPts.length >= 2) {
        // Area fill
        ctx.beginPath();
        ctx.moveTo(drawnPts[0].x, yBase);
        drawnPts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(lastPt.x, yBase);
        ctx.closePath();
        ctx.fillStyle = fillColor;
        ctx.fill();

        // Main curve
        ctx.beginPath();
        ctx.moveTo(drawnPts[0].x, drawnPts[0].y);
        for (let i = 1; i < drawnPts.length; i++) {
          ctx.lineTo(drawnPts[i].x, drawnPts[i].y);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Dots on passed milestones
      for (let i = 0; i <= wholeIdx; i++) {
        ctx.beginPath();
        ctx.arc(xFor(i), yFor(this.points[i].value), 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fcf9f2';
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // Highlighted current head dot
      if (lastPt) {
        ctx.beginPath();
        ctx.arc(lastPt.x, lastPt.y, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = strokeColor;
        ctx.fill();
        ctx.strokeStyle = '#fcf9f2';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  window.BuffettApp.Timeline = {
    TimelineEngine,
    TimelineChart,
  };
})();
