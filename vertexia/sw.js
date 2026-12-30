/* 通信のない所でも開けるように、アプリのファイルを端末に置く。
   VERSION と FILES は tools/stamp.mjs が書き込む。手で直さない。
   保存領域（Cache Storage）はほかのアプリと共通なので、vertexia- で始まる名前だけを消す */
const VERSION = '1b093e628418';
const FILES = ["index.html","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","css/app.css","css/vertexia.css","js/app.js","js/assets.js","js/core/bvh.js","js/core/check.js","js/core/chol.js","js/core/doc.js","js/core/geo.js","js/core/io.js","js/core/look.js","js/core/math.js","js/core/mesh.js","js/core/mods.js","js/core/motion.js","js/core/offset.js","js/core/ops.js","js/core/paint.js","js/core/print.js","js/core/repair.js","js/core/scene.js","js/core/sculpt.js","js/core/shapes.js","js/core/solid.js","js/core/svg.js","js/core/text.js","js/core/topo.js","js/core/tri.js","js/core/unwrap.js","js/edit.js","js/file.js","js/guide.js","js/keys.js","js/looking.js","js/looks.js","js/modding.js","js/movie.js","js/moving.js","js/painting.js","js/printing.js","js/render.js","js/sculpting.js","js/store.js","js/timeline.js","js/tools.js","js/trace.js","js/ui.js","js/util.js","js/uvview.js","js/view.js","js/worker.js","js/zip.js","vendor/bvh/three-mesh-bvh.js","vendor/fontkit/fontkit.mjs","vendor/manifold/manifold.js","vendor/manifold/manifold.wasm","vendor/mediabunny/mediabunny.min.mjs","vendor/three/three.core.js","vendor/three/three.module.js"];
const NAME = 'vertexia-' + VERSION, FONT = 'vertexia-font';

/* 版の番号を付けて取りに行く。配る側に古いファイルが残っていても、新しいものと混ざらないように */
addEventListener('install', e => e.waitUntil((async () => {
  await fetch('../keep.js', { cache: 'no-cache' }).then(async r => { if (r.ok) await (await caches.open(FONT)).put(new URL('../keep.js', location).href, r); }).catch(() => { });
  const c = await caches.open(NAME), L = FILES.slice();
  await Promise.all(Array.from({ length: 12 }, async () => { for (let f; f = L.shift();) { const r = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, r); } }));
})()));
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('vertexia-') && k !== NAME && k !== FONT) await caches.delete(k);
  await clients.claim();
})()));
/* 新しい版へ替えてよいと、画面が決めたとき（js/app.js の offline） */
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', location); if (e.request.method !== 'GET') return;
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') return e.respondWith(font(u.href));
  /* 作品の保護（keep.js）は、ほかのアプリと同じ版を使うように、通信があれば必ず新しいものを読む */
  if (u.href === new URL('../keep.js', root).href) return e.respondWith(fresh(e.request));
  if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  if (u.pathname.startsWith(root.pathname + 'vendor/fonts/')) return e.respondWith(big(u.href));
  const f = decodeURIComponent(u.pathname.slice(root.pathname.length)) || 'index.html'; if (!FILES.includes(f)) return;
  e.respondWith((async () => (await (await caches.open(NAME)).match(f)) ?? fetch(e.request))());
});
/* 画面の書体。届いたら残す。3 秒待って届かなければ、端末の書体で出す */
async function font(url) {
  const c = await caches.open(FONT).catch(() => null), hit = await c?.match(url); if (hit) return hit;
  try { const r = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(3000) }); if (r.ok) c?.put(url, r.clone()).catch(() => { }); return r; } catch { return Response.error(); }
}
async function fresh(req) { const c = await caches.open(FONT); try { const r = await fetch(req, { cache: 'no-cache' }); if (r.ok) await c.put(req.url, r.clone()); return r; } catch { return await c.match(req.url) ?? Response.error(); } }
/* 立体の文字の書体（1 つ約 4〜6MB）。はじめには取らず、使ったものだけを残す */
async function big(url) { const c = await caches.open(FONT), hit = await c.match(url); if (hit) return hit; const r = await fetch(url); if (r.ok) c.put(url, r.clone()).catch(() => { }); return r; }
