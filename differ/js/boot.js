/* 画面が出る前に、テーマを決める。古いブラウザには知らせを出す（css/differ.css） */
(function () {
  var t; try { t = JSON.parse(localStorage.getItem('differ.theme')); } catch (e) { }
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  if (!(window.Intl && Intl.Segmenter)) document.documentElement.setAttribute('data-old', '');
})();
