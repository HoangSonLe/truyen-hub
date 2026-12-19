// Nhận tín hiệu (GitHub webhook "push") từ repo của khách mời → bấm build lại truyen-hub ngay.
//
//   POST /hooks/github/:sourceId
//
// - Mỗi khách mời có 1 mã bí mật riêng lưu trong bảng D1 `guest_hooks` (tạo bằng worker/guest-hook-admin.mjs).
//   GitHub ký nội dung bằng mã đó (X-Hub-Signature-256); sai chữ ký → từ chối.
// - Đối chiếu với content/guest-sources.json trên repo truyen-hub (nguồn sự thật duy nhất): nguồn phải
//   đang bật, đúng repo, đúng nhánh, và lần push phải chạm vào thư mục truyện.
// - Token GitHub (GH_DISPATCH_TOKEN) chỉ nằm ở Worker, chỉ cần quyền "Actions: write" trên truyen-hub
//   để bấm workflow_dispatch; khách mời không bao giờ thấy token này.
// - Giới hạn số lần bấm build mỗi giờ cho từng nguồn để chống spam.

const SOURCE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

function reply(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function hexToBytes(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** So chữ ký HMAC-SHA256 bằng crypto.subtle.verify (so sánh thời gian hằng). */
async function verifySignature(secret, rawBody, header) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(String(header || '').trim());
  if (!m) return false;
  const signature = hexToBytes(m[1]);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  return crypto.subtle.verify('HMAC', key, signature, rawBody);
}

function parsePayload(rawBody, contentType) {
  const text = new TextDecoder().decode(rawBody);
  if (String(contentType).includes('application/x-www-form-urlencoded')) {
    return JSON.parse(new URLSearchParams(text).get('payload') || 'null');
  }
  return JSON.parse(text);
}

async function loadGuestSources(env) {
  const repo = env.SITE_REPO || 'HoangSonLe/truyen-hub';
  const ref = env.SITE_REPO_REF || 'main';
  const url =
    env.GUEST_SOURCES_URL ||
    `https://raw.githubusercontent.com/${repo}/${ref}/content/guest-sources.json`;
  const res = await fetch(url, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (!res.ok) throw new Error(`không đọc được guest-sources.json (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.sources) ? data.sources : [];
}

/** Lần push có chạm vào thư mục truyện không? Không có danh sách commit (force push, tạo nhánh...) → coi như có. */
function touchesStories(payload, storiesPath) {
  const prefix = String(storiesPath ?? 'truyen').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!prefix) return true;
  const commits = Array.isArray(payload.commits) ? payload.commits : [];
  if (commits.length === 0) return true;
  return commits.some((c) =>
    [...(c.added || []), ...(c.modified || []), ...(c.removed || [])].some(
      (f) => f === prefix || String(f).startsWith(`${prefix}/`)
    )
  );
}

async function dispatchDeploy(env) {
  const repo = env.SITE_REPO || 'HoangSonLe/truyen-hub';
  const workflow = env.DEPLOY_WORKFLOW || 'deploy.yml';
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'truyen-hub-guest-hook',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: env.SITE_REPO_REF || 'main' }),
  });
  if (res.status !== 204) {
    throw new Error(`GitHub trả về ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}

export async function handleGuestHook(request, env, sourceId) {
  if (!SOURCE_ID_RE.test(sourceId)) return reply(404, { error: 'Unknown source' });

  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' });
  const rawBody = new Uint8Array(await request.arrayBuffer());
  if (rawBody.byteLength > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' });

  const hook = await env.DB.prepare(
    'SELECT secret, window_start, window_count FROM guest_hooks WHERE source_id = ?1'
  )
    .bind(sourceId)
    .first();
  if (!hook) return reply(404, { error: 'Unknown source' });

  const valid = await verifySignature(hook.secret, rawBody, request.headers.get('X-Hub-Signature-256'));
  if (!valid) return reply(401, { error: 'Bad signature' });

  const event = request.headers.get('X-GitHub-Event') || '';
  if (event === 'ping') return reply(200, { ok: true, message: 'Kết nối thành công' });
  if (event !== 'push') return reply(202, { ignored: `event ${event || '(none)'}` });

  let payload;
  try {
    payload = parsePayload(rawBody, request.headers.get('Content-Type') || '');
  } catch {
    return reply(400, { error: 'Invalid payload' });
  }
  if (!payload || payload.deleted) return reply(202, { ignored: 'branch deleted' });

  let source;
  try {
    source = (await loadGuestSources(env)).find((s) => s && s.id === sourceId);
  } catch (err) {
    return reply(502, { error: err.message });
  }
  if (!source || source.enabled === false) return reply(202, { ignored: 'source disabled' });

  const fullName = String(payload.repository?.full_name || '').toLowerCase();
  if (fullName !== String(source.repo || '').toLowerCase()) {
    return reply(403, { error: 'Repository mismatch' });
  }
  const branch = String(source.ref || 'main');
  if (payload.ref !== `refs/heads/${branch}`) {
    // ref ghim theo commit/tag → chủ web duyệt tay, không tự build
    return reply(202, { ignored: `push vào ${payload.ref}, nguồn theo dõi "${branch}"` });
  }
  if (!touchesStories(payload, source.path)) {
    return reply(202, { ignored: 'push không chạm thư mục truyện' });
  }

  const now = Date.now();
  const maxPerHour = Number(env.GUEST_HOOK_MAX_PER_HOUR) || DEFAULT_MAX_PER_HOUR;
  const inWindow = hook.window_start && now - Number(hook.window_start) < HOUR_MS;
  const count = inWindow ? Number(hook.window_count || 0) : 0;
  if (count >= maxPerHour) {
    return reply(429, { error: `Quá ${maxPerHour} lần build/giờ, bản build hằng ngày sẽ cập nhật sau` });
  }

  try {
    await dispatchDeploy(env);
  } catch (err) {
    return reply(502, { error: err.message });
  }

  await env.DB.prepare(
    'UPDATE guest_hooks SET window_start = ?2, window_count = ?3, last_dispatch = ?4 WHERE source_id = ?1'
  )
    .bind(sourceId, inWindow ? Number(hook.window_start) : now, count + 1, now)
    .run();

  return reply(202, { ok: true, message: 'Đã yêu cầu build lại web' });
}
