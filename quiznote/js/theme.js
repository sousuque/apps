/* 画面が出る前に配色を決める。ふだんは quizstudio と同じ暗い配色で、選んだときだけ明るくする */
try { if (localStorage.getItem('quiznote.theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch { }
