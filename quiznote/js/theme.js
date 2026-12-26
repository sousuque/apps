/* 画面が出る前にテーマを決める（明るい画面が一瞬出るのを防ぐ） */
try { const t = localStorage.getItem('quiznote.theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { }
