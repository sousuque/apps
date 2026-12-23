// Android app tweaks, injected by MainActivity after the page's own script.
(() => {
  'use strict';

  // The idle hint talks about clicking and a PC keyboard; on a phone you tap.
  // The page rewrites it whenever the transposer returns to C, so keep watching.
  const WEB_HINT = '鍵盤をクリック、またはキーボードで演奏';
  const sub = document.getElementById('dSub');
  const adjustHint = () => {
    if (sub.textContent === WEB_HINT) sub.textContent = '鍵盤をタップして演奏';
  };
  adjustHint();
  new MutationObserver(adjustHint).observe(sub, { childList: true });
})();
