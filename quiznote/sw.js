/* 通信がなくても開けるように、アプリのファイルを端末に置く。扱うのは /quiznote/ の下だけ。
   置いたファイルですぐに開き、新しい版は裏で用意して、ページで「切り替える」を押したときに入れ替える。
   VERSION と FILES は tools/stamp.mjs が書き込む。手で直さない */
const VERSION = '3f45b031ac1f';
const FILES = ["index.html","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","css/app.css","css/quiznote.css","js/theme.js","js/core.js","js/store.js","js/app.js"];
const NAME = 'quiznote-' + VERSION;

/* 版の番号を付けて取りに行く。配る側に古いファイルが残っていても、新しいものと混ざらないように */
addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await Promise.all(FILES.map(async f => {
    const r = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    await c.put(f, r);
  }));
})()));
/* 保存領域はほかのアプリと共有しているので、消すのは自分の名前のものだけ */
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('quiznote-') && k !== NAME) await caches.delete(k);
  await clients.claim();
})()));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', location);
  if (e.request.method !== 'GET' || u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  const f = u.pathname.slice(root.pathname.length) || 'index.html';
  if (!FILES.includes(f)) return;
  e.respondWith((async () => (await (await caches.open(NAME)).match(f)) ?? fetch(e.request))());
});
