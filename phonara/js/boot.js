/* 画面が出る前に、テーマを決める。はじめは一覧ページと同じ暗い配色 */
(function () {
  var t; try { t = JSON.parse(localStorage.getItem('phonara.theme')); } catch (e) { }
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  if (!(window.Intl && Intl.Segmenter && window.AudioWorkletNode && window.indexedDB)) document.documentElement.setAttribute('data-old', '');
})();
