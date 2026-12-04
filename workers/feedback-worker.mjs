/**
 * Cloudflare Worker for buffett.life /api/feedback
 *
 * Required secrets / environment variables (configured via `wrangler secret put`):
 *   - TG_BOT_TOKEN: Telegram Bot API token
 *   - TG_CHAT_ID:   Target Telegram chat or channel ID
 * Optional environment variable:
 *   - ALLOWED_ORIGIN: Override allowed CORS origin (defaults to https://buffett.life)
 */

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://buffett.life',
  'https://www.buffett.life',
]);

const CATEGORY_LABELS = {
  feature: '功能建议 / Feature Idea',
  history: '史料纠错 / Historical Fact',
  bug: '体验/Bug / Bug Report',
  other: '其他 / Other',
};

function resolveCorsOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) {
    return env.ALLOWED_ORIGIN || 'https://buffett.life';
  }
  if (env.ALLOWED_ORIGIN && origin === env.ALLOWED_ORIGIN) {
    return origin;
  }
  if (DEFAULT_ALLOWED_ORIGINS.has(origin)) {
    return origin;
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return env.ALLOWED_ORIGIN || 'https://buffett.life';
}

function buildHeaders(request, env) {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': resolveCorsOrigin(request, env),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(body, status, request, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildHeaders(request, env),
  });
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: buildHeaders(request, env),
      });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405, request, env);
    }

    const botToken = env && env.TG_BOT_TOKEN ? String(env.TG_BOT_TOKEN).trim() : '';
    const chatId = env && env.TG_CHAT_ID ? String(env.TG_CHAT_ID).trim() : '';
    if (!botToken || !chatId) {
      return jsonResponse(
        { ok: false, error: 'Feedback service is not configured.' },
        500,
        request,
        env
      );
    }

    let rawText = '';
    try {
      rawText = await request.text();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'Unable to read request body.' }, 400, request, env);
    }

    if (rawText.length > 16384) {
      return jsonResponse({ ok: false, error: 'Payload too large.' }, 413, request, env);
    }

    let payload = null;
    try {
      payload = JSON.parse(rawText);
    } catch (_) {
      return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400, request, env);
    }

    const message = typeof payload?.message === 'string' ? payload.message.trim() : '';
    if (message.length < 2) {
      return jsonResponse(
        { ok: false, error: 'Message must be at least 2 characters.' },
        400,
        request,
        env
      );
    }
    if (message.length > 2000) {
      return jsonResponse(
        { ok: false, error: 'Message must be 2000 characters or fewer.' },
        400,
        request,
        env
      );
    }

    const rawCategory = typeof payload?.category === 'string' ? payload.category.trim().slice(0, 40) : 'other';
    const categoryDisplay = CATEGORY_LABELS[rawCategory] || rawCategory || CATEGORY_LABELS.other;
    const contact = typeof payload?.contact === 'string' ? payload.contact.trim().slice(0, 160) : '';
    const lang = payload?.lang === 'en' ? 'en' : 'zh';
    const context = typeof payload?.context === 'string' ? payload.context.trim().slice(0, 120) : '';
    const country = request.cf && request.cf.country ? String(request.cf.country) : 'Unknown';
    const timestamp = new Date().toISOString();

    const lines = [
      '<b>📬 New Feedback · buffett.life</b>',
      `<b>Category:</b> ${escapeHtml(categoryDisplay)}`,
      `<b>Lang:</b> ${escapeHtml(lang)} · <b>Region:</b> ${escapeHtml(country)}`,
    ];
    if (context) {
      lines.push(`<b>Context:</b> ${escapeHtml(context)}`);
    }
    if (contact) {
      lines.push(`<b>Contact:</b> ${escapeHtml(contact)}`);
    }
    lines.push('', escapeHtml(message), '', `<i>${escapeHtml(timestamp)}</i>`);

    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n'),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      });

      if (!tgRes.ok) {
        return jsonResponse(
          { ok: false, error: 'Failed to deliver feedback. Please try again later.' },
          502,
          request,
          env
        );
      }

      return jsonResponse({ ok: true }, 200, request, env);
    } catch (_) {
      return jsonResponse(
        { ok: false, error: 'Upstream delivery error. Please try again later.' },
        502,
        request,
        env
      );
    }
  },
};
