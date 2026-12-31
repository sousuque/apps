/* ミニゲームの入口の世界地図。一覧（index.html の <li>）の data-r（地域）・data-at（緯度,経度）・data-c（国）を読んで、印を立てる。
   海岸線は、経度と緯度のおおよその点を手で並べたもの。世界全体は 1 ドットが経度およそ 1.4 度で、地域に寄ると細かいドットで描き直す。
   左の端は西経 26 度で、太平洋が真ん中に来る */
(() => { 'use strict';
const W = 260, H = 120, L0 = -26, TOP = 79;
const rad = Math.PI / 180, mil = a => 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * a * rad)), K = W / (2 * Math.PI);
const X = lon => ((lon - L0 + 360) % 360) * W / 360, Y = lat => (mil(TOP) - mil(lat)) * K;
const lonOf = x => { const l = x * 360 / W + L0; return l > 180 ? l - 360 : l }, latOf = y => (Math.atan(Math.exp((mil(TOP) - y / K) / 1.25)) - Math.PI / 4) / .4 / rad;
const P = s => s.trim().split(/\s+/).map(p => p.split(',').map(Number));

/* ---------- 海岸線 ---------- */
const EURASIA = P(`-5.6,36 -6.4,36.8 -9,37 -9.5,38.8 -8.8,41 -9.2,43.1 -8,43.7 -1.8,43.4 -1.2,45.5 -2.5,47.3 -4.7,48.4 -1.6,48.7 -1.8,49.7 0,49.4 1.6,50.5 3.5,51.5 4.7,53 7,53.5 8.7,54 8.2,56.8 10.5,57.7 10.3,56 9.8,55 11,54 14,54 18.5,54.8 20,54.8 21,56.8 23.5,57 24,59.2 28,59.5 30,60 25,60.2 22,60.6 21.3,62.8 25.3,65 24,65.8 21.8,65.5 17.5,62.2 17.2,60.7 18.8,59.8 16.6,57.5 15.8,56.1 14.2,55.5 12.8,55.6 11.3,58.9 10.6,59.4 8.2,58.1 5.7,58.8 5,61 6,62.6 10,64 13,66.3 16,68.6 20,70 25.5,71.1 31,70.3 33,69.4 41,67.5 40.5,66.3 35,66.5 33,66.6 35,64.4 38,64 40,64.8 40.3,65.8 43.8,66.3 44,68.5 46.5,68 46,66.8 54,68.5 60.5,69.8 60,68.5 65,69.2 67,69 67,71.5 69.5,73 72.8,72.7 72,70 73,68 74.5,68.5 74,71.5 78,72.3 81,73.6 87,75 98,76.2 104,77.7 113,75.8 110,74 114,73.6 127,73.5 130,71 140,72.5 150,71.6 160,69.7 170,70 180,69 190,66 187,64.4 181.5,65.6 177.5,64.7 179.5,62.5 170.5,60 163.5,59.8 162,58 163,56.2 159.9,53 156.7,51 155.6,55 156.8,57.8 163.5,61.5 164,62.4 160,61.7 156,61.6 154,59.5 149,59.6 142,59.2 135.3,54.8 141,53.2 140.5,49.5 138.5,46.5 135,43.3 131.9,43.2 130.7,42.3 127.5,39.8 129.4,37 129.2,35.3 126.5,34.4 126.6,37 125,38 125,39.6 121.5,39 122,40.5 118,39 119,37.3 122.4,37.2 119.3,35 121.8,31.7 121.9,30 120,26.8 117,23.7 114,22.3 110.5,21.2 109.8,20.3 108.3,21.6 106.6,20.2 105.8,18.8 108.8,15.5 109.2,12 106.8,10.4 105,8.7 105,10.3 103,11.2 101,12.8 100.1,13.4 99.3,10 100.5,7.2 103.4,4.5 104.2,1.4 103.4,1.4 101.3,3 100.3,5.8 98.3,8.2 98.6,12 97.6,16.3 95.3,15.8 94.3,16.2 94.4,18.5 92,21.5 90.5,22.3 87,21.3 85,19.6 82.3,16.7 80.2,15.5 80.2,13 79.8,10.3 77.6,8.1 76.3,9.8 74.8,13 73,17.5 72.7,20.8 70.5,20.8 69,22.3 70,23 67.3,24.5 66.5,25.3 61.5,25.1 57.2,26.8 54.5,26.6 51,28.8 49.5,30.2 48,29.9 50.2,26.5 51.6,25.3 51.5,24.3 54,24.1 56.3,26.1 56.6,24.4 59.8,22.5 57.8,19 55.2,17.4 52.2,15.6 45,12.8 43.4,12.7 42.7,16.5 39.2,21 37.2,25 35,28 34.7,29.5 34.2,27.8 32.7,29.8 32.4,31.2 34.3,31.3 35.2,33 35.9,35.8 36.1,36.8 34,36.3 32.4,36.1 30.6,36.8 28.2,36.7 26.4,38.3 26.2,40 29,41 31.5,41.2 35,42 38,41 41.5,41.5 39,44 37,45 39.2,47.2 35,46.3 36.5,45.3 34,44.4 32.6,45.5 33.5,46.1 31,46.6 29.7,45.2 28.6,43.7 27.7,42.5 28.9,41.3 26,40.7 23.8,40.3 22.7,40.4 24,38 22.8,36.5 21.3,37.8 19.4,40.7 19.4,42 15.5,43.7 13.7,45.5 12.3,45.2 12.6,44 16,41.8 18.4,40 16.9,40.5 17.1,39 15.7,38 16,39.6 14.3,40.8 12.3,41.8 10.4,43.3 8.8,44.4 6.5,43.2 3.3,43.3 3.2,41.9 0,40 -0.5,38 -2,36.8`);
const AFRICA = P(`-6,35.8 -2,35.1 3,36.9 10,37.3 11,35 10.2,34 11.5,33.1 15.3,32.3 19,30.3 20.1,31 20,32.6 23,32.7 25,31.6 29,30.9 31,31.5 32.5,31.2 32.6,29.9 34,26.5 35.5,24 37.2,21 37.4,19 39.5,15.5 43.2,12.4 43.2,11.5 44.5,10.4 51.2,11.9 51,10.4 49.5,6.8 47.5,3.8 44,1 41.5,-1.8 39.5,-4.6 38.8,-6.4 39.5,-9 40.6,-11 40.7,-14.8 37,-17.8 34.8,-20 35.5,-23.8 32.8,-25.8 32.3,-28.5 30,-31.2 27,-33.6 22,-34.1 20,-34.8 18.4,-34 18.2,-31.8 16.5,-28.6 14.5,-22.7 12.5,-18.5 11.8,-16 13.8,-11 13.2,-8.7 12.2,-6 9,-1 9.6,2.3 9.7,4 8.5,4.6 6,4.3 4.4,6.3 1,6 -2,4.8 -4,5.3 -7.5,4.4 -11,6.7 -13.2,9 -15,11 -16.8,13 -17.5,14.7 -16.3,17 -16.2,19.5 -17,21 -16,23.7 -14.5,26.2 -13,27.8 -10,29.5 -9.7,31.5 -6.8,34`);
const NAMER = P(`-168,65.6 -162,66.5 -166.5,68.3 -156.6,71.3 -141,69.7 -128,70 -115,68 -108,68 -95,68 -94,72 -90,69 -85,69.5 -81.5,69 -87,66.3 -87.5,64.5 -94.5,61 -94.5,58.8 -88,56.6 -82.3,55.2 -82,53 -79,51.5 -79.5,54.5 -76.5,57 -78.3,60 -77.5,62.5 -70,61 -69.5,59 -64.7,60.3 -61.5,57 -57,53.5 -56,51.7 -60,50.2 -66.5,50.2 -70,47.2 -65,49 -64.3,47 -61,45.6 -65.5,43.6 -66.5,45 -70,43.7 -70,41.7 -74,40.5 -75.5,37.5 -76,35 -81,31.5 -80.1,26.5 -81,25.2 -82.8,27.8 -84,30 -89.5,30.2 -90,29.2 -94.5,29.5 -97.3,27.5 -97.7,22.3 -96,19.2 -94.3,18.2 -91.5,18.5 -90.4,21 -87,21.5 -88,18 -88.8,15.9 -83.3,15 -83.7,11 -81.5,9 -79.5,9.5 -77.4,8.5 -78,7.4 -80.3,7.4 -83,8.3 -85.7,10 -87.7,13 -92.2,14.5 -95,16.1 -97,15.9 -102,18 -105.6,20.4 -105.5,22.8 -109.5,26 -112.8,30.2 -114.7,31.7 -112.3,28 -109.6,23.1 -112.2,25 -114.9,28 -117.1,32.5 -120.6,34.6 -122.5,37.5 -124.3,40.4 -124,46 -123,48.8 -128,51 -130.3,54.8 -134,58 -140,59.8 -146,60.8 -151.5,59.3 -154,57.6 -162.5,55 -157.5,58.7 -162,58.7 -165.5,61.5 -161,64.4 -166,64.5`);
const SAMER = P(`-77.4,8.5 -75.5,10.7 -71.7,12.3 -71.5,11 -68.3,11 -62,10.7 -57,6 -51.5,4.3 -50,0.5 -44.3,-2.5 -39.8,-2.9 -35.3,-5.3 -34.9,-8 -38.7,-13 -39.2,-17.7 -41,-22 -46,-24 -48.6,-26 -48.8,-28.6 -52.2,-32.2 -55,-34.9 -58.4,-34 -57,-36.5 -58,-38.3 -62.2,-39 -65,-41 -63.7,-42.7 -67.3,-45.8 -65.8,-47.8 -69,-50.5 -68.3,-52.4 -65.3,-54.8 -70,-55.3 -74.5,-52 -75.5,-47 -73,-42 -73.5,-37.2 -71.5,-32 -70.3,-18.4 -76.2,-13.9 -81.2,-6 -80,-3.2 -80.8,-1 -79,1.5 -77.2,4 -77.8,7`);
const AUS = P(`113.7,-22.5 114.1,-26.5 115.7,-32 115,-34.3 118,-35 123.5,-34 129,-31.7 131.2,-31.5 134.2,-33 135.7,-34.9 137.8,-32.8 138,-35.6 140.5,-38 143.6,-38.8 146.4,-39 150,-37.3 151.3,-33.7 153.2,-30 153.3,-25 150.8,-23.2 146.3,-19 145.3,-15 142.6,-10.8 141.6,-13.5 140.8,-17.5 139.5,-17.6 135.7,-15 136.9,-12.2 132.5,-11.3 130.8,-12.5 129.6,-15 128,-14.8 126,-14 122.2,-17.5 121.5,-19`);
/* [地域, 点の列]。地域が null のものは、下の regionOf で決める */
const LAND = [[null, EURASIA], [null, AFRICA], [null, NAMER], ['latin', SAMER], ['oceania', AUS],
  ...`europe|-5.5,50.1 -3,50.6 1.3,51.2 1.6,52.7 0.2,53 -1.5,55 -2,57.6 -3.2,58.6 -5,58.6 -5.6,56.5 -4.9,54.8 -3,54 -4.5,53.2 -4.2,52.3 -5.2,51.8 -3,51.4 -4.5,50.9
europe|-10,51.8 -6.2,52.2 -6,54 -7.3,55.2 -10,54
europe|-22.5,64 -18.5,63.4 -13.8,64.8 -15,66.3 -20,66 -24,65.5
europe|8.3,39 9.7,39.2 9.6,43 8.6,42.2
europe|12.3,37.9 15.6,38.4 15.3,36.6
europe|23.4,35.7 26.4,35.6 26.4,34.9 23.4,34.9
mideast|32.2,35.4 34.5,35.6 33.8,34.6 32.3,34.6
europe|12,77 16,76.6 25,78 20,79.9 12,79.5
europe|52,71 57.5,70.7 56,73 68,76.5 64,76.2 54,73.5
east|138,75 150,75.2 144,76
east|141.8,46 143.5,49 143.4,54 142,53.5 141.8,49
east|140,41.5 141.5,42.5 143.3,42 145.5,43.3 144.3,44 141.7,45.4 141.3,43.3 140.2,42.6
east|141.6,41.4 142.1,39.6 141.2,38 140.9,35.7 139.8,34.9 138.2,34.5 136.8,34.2 135.8,33.3 135,34.6 132.4,34.2 130.8,33.9 130.8,34.7 133,35.7 136,35.8 136.8,37.4 138.5,37.6 139.8,39.5 140.2,41.2
east|132,33.8 132.9,34.2 134.7,34.3 134.8,33.8 134.2,33.1 133,32.5
east|129.4,33.3 130.9,34 131.9,33.5 132,32.6 131.4,31.1 130.1,30.9 129.6,32.4
east|120,23 121.4,25.4 122.1,24.8 121,21.9
east|108.6,19.2 110.6,20.2 110.5,18.8 109.2,18.2
south|120.1,16 120.5,18.6 122.3,18.5 121.8,16 124.2,13 123.5,12.7 120.6,13.8
south|122,11.9 125.3,12.6 125.3,10.2 122.4,9.8
south|121.9,7 123.5,8.7 125.5,9.8 126.6,7.5 125.5,5.6 124,6.4
south|109,1.5 111,1.6 113.2,3.2 116.8,7 119,5.2 117.8,3.2 118.9,1 116.5,-1.5 116,-4 114.3,-4 110.2,-2.8
south|95.3,5.6 97.5,5.2 100.4,2.5 103.5,0 106,-3 105.8,-5.8 104.5,-5.8 101.5,-3 98.7,1.7
south|105.1,-6.9 106.5,-5.9 110.8,-6.3 112.7,-6.8 114.6,-7.7 114.5,-8.8 110,-8.3 106.5,-7.5
south|115,-8 119,-8.1 123,-8.1 127,-8.3 125,-9.3 123.5,-10.4 119,-9.3 115,-8.9
south|119.4,-5.6 120.6,-5.6 120.6,-3 122.6,-5 122.4,-3.3 121.4,-1.9 123.3,-0.9 120.6,-0.8 120.4,0.4 123,0.3 125.3,1.6 123,1.3 120,1.2 118.8,-3
south|127.3,-0.8 128.7,1.5 127.4,2.2
oceania|131,-0.7 134,-0.7 135,-3.3 138,-1.7 141,-2.6 145.5,-4.4 147.8,-6.2 147,-6.8 150.5,-10.5 147,-9.5 143.5,-8.5 141,-9.1 138,-8.3 138,-5.5 133,-4
oceania|148.3,-5.4 152,-4 152,-5.8 149,-6.4
oceania|155.5,-6.3 160.5,-8.6 161.4,-10.2 157,-8.6
oceania|164,-20 167.2,-22.1 166.4,-22.8 164,-21
oceania|144.7,-40.8 148.3,-40.9 147.9,-43.2 146,-43.5
oceania|172.8,-34.4 175.5,-36.5 178.5,-37.6 177,-39.6 175.3,-41.7 173.8,-39.3 174.6,-38
oceania|172.7,-40.5 174.3,-41.5 171.4,-44.2 170.7,-45.9 168.4,-46.7 166.4,-45.9 171.1,-42.3
south|80,9.8 81.9,7.5 80.6,5.8 79.7,7.5
africa|49.3,-12 50.4,-15.5 47.1,-25 44,-25 43.3,-22 44.4,-16.2
north|-59.4,47.6 -55.8,51.6 -52.6,47.4 -55.5,46.7
north|-80,73.7 -73,71.5 -67.5,69.5 -62,66.5 -66,62 -72,64 -78,65 -73,68 -80,70 -88,71
north|-117,73 -105,73 -102,69 -113,68.7 -117,70
north|-125,74 -116,73.5 -123,71.2
north|-90,77 -78,76.3 -65,81 -90,81
north|-95,76 -80,75.6 -82,74.5 -92,74.6
north|-102,73.8 -91,73.8 -95,72
north|-116,76 -106,76.3 -107,75 -115,74.9
north|-87,65.6 -81,64 -85,63
north|-73,78 -60,76 -54,71 -53.5,67 -48,61 -43,60 -40,65 -23,70 -20,75 -18,79 -18,83 -60,82
latin|-85,22.3 -80,23.4 -74.2,20.4 -77.5,19.6
latin|-74.5,18.3 -72.8,20 -68.4,18.8 -71.5,17.6`.split('\n').map(l => { const [r, p] = l.split('|'); return [r, P(p)] })];
const WATER = [P('47,45 51,47 53,45.5 51,44.5 53,41.5 53.8,39 53.8,37 50,37.4 49,38.5 49.5,40.5 47.5,43'), P('31.8,0.4 34.2,0.4 33.8,-2.6 31.8,-2.6'), P('-91.5,46.8 -88,48.6 -84.7,46.8 -88,46.6'), P('-87.8,45.6 -86,45.8 -86.3,41.8 -87.7,42'), P('-84,45.8 -80.5,45.5 -82,43.2'), P('-83,42 -79,43 -79.3,42.6 -82.5,41.4')];
/* 1 ドットの島: 経度、緯度 */
const DOTS = { oceania: P('-155.5,19.7 -156.5,20.9 -158,21.6 -159.6,22.2 -172.4,-13.6 -171.4,-14.2 -175,-21 -149.4,-17.7 -151.4,-16.6 -139.8,-9 -138.9,-9.9 -159.8,-21.1 -145,-16.2 -142,-17.8 -109.4,-27 178,-17.8 179.5,-16.6 167,-15.5 168.4,-17.8 173,1.5 171,7 158.2,7 144.8,13.5 151.8,7.4 134.5,7.5'), latin: P('-66.5,18.2 -77.3,18.1 -61.3,14.8 -61.2,10.5 -90.6,-0.5 -59,-51.7'), africa: P('55.6,-21.1 57.6,-20.3 43.4,-11.8 -23.6,15.2'), mideast: P('-16.5,28.2 -14.3,28.6'), east: P('128,26.5 129.3,28.3 126.5,33.4'), europe: P('3,39.6 -7,62') };

/* ---------- 地域 ---------- */
const NAME = { europe: 'ヨーロッパ', mideast: '中東と北アフリカ', africa: 'アフリカ', east: '東アジアと北アジア', south: '南アジアと東南アジア', oceania: 'オセアニアと太平洋', north: '北アメリカ', latin: '中南米' };
const inside = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r } return r };
const MEXICO = P('-120,32.6 -114.8,32.5 -111,31.3 -108.2,31.6 -106.4,31.7 -104.5,29.6 -101.4,29.7 -99.4,27.5 -96.5,25.8 -76,24 -76,6 -120,6');
const ME = P('25.5,40.4 29,41.2 31,42.6 41,42.6 47,42.2 50,40 54,37.4 61,36.6 61,25 70,10 30,10 32.4,30 32.4,34 25,34.5');
const SA = P('61,24 61,35.5 67,37.2 75,37 79,33.5 81,30.3 88,28 97,28.5 98.5,24.5 102,22.4 108.2,21.7 110,18 115,0 60,0');
function regionOf(which, lon, lat) {
  if (which === 1) return lat > 21 ? 'mideast' : 'africa';
  if (which === 2) return inside(MEXICO, lon, lat) ? 'latin' : 'north';
  if (inside(ME, lon, lat)) return 'mideast'; if (inside(SA, lon, lat)) return 'south';
  return lon >= -30 && (lon < 48 && lat > 35 || lon < 60 && lat > 51) ? 'europe' : 'east' }
/* 選んだ地域を大きく映すときの範囲: 西, 東, 南, 北 */
const VIEW = { europe: [-26, 50, 34, 73], mideast: [-18, 66, 11, 44], africa: [-20, 60, -36, 24], east: [98, 150, 20, 51], south: [62, 142, -12, 37], oceania: [110, 232, -48, 25], north: [-170, -50, 24, 73], latin: [-120, -32, -56, 34] };


/* ---------- ドットにする ---------- */
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) };
/* なめらかな乱れ。細かく描くときに、海岸線をぎざぎざにする */
const soft = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b - .5 };
const RANGE = ['70,37 77,34.5 82,30 88,28 96,28.5', '72,40 80,42 88,45 98,50 110,52', '-74,8 -78,-1 -77,-9 -70,-16 -68,-24 -70,-33 -72,-45', '-150,63 -135,60 -122,53 -114,47 -108,40 -106,33', '-105,27 -100,19 -92,16', '6.5,45 10,46.7 14,47', '7,60 11,62.5 16,67', '60,52 59,60 63,66', '-6,32 0,34 7,35.5', '37,39 44,39 47,36 52,32', '37,9 39,12 36,1 35,-8 29,-29', '146,-37 150,-31 146,-20', '136,36 139,37', '138,-4 145,-6', '125,62 135,65 145,65'].map(P);
const near = (lo, la) => { let m = 1e9; for (const r of RANGE) for (let i = 1; i < r.length; i++) { const [a, b] = r[i - 1], [c, d] = r[i], t = Math.max(0, Math.min(1, ((lo - a) * (c - a) + (la - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); m = Math.min(m, Math.hypot(lo - a - t * (c - a), la - b - t * (d - b))) } return m };
const dry = (lo, la) => (lo > -18 && lo < 36 && la > 15 && la < 31) || (lo > 36 && lo < 60 && la > 16 && la < 34) || (lo > 60 && lo < 112 && la > 37 && la < 46) || (lo > 119 && lo < 142 && la < -20 && la > -31) || (lo > -118 && lo < -103 && la > 27 && la < 38) || (lo > 14 && lo < 24 && la < -20 && la > -29) || la > 69;
/* その緯度の近くにある辺だけを取り出しておく */
const SHAPES = [...LAND.map(([r, p], k) => ({ r, k, p })), ...WATER.map(p => ({ r: 'water', p }))].map(s => ({ ...s, e: s.p.map((a, i) => [...a, ...s.p[(i || s.p.length) - 1]]) }));
const band = (la, pad) => SHAPES.map(s => ({ r: s.r, k: s.k, e: s.e.filter(([, b, , d]) => Math.max(b, d) > la - pad && Math.min(b, d) < la + pad) })).filter(s => s.e.length);
const hit = (e, x, y) => { let r = false; for (const [a, b, c, d] of e) if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r; return r };
function what(row, x, lo, la) { let r = null; for (const s of row) { if (s.r === 'north' ? x < 9 : x >= W) continue; // グリーンランドは右の端からはみ出させ、左の端には描かない
    if (s.r === 'water') { if (r && hit(s.e, lo, la)) return null } else if (!r && (hit(s.e, lo, la) || hit(s.e, lo + 360, la))) r = s.r || regionOf(s.k, lo, la) } return r }
const ISLES = Object.entries(DOTS).flatMap(([r, l]) => l.map(([lo, la]) => [r, X(lo), Y(la)]));
/* 四角にまとめて、短い path にする */
function path(cells, w0) { const on = new Set(cells.map(([x, y]) => y * w0 + x)); let d = ''; for (const [x, y] of cells) { if (!on.has(y * w0 + x)) continue; let w = 1; while (x + w < w0 && on.has(y * w0 + x + w)) w++; let h = 1; grow: for (; ; h++) for (let i = 0; i < w; i++) if (!on.has((y + h) * w0 + x + i)) break grow; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) on.delete((y + j) * w0 + x + i); d += `M${x} ${y}h${w}v${h}h-${w}z` } return d }
/* (x0,y0) から、1 ますの大きさ c で cols×rows ます。地域ごとの path を返す */
function raster(x0, y0, c, cols, rows) {
  const fine = c < 1, m = [], sets = {};
  for (let j = 0; j < rows; j++) { const l = m[j] = Array(cols).fill(null), y = y0 + (j + .5) * c; if (y < 0 || y > H) continue; const la = latOf(y);
    if (fine) { const row = band(la, 1.1); for (let i = 0; i < cols; i++) { const x = x0 + (i + .5) * c; if (x < 0 || x >= W + 7) continue; const n = soft(x * 1.1, y * 1.1) * .5 + soft(x * 2.7 + 9, y * 2.7) * .5, q = soft(x * 1.1 + 40, y * 1.1) * .4 + soft(x * 2.7, y * 2.7 + 70) * .4; l[i] = what(row, x, lonOf(x) + n, la + q) } }
    else { const rs = [.25, .75].map(k => [latOf(y0 + (j + k) * c), 0]).map(([a]) => [a, band(a, .01)]); for (let i = 0; i < cols; i++) { const v = {}; let n = 0; for (const [a, row] of rs) for (const k of [.25, .75]) { const r = what(row, i, lonOf(x0 + (i + k) * c), a); if (r) { n++; v[r] = (v[r] || 0) + 1 } } if (n > 1) l[i] = Object.keys(v).sort((a, b) => v[b] - v[a])[0] } } }
  for (const [r, x, y] of ISLES) { const R = fine ? .42 / c : 0, a = (x - x0) / c, b = (y - y0) / c; for (let j = Math.floor(b - R); j <= b + R; j++) for (let i = Math.floor(a - R); i <= a + R; i++) if (m[j] && i >= 0 && i < cols && !m[j][i] && (!fine || Math.hypot(i + .5 - a, j + .5 - b) < R * (.75 + hash(i, j) * .5))) m[j][i] = r }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const r = m[j][i]; if (!r) continue; const s = sets[r] || (sets[r] = { a: [], b: [], c: [] }), lo = lonOf(x0 + (i + .5) * c), la = latOf(y0 + (j + .5) * c), d = near(lo, la), b = hash(i, j); s.a.push([i, j]);
    if (!m[j + 1]?.[i] || d < (fine ? .5 + b * .9 : 1.2) || d < 3 && (i + j) % 2) s.b.push([i, j]); else if (dry(lo, la) ? (i + j * 3) % 4 === 0 || (i * 3 + j) % 7 === 0 : hash(i >> 1, j) > .93) s.c.push([i, j]) }
  const out = {}; for (const r in sets) out[r] = { a: path(sets[r].a, cols), b: path(sets[r].b, cols), c: path(sets[r].c, cols) };
  const wv = []; for (let i = 0; i < cols * rows / 34 && wv.length < cols * rows / 85; i++) { const x = Math.floor(hash(i, 1) * (cols - 4)), y = 1 + Math.floor(hash(i, 2) * (rows - 2)); let ok = true; for (let j = -2; j < 3; j++) for (let k = -2; k < 6; k++) if (m[y + j]?.[x + k]) ok = false; if (ok) wv.push([x, y], [x + 1, y], [x + 2, y - 1], [x + 3, y - 1]) } out.wave = path(wv, cols); return out }

/* ---------- 画面 ----------
   #list、#map、#map-(地域) で切り替わり、最後に見ていた方をおぼえておく */
const $ = i => document.getElementById(i), NS = 'http://www.w3.org/2000/svg', el = (n, a = {}, up) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); up?.append(e); return e };
const world = $('world'), gal = document.querySelector('.gal'), lis = [...gal.children], KEY = 'minigames.index.view', calm = matchMedia('(prefers-reduced-motion:reduce)'), FULL = [0, 0, W, H];
const count = r => lis.filter(l => l.dataset.r === r).length, svg = el('svg', { id: 'wmap', role: 'group', 'aria-label': '世界地図', 'shape-rendering': 'crispEdges' });
let coarse = null, fine = null, pins = [], box = FULL, dot = 1, raf = 0;
/* 選んだ地域が入る、地図と同じ縦横の比の範囲 */
function frame(r) { const [a, b, s, n] = VIEW[r], x0 = X(a), x1 = x0 + (b - a) * W / 360, y0 = Y(n), y1 = Y(s), w = Math.max(x1 - x0, (y1 - y0) * W / H), h = w * H / W; return [Math.max(0, Math.min(W - w, (x0 + x1 - w) / 2)), Math.max(0, Math.min(H - h, (y0 + y1 - h) / 2)), w, h] }
function layer(shapes, move) { const g = el('g', move ? { transform: move } : {}); el('path', { class: 'wv', d: shapes.wave }, g);
  for (const r in NAME) { const s = shapes[r], n = count(r); if (!s) continue; const e = el(n ? 'a' : 'g', { class: 'rg r-' + r, 'data-r': r, ...(n ? { href: '#map-' + r, 'aria-label': `${NAME[r]}、ゲーム ${n} 個` } : { 'aria-hidden': true }) }, g); for (const k of 'abc') el('path', { class: k, d: s[k] }, e) } return g }
/* 印に合わせたゲームを、一覧の先頭へ動かす。離しても、別の印に合わせるか地域を変えるまで、そのままにする */
function lead(l, p, mouse) {
  if (mouse) for (const q of pins) if (q !== p && q.dataset.r === p.dataset.r) svg.insertBefore(q, p); // 重なった印は、合わせた方を手前に
  const on = lis.filter(q => !q.hidden); if (!svg.classList.contains('in') || gal.firstElementChild === l) return;
  const was = on.map(q => q.getBoundingClientRect()); gal.prepend(l); if (calm.matches) return;
  on.forEach((q, i) => { const r = q.getBoundingClientRect(), x = was[i].left - r.left, y = was[i].top - r.top; if (x || y) q.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.7,.1,1)' }) }) }
function build() {
  coarse = layer(raster(0, 0, 1, W + 7, H)); svg.append(coarse);
  for (const l of lis) { const [la, lo] = l.dataset.at.split(',').map(Number), x = X(lo), y = Y(la), a = l.querySelector('a'), p = el('a', { class: 'pin', 'data-r': l.dataset.r, href: a.getAttribute('href'), 'aria-label': `${l.dataset.c}、${a.textContent.trim()}`, transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})` }, svg), g = el('g', {}, p);
    el('path', { class: 'k', d: 'M-1.5-7.5h3v1h1v1h1v3h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-3h1v-1h1z' }, g); el('path', { class: 'f', d: 'M-1.5-6.5h3v1h1v3h-1v1h-1v1h-1v-1h-1v-1h-1v-3h1z' }, g); el('path', { class: 'w', d: 'M-.5-5.5h1v1h1v1h-1v1h-1v-1h-1v-1h1z' }, g);
    el('path', { class: 'd', d: 'M-1-1h3v3h-3z', transform: `translate(${(Math.floor(x) - x).toFixed(2)} ${(Math.floor(y) - y).toFixed(2)})` }, p); pins.push(p);
    /* 地図の印と、下の一覧を結びつける */
    for (const e of ['mouseenter', 'focusin']) p.addEventListener(e, () => lead(l, p, e === 'mouseenter'));
    for (const [s, t] of [[l, p], [p, l]]) { for (const e of ['mouseenter', 'focusin']) s.addEventListener(e, () => t.classList.add('hot')); for (const e of ['mouseleave', 'focusout']) s.addEventListener(e, () => t.classList.remove('hot')) } }
  world.prepend(svg) }
/* 1 ドットを画面の整数倍にそろえる。小さい画面では幅いっぱいにする */
function fit() { const w = world.clientWidth, d = devicePixelRatio || 1, k = Math.floor(w * d / W) / d; dot = k >= 2.5 ? k : w / W; svg.style.height = dot * H + 'px' }
function view(b) { box = b; svg.setAttribute('viewBox', b.map(n => n.toFixed(3)).join(' ')); svg.style.setProperty('--k', (b[2] / W * (world.clientWidth < 500 ? 2.4 : 1.5)).toFixed(3)) }
/* 寄った範囲を、細かいドットで描き直す。左右は、地図のはみ出す分まで描く */
function detail(b, r) {
  const d = devicePixelRatio || 1, px = Math.max(1, Math.round((world.clientWidth < 500 ? 2 : 4) * d)) / d, c = px / dot * b[2] / W; if (c >= 1) return;
  const side = Math.ceil((world.clientWidth / dot - W) / 2 * b[2] / W / c + 1), x0 = b[0] - side * c; fine = layer(raster(x0, b[1], c, Math.ceil(b[2] / c) + side * 2, Math.ceil(b[3] / c) + 1), `translate(${x0} ${b[1]}) scale(${c})`); coarse.after(fine); coarse.style.display = 'none'; mark(r) }
function plain() { fine?.remove(); fine = null; coarse.style.display = '' }
function mark(r) { for (const g of svg.querySelectorAll('.rg')) { const on = g.dataset.r === r; g.classList.toggle('on', on); if (g.tagName === 'a') on ? g.setAttribute('aria-current', 'true') : g.removeAttribute('aria-current') } }
function zoom(to, r, now) {
  cancelAnimationFrame(raf); plain(); const a = box, end = () => { view(to); if (r) detail(to, r) }; if (now || calm.matches) return end();
  let t0 = 0; const go = t => { t0 = t0 || t; const u = Math.min(1, (t - t0) / 480), e = 1 - (1 - u) ** 3; if (u >= 1) return end(); view(a.map((v, i) => v + (to[i] - v) * e)); raf = requestAnimationFrame(go) }; raf = requestAnimationFrame(go) }
const region = () => { const r = /^#map-(\w+)$/.exec(location.hash)?.[1]; return r in NAME && count(r) ? r : null };
function show(now) {
  const on = /^#map/.test(location.hash), r = on ? region() : null; world.hidden = !on; gal.hidden = on && !r; $('up').hidden = !r;
  for (const [i, v] of [['v-list', !on], ['v-map', on]]) v ? $(i).setAttribute('aria-current', 'true') : $(i).removeAttribute('aria-current');
  gal.append(...lis); for (const l of lis) l.hidden = !!r && l.dataset.r !== r; $('say').textContent = r ? `${NAME[r]}、ゲーム ${count(r)} 個` : '';
  if (on) { if (!coarse) build(); fit(); svg.classList.toggle('in', !!r); mark(r); for (const p of pins) { const y = p.dataset.r === r; p.classList.toggle('on', y); p.setAttribute('tabindex', y ? 0 : -1); p.setAttribute('aria-hidden', !y) } zoom(r ? frame(r) : FULL, r, now) }
  try { localStorage.setItem(KEY, on ? location.hash : '#list') } catch (e) { } }
document.querySelector('.sw').hidden = false;
if (!/^#(list|map)/.test(location.hash)) { let last = null; try { last = localStorage.getItem(KEY) } catch (e) { } if (last && /^#map(-\w+)?$/.test(last)) history.replaceState(null, '', last) }
let lag = 0; addEventListener('hashchange', () => show()); addEventListener('resize', () => { clearTimeout(lag); lag = setTimeout(() => { if (!world.hidden) show(true) }, 120) });
addEventListener('keydown', e => { if (e.key === 'Escape' && region() && !$('help').open) location.hash = '#map' });
show(true) })();
