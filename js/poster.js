window.BuffettApp = window.BuffettApp || {};

(function () {
  function wrapText(ctx, text, maxWidth) {
    const isCJK = /[\u4e00-\u9fff]/.test(text);
    const units = isCJK ? text.split('') : text.split(' ');
    const lines = [];
    let current = '';

    units.forEach((unit) => {
      const candidate = current ? (isCJK ? current + unit : current + ' ' + unit) : unit;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = unit;
      } else {
        current = candidate;
      }
    });
    if (current) lines.push(current);
    return lines;
  }

  function loadImageSafe(src, timeoutMs) {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      const img = new Image();
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, timeoutMs || 2200);

      img.onload = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(img);
        }
      };
      img.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      };
      img.src = src;
    });
  }

  function drawPosterContents(ctx, report, lang, portraitImg) {
    const t = window.BuffettApp.I18N[lang];
    const keys = window.BuffettApp.Scoring.TRAIT_KEYS;
    const total = report.totalChapters || 20;

    // Logical canvas coordinate space: 1080 x 1440 (rendered at 2x = 2160 x 2880 HD)
    const width = 1080;
    const height = 1440;

    // Warm archival paper background
    ctx.fillStyle = '#F6F2E9';
    ctx.fillRect(0, 0, width, height);

    // Outer double archival frame
    ctx.strokeStyle = '#BFB49E';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, width - 64, height - 64);
    ctx.strokeStyle = '#184231';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(46, 46, width - 92, height - 92);

    // Header kicker
    ctx.fillStyle = '#8D6A32';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE OMAHA CHRONICLE · FINAL EDITION · 1930–2025', width / 2, 98);

    // Double rule
    ctx.strokeStyle = '#1C1A17';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(88, 118);
    ctx.lineTo(width - 88, 118);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(88, 125);
    ctx.lineTo(width - 88, 125);
    ctx.stroke();

    // Main title
    ctx.fillStyle = '#1C1A17';
    ctx.font = lang === 'zh' ? 'bold 42px Georgia, "Songti SC", serif' : 'bold 38px Georgia, serif';
    ctx.fillText(t.reportTitle, width / 2, 184);

    // Hero row: Portrait (left) + Similarity Medallion (right)
    const heroY = 218;
    const heroH = 220;
    const portraitW = 200;
    const medallionW = 340;
    const gap = 28;
    const startX = (width - (portraitW + gap + medallionW)) / 2;

    // Portrait frame
    ctx.fillStyle = '#EFE9DC';
    ctx.fillRect(startX, heroY, portraitW, heroH);
    ctx.strokeStyle = '#8D6A32';
    ctx.lineWidth = 3;
    ctx.strokeRect(startX, heroY, portraitW, heroH);

    if (portraitImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(startX + 4, heroY + 4, portraitW - 8, heroH - 8);
      ctx.clip();
      const imgAspect = portraitImg.width / Math.max(1, portraitImg.height);
      const boxAspect = (portraitW - 8) / (heroH - 8);
      let drawW = portraitW - 8;
      let drawH = heroH - 8;
      let drawX = startX + 4;
      let drawY = heroY + 4;
      if (imgAspect > boxAspect) {
        drawW = drawH * imgAspect;
        drawX = startX + 4 - (drawW - (portraitW - 8)) / 2;
      } else {
        drawH = drawW / imgAspect;
        drawY = heroY + 4 - (drawH - (heroH - 8)) * 0.2;
      }
      ctx.drawImage(portraitImg, drawX, drawY, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#184231';
      ctx.font = 'bold 58px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('WB', startX + portraitW / 2, heroY + 122);
      ctx.fillStyle = '#8D6A32';
      ctx.font = 'bold 14px Georgia, serif';
      ctx.fillText('1930 – 2025', startX + portraitW / 2, heroY + 162);
    }

    // Green medallion box
    const medX = startX + portraitW + gap;
    ctx.fillStyle = '#184231';
    ctx.fillRect(medX, heroY, medallionW, heroH);
    ctx.strokeStyle = '#8D6A32';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(medX + 8, heroY + 8, medallionW - 16, heroH - 16);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F6F2E9';
    ctx.font = 'bold 96px Georgia, serif';
    ctx.fillText(`${report.similarity}%`, medX + medallionW / 2, heroY + 128);

    ctx.fillStyle = '#E4CFA3';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(report.archetype.enTag, medX + medallionW / 2, heroY + 178);

    // Archetype Title
    ctx.fillStyle = '#1C1A17';
    ctx.font = lang === 'zh' ? 'bold 38px Georgia, "Songti SC", serif' : 'bold 36px Georgia, serif';
    ctx.fillText(report.archetype.title, width / 2, 502);

    // Archetype Description
    ctx.fillStyle = '#544E45';
    ctx.font = lang === 'zh' ? '22px "PingFang SC", sans-serif' : '21px Georgia, serif';
    const descLines = wrapText(ctx, report.archetype.desc, width - 200);
    let y = 548;
    descLines.slice(0, 3).forEach((line) => {
      ctx.fillText(line, width / 2, y);
      y += 34;
    });

    // Dual Final Wealth + Match Stats (4 boxes)
    const statY = 672;
    const statGap = 14;
    const statW = (width - 176 - statGap * 3) / 4;
    const stats = [
      { v: `${report.exactCount} / ${total}`, l: t.exactMatches },
      { v: `${report.closeCount} / ${total}`, l: t.closeMatches },
      { v: report.finalWealthText, l: t.parallelWealth },
      { v: report.buffettPathWealthText, l: t.buffettPathWealth },
    ];
    stats.forEach((s, i) => {
      const sx = 88 + i * (statW + statGap);
      ctx.fillStyle = i === 3 ? '#E9E2D2' : '#EFE9DC';
      ctx.fillRect(sx, statY, statW, 112);
      ctx.strokeStyle = i === 2 ? '#184231' : '#D8D0C0';
      ctx.lineWidth = i === 2 ? 2 : 1.5;
      ctx.strokeRect(sx, statY, statW, 112);

      ctx.fillStyle = '#184231';
      ctx.font = 'bold 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.v, sx + statW / 2, statY + 52);

      ctx.fillStyle = '#544E45';
      ctx.font = lang === 'zh' ? '16px "PingFang SC", sans-serif' : '15px Georgia, serif';
      const lblLines = wrapText(ctx, s.l, statW - 14);
      ctx.fillText(lblLines[0] || s.l, sx + statW / 2, statY + 86);
    });

    // 5-Dimension Trait Bars
    let barY = 852;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1C1A17';
    ctx.font = lang === 'zh' ? 'bold 25px Georgia, "Songti SC", serif' : 'bold 25px Georgia, serif';
    ctx.fillText(t.radarTitle, 88, barY);
    barY += 42;

    keys.forEach((k) => {
      const label = t.traits[k];
      const uVal = report.userTraits[k];
      const bVal = report.buffettTraits[k];

      ctx.fillStyle = '#1C1A17';
      ctx.font = lang === 'zh' ? 'bold 21px "PingFang SC", sans-serif' : 'bold 20px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, 88, barY);

      ctx.fillStyle = '#544E45';
      ctx.font = '19px Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${uVal} / ${bVal}`, width - 88, barY);

      const trackY = barY + 12;
      const trackW = width - 176;
      ctx.fillStyle = '#E5DEC9';
      ctx.fillRect(88, trackY, trackW, 14);

      ctx.fillStyle = '#184231';
      ctx.fillRect(88, trackY, (trackW * uVal) / 100, 14);

      const pinX = 88 + (trackW * bVal) / 100;
      ctx.fillStyle = '#8D6A32';
      ctx.fillRect(pinX - 3, trackY - 5, 6, 24);

      barY += 68;
    });

    // Footer quote
    ctx.strokeStyle = '#D8D0C0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, 1268);
    ctx.lineTo(width - 88, 1268);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1C1A17';
    ctx.font = lang === 'zh' ? 'italic 21px Georgia, "Songti SC", serif' : 'italic 20px Georgia, serif';
    ctx.fillText(t.footerQuote, width / 2, 1316);

    ctx.fillStyle = '#8D6A32';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(t.posterFooter, width / 2, 1364);
  }

  async function exportMemorialPoster(report, lang) {
    const scale = 2; // 2160 x 2880 HD PNG
    const canvas = document.createElement('canvas');
    canvas.width = 1080 * scale;
    canvas.height = 1440 * scale;
    const ctx = canvas.getContext('2d');

    const portraitImg = await loadImageSafe('assets/portrait-legend.webp', 2000);

    ctx.save();
    ctx.scale(scale, scale);
    drawPosterContents(ctx, report, lang, portraitImg);
    ctx.restore();

    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch (_) {
      // Fallback if file:// tainted canvas with local image: redraw cleanly without external bitmap
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(scale, scale);
      drawPosterContents(ctx, report, lang, null);
      ctx.restore();
      dataUrl = canvas.toDataURL('image/png');
    }

    const link = document.createElement('a');
    link.download = `omaha-final-edition-${report.similarity}pct.png`;
    link.href = dataUrl;
    link.click();
  }

  window.BuffettApp.Poster = {
    exportMemorialPoster,
  };
})();
