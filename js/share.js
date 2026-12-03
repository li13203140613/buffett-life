window.BuffettApp = window.BuffettApp || {};

(function () {
  function encodeAnswers(chapters, answers) {
    if (!Array.isArray(chapters) || !answers) return '';
    return chapters
      .map((ch) => {
        const id = answers[ch.id];
        const valid = ch.options.some((o) => o.id === id);
        return valid ? id : ch.options[0].id;
      })
      .join('');
  }

  function decodeAnswers(chapters, code) {
    if (!Array.isArray(chapters) || typeof code !== 'string') return null;
    const trimmed = code.trim().toLowerCase();
    if (trimmed.length !== chapters.length) return null;

    const result = {};
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const char = trimmed[i];
      const exists = ch.options.some((o) => o.id === char);
      if (!exists) return null;
      result[ch.id] = char;
    }
    return result;
  }

  function buildShareUrl(baseUrl, chapters, answers, lang) {
    const code = encodeAnswers(chapters, answers);
    const safeLang = lang === 'en' ? 'en' : 'zh';
    try {
      const url = new URL(baseUrl);
      url.searchParams.set('r', code);
      url.searchParams.set('l', safeLang);
      url.searchParams.set('v', '2');
      url.hash = '';
      return url.toString();
    } catch (_) {
      const cleanBase = String(baseUrl || '').split('?')[0].split('#')[0];
      return `${cleanBase}?r=${encodeURIComponent(code)}&l=${safeLang}&v=2`;
    }
  }

  function parseShareFromUrl(urlStr, chapters) {
    try {
      const url = new URL(urlStr);
      const r = url.searchParams.get('r');
      if (!r) return null;
      const answers = decodeAnswers(chapters, r);
      if (!answers) return null;
      const rawLang = url.searchParams.get('l');
      const lang = rawLang === 'en' ? 'en' : 'zh';
      const version = url.searchParams.get('v') || '2';
      return { answers, lang, version };
    } catch (_) {
      return null;
    }
  }

  function buildShareText(report, shareUrl, lang) {
    if (lang === 'zh') {
      return `我在《重走巴菲特的一生》中与巴菲特相似度达 ${report.similarity}%，获得称号「${report.archetype.title}」！同样起点与规则下，我的终局净值 ${report.finalWealthText} vs 巴菲特路线 ${report.buffettPathWealthText}。你会在哪一年做出不同选择？ ${shareUrl}`;
    }
    return `I scored ${report.similarity}% similarity to Warren Buffett ("${report.archetype.title}") in Walking in Buffett's Shoes! Same rules: my net worth ${report.finalWealthText} vs Buffett's path ${report.buffettPathWealthText}. Which year would you choose differently? ${shareUrl}`;
  }

  function buildShareTitle(report, lang) {
    if (lang === 'zh') {
      return `我与巴菲特相似度 ${report.similarity}% ·「${report.archetype.title}」| 重走巴菲特的一生`;
    }
    return `${report.similarity}% Buffett Similarity · "${report.archetype.title}" | Walking in Buffett's Shoes`;
  }

  function buildPlatformLinks(report, shareUrl, lang) {
    const title = buildShareTitle(report, lang);
    const fullText = buildShareText(report, shareUrl, lang);
    const textWithoutUrl =
      lang === 'zh'
        ? `我在《重走巴菲特的一生》中与巴菲特相似度达 ${report.similarity}%，称号「${report.archetype.title}」！终局净值 ${report.finalWealthText} vs 巴菲特路线 ${report.buffettPathWealthText}。你会在哪一年做出不同选择？`
        : `I scored ${report.similarity}% similarity to Warren Buffett ("${report.archetype.title}")! My simulated net worth: ${report.finalWealthText} vs Buffett's path: ${report.buffettPathWealthText}. Which year would you choose differently?`;

    return {
      twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(textWithoutUrl)}&url=${encodeURIComponent(shareUrl)}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`,
      reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(fullText)}`,
    };
  }

  async function copyToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fall through to execCommand fallback (e.g. iframe / non-HTTPS)
      }
    }
    if (typeof document === 'undefined') return false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  async function nativeShare({ title, text, url }) {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return 'unsupported';
    }
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      return 'unsupported';
    }
  }

  window.BuffettApp.Share = {
    encodeAnswers,
    decodeAnswers,
    buildShareUrl,
    parseShareFromUrl,
    buildShareText,
    buildShareTitle,
    buildPlatformLinks,
    copyToClipboard,
    nativeShare,
  };
})();
