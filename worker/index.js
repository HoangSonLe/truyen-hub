// Cloudflare Worker + D1 đếm lượt đọc cho My Lane (truyen-hub) & vBook.
//
// Routes:
//   GET  /                                  -> health check
//   GET  /views                             -> tổng lượt đọc tất cả truyện
//   GET  /views/:slug                       -> tổng lượt đọc 1 truyện + từng chương
//   POST /hit                               -> tăng +1 lượt đọc cho web ({ story, chapter })
//   GET  /vbook/chapters/:slug/:num.json    -> proxy JSON chương từ GitHub Pages + đếm ngầm cho vBook
//   POST /hooks/github/:sourceId            -> webhook push từ repo khách mời -> build lại web (guest-hook.js)

import { handleGuestHook } from './guest-hook.js';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

function isValidSlug(value) {
  return typeof value === 'string' && SLUG_RE.test(value);
}

function parseChapter(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 99999 ? n : null;
}

function isAllowedOrigin(origin, env) {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (allowed.length === 0) return true;
  return allowed.includes(origin.replace(/\/+$/, ''));
}

function corsHeaders(origin, env, allowAny = true) {
  const allowOrigin = allowAny ? '*' : origin && isAllowedOrigin(origin, env) ? origin : '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }
  return headers;
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

async function incrementChapterOnly(db, story, chapter) {
  await db
    .prepare(
      'INSERT INTO chapter_views (story, chapter, views) VALUES (?1, ?2, 1) ' +
        'ON CONFLICT(story, chapter) DO UPDATE SET views = views + 1'
    )
    .bind(story, chapter)
    .run();
}

async function incrementChapter(db, story, chapter) {
  const [incRes, sumRes] = await db.batch([
    db
      .prepare(
        'INSERT INTO chapter_views (story, chapter, views) VALUES (?1, ?2, 1) ' +
          'ON CONFLICT(story, chapter) DO UPDATE SET views = views + 1 RETURNING views'
      )
      .bind(story, chapter),
    db
      .prepare('SELECT COALESCE(SUM(views), 0) AS total FROM chapter_views WHERE story = ?1')
      .bind(story),
  ]);
  const views = Number(incRes.results?.[0]?.views ?? 1);
  const total = Number(sumRes.results?.[0]?.total ?? views);
  return { views, total };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin, env, false),
      });
    }

    if (request.method === 'GET' && path === '/') {
      return jsonResponse(
        { ok: true, service: 'truyen-hub-views' },
        200,
        corsHeaders(origin, env, true)
      );
    }

    // GET /views -> tổng lượt đọc tất cả truyện
    if (request.method === 'GET' && path === '/views') {
      const { results } = await env.DB.prepare(
        'SELECT story, SUM(views) AS total FROM chapter_views GROUP BY story'
      ).all();

      const stories = {};
      for (const row of results || []) {
        stories[row.story] = Number(row.total || 0);
      }

      return jsonResponse(
        { stories },
        200,
        {
          ...corsHeaders(origin, env, true),
          'Cache-Control': 'public, max-age=30',
        }
      );
    }

    // GET /views/:slug -> tổng lượt đọc 1 truyện + map lượt đọc từng chương
    const storyMatch = request.method === 'GET' && path.match(/^\/views\/([^/]+)$/);
    if (storyMatch) {
      const slug = decodeURIComponent(storyMatch[1]);
      if (!isValidSlug(slug)) {
        return jsonResponse({ error: 'Invalid story slug' }, 400, corsHeaders(origin, env, true));
      }

      const { results } = await env.DB.prepare(
        'SELECT chapter, views FROM chapter_views WHERE story = ?1'
      )
        .bind(slug)
        .all();

      const chapters = {};
      let total = 0;
      for (const row of results || []) {
        const count = Number(row.views || 0);
        chapters[String(row.chapter)] = count;
        total += count;
      }

      return jsonResponse(
        { story: slug, total, chapters },
        200,
        {
          ...corsHeaders(origin, env, true),
          'Cache-Control': 'public, max-age=30',
        }
      );
    }

    // POST /hit -> tăng +1 lượt đọc chương từ web (nhận cả text/plain lẫn application/json để tránh CORS preflight)
    if (request.method === 'POST' && path === '/hit') {
      if (!isAllowedOrigin(origin, env)) {
        return jsonResponse({ error: 'Forbidden origin' }, 403, corsHeaders(origin, env, false));
      }

      let payload;
      try {
        payload = JSON.parse(await request.text());
      } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400, corsHeaders(origin, env, false));
      }

      const story = payload?.story;
      const chapter = parseChapter(payload?.chapter);
      if (!isValidSlug(story) || chapter === null) {
        return jsonResponse({ error: 'Invalid story or chapter' }, 400, corsHeaders(origin, env, false));
      }

      const { views, total } = await incrementChapter(env.DB, story, chapter);
      return jsonResponse(
        { story, chapter, views, total },
        200,
        {
          ...corsHeaders(origin, env, false),
          'Cache-Control': 'no-store',
        }
      );
    }

    // GET /vbook/chapters/:slug/:num.json -> proxy JSON chương cho vBook & đếm ngầm (0 ms độ trễ thêm)
    const vbookMatch =
      request.method === 'GET' && path.match(/^\/vbook\/chapters\/([^/]+)\/(\d+)\.json$/);
    if (vbookMatch) {
      const slug = decodeURIComponent(vbookMatch[1]);
      const chapter = parseChapter(vbookMatch[2]);
      if (!isValidSlug(slug) || chapter === null) {
        return jsonResponse({ error: 'Invalid chapter path' }, 400, corsHeaders(origin, env, true));
      }

      const siteBase = String(env.SITE_BASE_URL || 'https://hoangsonle.github.io/truyen-hub').replace(
        /\/+$/,
        ''
      );
      const upstreamUrl = `${siteBase}/data/chapters/${encodeURIComponent(slug)}/${chapter}.json`;
      const upstream = await fetch(upstreamUrl, {
        cf: { cacheTtl: 300, cacheEverything: true },
      });

      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.includes('application/json')) {
        return jsonResponse({ error: 'Chapter not found' }, 404, corsHeaders(origin, env, true));
      }

      const body = await upstream.text();
      ctx.waitUntil(incrementChapterOnly(env.DB, slug, chapter).catch(() => {}));

      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          ...corsHeaders(origin, env, true),
        },
      });
    }

    // POST /hooks/github/:sourceId -> khách mời push chương mới, bấm build lại web ngay
    const hookMatch = request.method === 'POST' && path.match(/^\/hooks\/github\/([^/]+)$/);
    if (hookMatch) {
      return handleGuestHook(request, env, decodeURIComponent(hookMatch[1]));
    }

    return jsonResponse({ error: 'Not found' }, 404, corsHeaders(origin, env, true));
  },
};
