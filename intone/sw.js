/* 通信のない所でも開けるように、ファイルを端末に残す（サービスワーカー）。
   - V は中身から作る。ファイルを直したら node intone/tools/version.mjs で付け直す（tests/version.test.mjs が確かめる）
   - 残す場所（Cache Storage）はほかのアプリと共通なので、intone- で始まる名前だけを消す */
const V = 'fbea7574', NAME = 'intone-' + V, FONT = 'intone-font';
const FILES = ['./', 'engine.js', 'capture.js', 'pitch.js', 'sound.js', 'practice.js', 'records.js', 'store.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'];

/* 版の番号を付けて取りに行く。配る側に古いファイルが残っていても、新しいものと混ざらないように */
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await Promise.all(FILES.map(async f => { const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, r); }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('intone-') && k !== NAME && k !== FONT) await caches.delete(k);
  await self.clients.claim();
})()));
/* 新しい版へ替えてよいと、画面が決めたとき（index.html の offline） */
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), home = new URL('./', self.registration.scope).pathname;
  if (r.method !== 'GET') return;
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') return e.respondWith(font(u.href));
  if (u.origin !== location.origin || !u.pathname.startsWith(home)) return;
  if (r.mode === 'navigate' && u.pathname !== home && u.pathname !== home + 'index.html') return;
  e.respondWith(caches.open(NAME).then(c => c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true })).then(hit => hit || fetch(r)));
});
/* 画面の書体。届いたら残す。3 秒待って届かなければ、端末の書体で出す */
async function font(url) {
  const c = await caches.open(FONT).catch(() => null), hit = await c?.match(url);
  if (hit) return hit;
  try {
    const r = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(3000) });
    if (r.ok) c?.put(url, r.clone()).catch(() => { });
    return r;
  } catch { return Response.error(); }
}
