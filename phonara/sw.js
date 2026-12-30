/* 通信がなくても開けるように、アプリのファイルを端末に置く。扱うのは /phonara/ の下と、画面の書体だけ。
   新しい版は裏で用意して、ページで「切り替える」を押したときに入れ替える。
   VERSION と FILES は tools/stamp.mjs が書き込む。手で直さない */
const VERSION = '5a44b01182da';
const FILES = ["index.html","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","css/app.css","css/phonara.css","js/app.js","js/boot.js","js/dsp.js","js/figure.js","js/input.js","js/io.js","js/ipa.js","js/lab.js","js/model.js","js/rec-worklet.js","js/rec.js","js/state.js","js/store.js","js/text.js","js/ui.js","js/util.js","js/worker.js","vendor/fonts/NotoSerif-OFL.txt","vendor/fonts/NotoSerif-Regular.ttf"];
const NAME = 'phonara-' + VERSION, FONT = 'phonara-font';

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
  for (const k of await caches.keys()) if (k.startsWith('phonara-') && k !== NAME && k !== FONT) await caches.delete(k);
  await clients.claim();
})()));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', location);
  if (e.request.method !== 'GET') return;
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') return e.respondWith(font(u.href));
  if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  const f = u.pathname.slice(root.pathname.length) || 'index.html';
  if (!FILES.includes(f)) return;
  e.respondWith((async () => (await (await caches.open(NAME)).match(f)) ?? fetch(e.request))());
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
