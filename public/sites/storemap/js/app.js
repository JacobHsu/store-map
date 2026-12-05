/* 店家地圖：主程式（設定、地圖、店家清單、搜尋與互動）。 */
/* ==========================================================
 *  設定
 * ========================================================== */
// 靜態資源的位置：部署在子路徑（例如 GitHub Pages 的 /store-map）時，由 StoremapApp 在載入前設定 window.STOREMAP_SITE
const SITE = window.STOREMAP_SITE || '/sites/storemap';
const CONFIG = {
  VENUES_MS: 60000,
  URL: {
    venues: SITE + '/data/venues.json',     // 地點清單（靜態 JSON；網址帶時間桶，放上 CDN 時每個桶只回源一次）
    districts: SITE + '/data/districts.geojson',     // 台北 12 區邊界（標準 GeoJSON，區名在 properties.name）
  },
  // 底圖：換底圖時只改這一組
  MAP: {
    style: 'https://tiles.openfreemap.org/styles/dark',     // 底圖樣式檔：OpenFreeMap 公開的暗色底圖（OpenMapTiles 格式，免金鑰）
    font: 'Noto Sans Regular',                              // 自己加的文字圖層（區名、店名）用的字型：必須是底圖字型伺服器有的
    fontBold: 'Noto Sans Bold',                             // 要醒目的字（區名）用的粗體，同樣要是字型伺服器有的
    // 地圖上自己畫的東西的顏色（白天暖色調）。accent 要跟 CSS 的 --accent 同色
    colors: { accent: '#e0663a', ink: '#211d1d', text: '#7b6a5f', halo: '#fffaf4', water: '#4f8fa0' },
    // 3D 建築（視覺層用）：圖磚來源、分層、高度欄位、底部高度欄位，以及立體時要藏起來的平面建築圖層
    buildings: { source: 'openmaptiles', layer: 'building', height: 'render_height', base: 'render_min_height', flat: 'building' },
    attribution: '地圖 © <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  },
  VENUES: [],                              // 由 venues.json 載入：{id, name, area, address, note, lat, lng}，選填 score（0～5）、gmapPlaceId（Google 地圖的 Place ID）
};
const AREAS = ['中正', '大同', '中山', '松山', '大安', '萬華', '信義', '士林', '北投', '內湖', '南港', '文山'];

const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const venueById = id => CONFIG.VENUES.find(v => v.id === id);
let venue = store.get('ls_venue') || '';         // 選中的地點 id；'' = 還沒選
// 地點清單是非同步載入的：存起來的地點要等清單回來才知道還在不在（loadVenues 裡檢查）
// 店家面板的地址行：「中山區・台北市中山區…」
const venueAddr = v => `${v.area}區・${v.address || ''}`;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2800); }

/* ================= 行政區資料 ================= */
// 12 區邊界放在 districts.geojson（標準 GeoJSON：每一區一個 Feature，區名在 properties.name），開網頁時讀進來
// 投影：經度乘 cos(緯度)，讓台北的形狀不變形
const LNG0 = 121.452, LAT1 = 25.215, KX = 5280 * Math.cos(25.08 * Math.PI / 180), KY = 5280, PAD = 20;
const px = lng => PAD + (lng - LNG0) * KX, py = lat => PAD + (LAT1 - lat) * KY;
function polyCenter(r) {   // 多邊形重心（標籤位置）
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; }
  return a ? [cx / (3 * a), cy / (3 * a)] : r[0];
}
const unpx = ([x, y]) => [LNG0 + (x - PAD) / KX, LAT1 - (y - PAD) / KY];   // 投影座標 → 經緯度
// 區名的位置：取這一區面積最大的那一塊（有些區有好幾塊，例如有離島），算它的重心
function labelPoint(multi) {
  let big = null, bigA = -1;
  for (const poly of multi) {
    const r = poly[0].map(([x, y]) => [px(x), py(y)]);   // 外圈換成平面座標
    let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
    if (Math.abs(a) > bigA) { bigA = Math.abs(a); big = r; }
  }
  return unpx(polyCenter(big));
}
let districts = null;   // { geo, labels }；讀到之前是 null
async function loadDistricts() {
  try {
    const r = await fetch(CONFIG.URL.districts);
    if (!r.ok) return;
    const geo = await r.json();
    districts = { geo, labels: geoFc(geo.features.map(f => geoPoint(labelPoint(f.geometry.coordinates), { name: f.properties.name }))) };
    drawDistricts();
  } catch (e) {}   // 區界只是裝飾，讀不到時地圖照樣能用
}
// 地圖和邊界資料誰先到不一定：兩邊準備好時都會呼叫這裡，等兩邊都齊了才真的畫
function drawDistricts() {
  if (!bigmapReady || !districts) return;
  bigmap.getSource('dist').setData(districts.geo);
  bigmap.getSource('dlabel').setData(districts.labels);
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// 底圖是公開的共用風格檔，不能為這個網站去改它；載入後用程式調整，只影響這一頁（視覺層還會包裝這個函式，再上夜景色）
function tuneBasemap(map) {
  const zh = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']];
  for (const l of map.getStyle().layers) {
    if (l.type !== 'symbol') continue;
    // 地圖上有名字的店就只有我們的地點：底圖本身的店家圖示（poi）、單行道箭頭關掉（地標由 addLandmarks 自己畫）
    if (/^(poi|road_oneway)/.test(l.id)) { map.setLayoutProperty(l.id, 'visibility', 'none'); continue; }
    // 路名只留主要道路（三級以上），小巷的路名不畫
    if (l.id === 'highway_name_other') map.setFilter(l.id, ['all', map.getFilter(l.id) || true, ['match', ['get', 'class'], ['trunk', 'primary', 'secondary', 'tertiary'], true, false]]);
    // 地名只顯示中文（OpenFreeMap 預設是「拼音＋中文」雙語）
    if (l.layout && l.layout['text-field']) map.setLayoutProperty(l.id, 'text-field', zh);
    // 字的大小和描邊比 OpenFreeMap 預設大一點，比較好讀
    const size = /^place_other$/.test(l.id) ? ['interpolate', ['exponential', 1.2], ['zoom'], 11, 8, 14, 14, 18, 24] : 12;
    map.setLayoutProperty(l.id, 'text-size', size);
    map.setPaintProperty(l.id, 'text-halo-color', CONFIG.MAP.colors.halo); map.setPaintProperty(l.id, 'text-halo-width', 1.2);
  }
  // 線條樣式：鐵路是淡淡的點線、步道和小路是實線
  const paint = (id, p, v) => map.getLayer(id) && map.setPaintProperty(id, p, v);
  ['railway', 'railway_transit', 'railway_minor'].forEach(id => { paint(id, 'line-opacity', 0.5); paint(id, 'line-dasharray', [0.3, 0.75]); });
  ['railway_dashline', 'railway_transit_dashline', 'railway_minor_dashline'].forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none'));
  ['highway_path', 'highway_minor'].forEach(id => { paint(id, 'line-opacity', 1); paint(id, 'line-dasharray', [1, 0]); });
  addWaterLabels(map, zh);
  addLandmarks(map, zh);
}
// 河流、湖泊的名字（OpenFreeMap 的暗色樣式沒有，自己補）：斜體、沿著河道排
function addWaterLabels(map, zh) {
  const src = CONFIG.MAP.buildings && CONFIG.MAP.buildings.source;
  if (!src || !map.getSource(src) || map.getLayer('water_river_label')) return;
  const font = ['Noto Sans Italic'], halo = { 'text-color': CONFIG.MAP.colors.water, 'text-halo-color': CONFIG.MAP.colors.halo, 'text-halo-width': 1.2 };
  map.addLayer({ id: 'water_river_label', type: 'symbol', source: src, 'source-layer': 'waterway', minzoom: 13,
    filter: ['has', 'name'],
    layout: { 'symbol-placement': 'line', 'text-field': zh, 'text-font': font, 'text-size': 12, 'text-letter-spacing': 0.2 }, paint: halo });
  map.addLayer({ id: 'water_lake_label', type: 'symbol', source: src, 'source-layer': 'water_name',
    filter: ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
    layout: { 'text-field': zh, 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 6, 12, 10, 12], 'text-letter-spacing': 0.1 }, paint: halo });
}
// 十二區輪廓、自己那區的亮框、區名標籤
const geoPoint = (c, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties });
const geoFc = features => ({ type: 'FeatureCollection', features });
function addDistrictLayers(map) {
  map.addSource('dist', { type: 'geojson', data: geoFc([]) });   // 邊界資料讀到後由 drawDistricts 放進來
  map.addLayer({ id: 'dist-line', type: 'line', source: 'dist', paint: { 'line-color': '#5870a6', 'line-width': 1.2, 'line-opacity': 0.8 } });
  map.addLayer({ id: 'dist-mine', type: 'line', source: 'dist', filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#ffffff', 'line-width': 2.6 } });
  map.addSource('dlabel', { type: 'geojson', data: geoFc([]) });
  // 區名要一眼找得到：粗體、加字距，放大地圖時字跟著變大（區名是找位置的主要依據，要夠醒目）
  map.addLayer({ id: 'dlabel', type: 'symbol', source: 'dlabel', maxzoom: 13.5,
    layout: { 'text-field': ['get', 'name'], 'text-font': [CONFIG.MAP.fontBold], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 16, 12, 21, 13.5, 24],
      'text-letter-spacing': 0.15, 'text-anchor': 'bottom', 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#5a4a40', 'text-halo-color': CONFIG.MAP.colors.halo, 'text-halo-width': 2.6 } });
}
/* ================= 看大圖 ================= */
// 全螢幕黑底＋一張圖＋一行說明，點一下關閉（之後給店家美食照用）
function openLightbox(src, caption) {
  $('lbImg').src = src || ''; $('lbImg').style.display = src ? '' : 'none';
  $('lbCap').textContent = caption || '';
  $('lightbox').classList.add('on');
}
$('lightbox').onclick = () => $('lightbox').classList.remove('on');


/* ================= 開始畫面：地圖＋選地點 ================= */
let venuesLoaded = false;
let bigmap = null, bigmapReady = false, fittedOnce = false;
// 店名＋地址一起丟給 Google，有些店它反而找不到 → 只用地址，補上「台北市○○區」、去掉郵遞區號、里名和門牌之後的樓層／附註
function gmapQuery(v) {
  let a = (v.address || '').trim().replace(/^\d{3,6}\s*/, '');
  if (!a) return v.name;
  if (!AREAS.includes(v.area)) return a;   // 外縣市的地點：地址照登記的
  a = a.replace(/^[台臺]北市/, '').replace(new RegExp('^' + v.area + '區'), '')
       .replace(/^[\u4e00-\u9fff]{1,3}里(?=[\u4e00-\u9fff]{1,6}(路|街|大道))/, '');
  const m = a.match(/^.*?(?:\d+(?:-\d+)?|[一二三四五六七八九十百]+(?:之[一二三四五六七八九十]+)?)號(?:之\d+)?/);
  if (m) a = m[0];
  return `台北市${v.area}區${a}`;
}
// 「帶我去」：有 Place ID 就用它精準打開店家頁（query 只在 Google 找不到這個 ID 時才用）；沒有就只送整理過的地址
const gmapUrl = v => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(gmapQuery(v))
  + (v.gmapPlaceId ? '&query_place_id=' + encodeURIComponent(v.gmapPlaceId) : '');

function refreshStart() {
  const v = venue && venueById(venue);
  let sheet = 'shDefault';
  if (v) {
    $('vName').innerHTML = esc(v.name) + (v.note ? `<em>${esc(v.note)}</em>` : '');
    $('vAddr').textContent = venueAddr(v);
    $('vGmap').href = gmapUrl(v);
    sheet = 'shVenue';
  }
  ['shDefault', 'shVenue'].forEach(id => $(id).classList.toggle('on', id === sheet));
  if (bigmapReady) {
    bigmap.setFilter('venue-sel', ['==', ['get', 'id'], v ? v.id : '']);
    bigmap.setFilter('dist-mine', ['==', ['get', 'name'], v ? v.area : '']);
  }
}
function selectVenue(id, fly) {
  const v = venueById(id); if (!v) return;
  venue = v.id; store.set('ls_venue', venue);
  $('intro').classList.remove('on'); $('places').classList.remove('on');
  refreshStart();
  // 底部面板蓋住下半部，選到的點要落在看得到的上半部
  if (fly && bigmapReady) bigmap.easeTo({ center: [v.lng, v.lat], zoom: Math.max(bigmap.getZoom(), 14), offset: [0, -$('sheet').offsetHeight / 2], duration: 600 });
}
function resetChoice() { venue = ''; store.set('ls_venue', ''); refreshStart(); }

/* ---- 地點圖示：白色線條圖示＋深色描邊，用 Canvas 畫好後 addImage 給地圖用 ----
 * 圖形是 24×24 的 SVG 路徑（取自 Lucide 圖示，ISC 授權），Path2D 可以直接吃 SVG 路徑字串 */
const VENUE_ICONS = {
  'v-cafe': ['M10 2v2', 'M14 2v2', 'M6 2v2', 'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1'],
  'v-food': ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'],
  'v-bar': ['M8 22h8', 'M7 10h10', 'M12 15v7', 'M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z'],
  'v-burger': ['M12 16H4a2 2 0 1 1 0-4h16a2 2 0 1 1 0 4h-4.25', 'M5 12a2 2 0 0 1-2-2 9 7 0 0 1 18 0 2 2 0 0 1-2 2', 'M5 16a2 2 0 0 0-2 2 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 2 2 0 0 0-2-2'],
};
// 把一組 24×24 的路徑畫成地圖圖示。badge 有值時畫成「淺色圓角方塊＋彩色外框和圖案」（地標用），
// 沒有時畫成「主題色圓底＋白色圖案」（店家用：白天的淺色地圖上，白色線條會看不見）
function addIcon(map, id, paths, badge) {
  if (map.hasImage(id)) return;
  const R = 2, S = 30;   // 畫成 2 倍大（高解析螢幕），圖示 24 加上留白共 30
  const c = document.createElement('canvas'); c.width = c.height = S * R;
  const g = c.getContext('2d'); g.scale(R, R); g.lineCap = g.lineJoin = 'round';
  const ps = paths.map(d => new Path2D(d));
  if (badge) {
    g.beginPath(); g.roundRect(2, 2, 26, 26, 6);
    g.fillStyle = CONFIG.MAP.colors.halo; g.fill(); g.strokeStyle = badge; g.lineWidth = 1.6; g.stroke();
    g.translate(7, 7); g.scale(16 / 24, 16 / 24);   // 圖案縮小放進方塊裡
    g.strokeStyle = badge; g.lineWidth = 2.4; ps.forEach(p => g.stroke(p));
  } else {
    g.beginPath(); g.arc(15, 15, 13.5, 0, Math.PI * 2);
    g.fillStyle = CONFIG.MAP.colors.accent; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();   // 白邊讓圓點疊在一起時分得開
    g.translate(7, 7); g.scale(16 / 24, 16 / 24);
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; ps.forEach(p => g.stroke(p));
  }
  map.addImage(id, g.getImageData(0, 0, S * R, S * R), { pixelRatio: R });
}
function addVenueIcons(map) { for (const [id, paths] of Object.entries(VENUE_ICONS)) addIcon(map, id, paths); }

/* ---- 底圖的地標：車站、公園、學校…（找路用）。OpenFreeMap 的暗色樣式沒畫這一層，資料在圖磚的 poi 分層，自己畫回來 ----
 * 顏色：車站藍、公園綠、其他灰；餐廳、咖啡、商店不畫，地圖上的店就只有我們的 */
const LANDMARKS = [
  // [圖示名稱, 外框和圖案的顏色, 對應的 poi class, 圖案]
  ['lm-train', '#e0a043', ['railway'], ['M8 3.1V7a4 4 0 0 0 8 0V3.1', 'm9 15-1-1', 'm15 15 1-1', 'M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z', 'm8 19-2 3', 'm16 19 2 3']],
  ['lm-park', '#56b46a', ['park'], ['M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.03V6a3 3 0 1 1 6 0v.04a3.5 3.5 0 0 1 3.24 5.65A4 4 0 0 1 16 19Z', 'M12 19v3']],
  ['lm-garden', '#56b46a', ['garden'], ['M7 20h10', 'M10 20c5.5-2.5.8-6.4 3-10', 'M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z', 'M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z']],
  ['lm-zoo', '#56b46a', ['zoo'], ['M11 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0', 'M17 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0', 'M21 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0', 'M7 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0', 'M12 11c3 0 6 4 6 7a3 3 0 0 1-3 3c-1.2 0-2-.6-3-.6s-1.8.6-3 .6a3 3 0 0 1-3-3c0-3 3-7 6-7z']],
  ['lm-school', '#8d94a6', ['school'], ['M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z', 'm15 5 4 4']],
  ['lm-college', '#8d94a6', ['college'], ['M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z', 'M22 10v6', 'M6 12.5V16a6 3 0 0 0 12 0v-3.5']],
  ['lm-library', '#8d94a6', ['library'], ['M12 7v14', 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z']],
  ['lm-post', '#8d94a6', ['post'], ['m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7', 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z']],
  ['lm-hall', '#8d94a6', ['town_hall', 'office'], ['M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'M6 18v-7', 'M3 22h18', 'M12 2l8 5H4z']],
  ['lm-stadium', '#8d94a6', ['stadium'], ['M2 12c0-3.3 4.5-6 10-6s10 2.7 10 6-4.5 6-10 6-10-2.7-10-6z', 'M7 12c0-1.4 2.2-2.5 5-2.5s5 1.1 5 2.5-2.2 2.5-5 2.5-5-1.1-5-2.5z', 'M12 6v3.5', 'M12 14.5V18']],
  ['lm-museum', '#c45aa0', ['museum'], ['M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'M6 18v-7', 'M3 22h18', 'M12 2l8 5H4z']],
  ['lm-theatre', '#c45aa0', ['theatre'], ['M2 10s3-3 3-8', 'M22 10s-3-3-3-8', 'M10 2c0 4.4-3.6 8-8 8', 'M14 2c0 4.4 3.6 8 8 8', 'M2 10s2 2 2 5', 'M22 10s-2 2-2 5', 'M8 15h8', 'M2 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1', 'M14 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1']],
  ['lm-sight', '#c45aa0', ['attraction'], ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z']],
];
// 捷運站：資料裡同樣是 railway，subclass 是 subway，用地下列車的圖示、藍色
const METRO = ['lm-metro', '#5b7cff', ['M2 22V12a10 10 0 1 1 20 0v10', 'M15 6.8v1.4a3 2.8 0 1 1-6 0V6.8', 'M10 15h.01', 'M14 15h.01', 'M10 19a4 4 0 0 1-4-4v-3a6 6 0 1 1 12 0v3a4 4 0 0 1-4 4Z', 'm9 19-2 3', 'm16 22-2-3']];
// 機場不在 poi 分層，在 aerodrome_label 分層，另外畫
const AIRPORT = ['lm-airport', '#5b7cff', ['M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z']];
// 地標文字的大小：17 級以前 10 像素，放大後跟著變大
const LM_TEXT = ['interpolate', ['linear'], ['zoom'], 17, 10, 19, 16];
function addLandmarks(map, zh) {
  const src = CONFIG.MAP.buildings && CONFIG.MAP.buildings.source;   // OpenMapTiles 的圖磚來源（跟建築同一個）
  if (!src || !map.getSource(src) || map.getLayer('landmarks')) return;
  LANDMARKS.forEach(([id, color, , paths]) => addIcon(map, id, paths, color));
  addIcon(map, AIRPORT[0], AIRPORT[2], AIRPORT[1]);
  addIcon(map, METRO[0], METRO[2], METRO[1]);
  const cls = ['get', 'class'], sub = ['get', 'subclass'];
  map.addLayer({ id: 'landmarks', type: 'symbol', source: src, 'source-layer': 'poi', minzoom: 13,
    filter: ['all',
      ['match', cls, LANDMARKS.flatMap(l => l[2]), true, false],
      ['!', ['match', sub, ['books', 'post_box', 'parcel_locker', 'subway_entrance', 'kindergarten', 'community_centre'], true, false]],   // 書店、郵筒、捷運出入口、幼兒園、里民活動中心不算地標
      ['any', ['!=', cls, 'office'], ['==', sub, 'government']],   // 辦公室只留政府機關
      ['has', 'name'],   // 沒有名稱的（例如路邊的小綠地）不畫
      // 車站 13 級就出現（方便找路）；其他地標依重要度（rank 越小越重要）14、15、16 級才出現
      ['any', ['==', cls, 'railway'], ['>=', ['zoom'], ['step', ['coalesce', ['get', 'rank'], 99], 14, 15, 15, 25, 16]]]],
    layout: { 'icon-image': ['case', ['==', sub, 'subway'], METRO[0],   // 捷運站和火車站分開
        ['match', cls, ...LANDMARKS.flatMap(([id, , c]) => [c, id]), 'lm-hall']], 'icon-size': 0.65,   // 每一種地標用自己的圖示
      'text-field': zh, 'text-font': [CONFIG.MAP.font], 'text-size': LM_TEXT, 'text-anchor': 'left', 'text-offset': [1.1, 0], 'text-optional': true, 'text-max-width': 8 },
    paint: { 'text-color': CONFIG.MAP.colors.text, 'text-halo-color': CONFIG.MAP.colors.halo, 'text-halo-width': 1.2 } });
  map.addLayer({ id: 'landmarks-airport', type: 'symbol', source: src, 'source-layer': 'aerodrome_label', minzoom: 10, filter: ['has', 'name'],
    layout: { 'icon-image': AIRPORT[0], 'icon-size': 0.65, 'text-field': zh, 'text-font': [CONFIG.MAP.font], 'text-size': LM_TEXT, 'text-anchor': 'left', 'text-offset': [1.1, 0], 'text-optional': true },
    paint: { 'text-color': CONFIG.MAP.colors.text, 'text-halo-color': CONFIG.MAP.colors.halo, 'text-halo-width': 1.2 } });
}


/* ---- 地圖：底圖設定在 CONFIG.MAP，地點是亮點 ---- */
// 地點資料（含 score）放進地圖，標題列顯示地點數
function drawVenues() {
  if (!bigmapReady) return;
  bigmap.getSource('venues').setData(geoFc(CONFIG.VENUES.map(v => geoPoint([v.lng, v.lat],
    { id: v.id, name: v.name, score: Number(v.score) || 0, label: v.name }))));
  setStartCount(CONFIG.VENUES.length);
}
// 數字跳動增加參與感 → 數字變動時從舊值滾到新值（第一次從 0 滾上來）
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function rollNumber(el, n) {
  const from = Number(el.dataset.n || 0);
  el.dataset.n = n;
  if (calmMotion || from === n) { el.textContent = n.toLocaleString(); return; }
  const t0 = performance.now(), dur = 1200;
  const step = t => {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = Math.round(from + (n - from) * (1 - (1 - k) ** 3)).toLocaleString();
    if (k < 1 && el.dataset.n == n) requestAnimationFrame(step);   // 滾到一半又有新數字，就交給新的那次
  };
  requestAnimationFrame(step);
}
function setStartCount(venues) {
  const box = $('startCount');
  if (!$('cntVen')) box.innerHTML = '<span id="cntVen"><span class="num">0</span> 家店</span>';
  $('cntVen').style.display = venues > 0 ? '' : 'none';
  rollNumber($('cntVen').firstChild, venues);
}
function fitVenues() {
  if (!bigmapReady || fittedOnce || !CONFIG.VENUES.length) return;
  fittedOnce = true;   // 只在第一次把所有地點框進畫面；之後清單每分鐘更新，不能一直把使用者的視野拉走
  const b = new maplibregl.LngLatBounds(); CONFIG.VENUES.forEach(v => b.extend([v.lng, v.lat]));
  bigmap.fitBounds(b, { padding: { top: 150, bottom: $('sheet').offsetHeight + 36, left: 64, right: 64 }, maxZoom: 13, duration: 0 });   // 左右多留一點：店名標籤比亮點寬
  const v = venue && venueById(venue);
  if (v) bigmap.jumpTo({ center: [v.lng, v.lat], zoom: 14, offset: [0, -$('sheet').offsetHeight / 2] });
}
function mapFailed() {
  // 沒有 WebGL 或底圖載不到：不要留一塊空白，改成請人從清單選（清單不需要地圖）
  document.body.classList.add('nomap');
  $('pickHint').textContent = '從店家清單選一家，或是：';
}
function initBigMap() {
  if (bigmap || !window.maplibregl) return;
  try {
    bigmap = new maplibregl.Map({ container: 'bigmap', style: CONFIG.MAP.style, center: [121.535, 25.055], zoom: 10.6, minZoom: 9, maxZoom: 17,
      maxBounds: [[120.9, 24.6], [122.2, 25.5]], attributionControl: false, dragRotate: false, pitchWithRotate: false });
  } catch (e) { bigmap = null; return mapFailed(); }
  bigmap.touchZoomRotate.disableRotation();
  // 底圖風格檔抓不到（斷線、或圖磚主機回錯誤）時，
  // 不要留一塊空白地圖：拆掉、改成用清單選。風格檔已經進來之後的錯誤（個別圖磚失敗）不算
  let bigStyleOk = false;
  bigmap.on('styledata', () => { bigStyleOk = true; });
  bigmap.on('error', () => { if (!bigStyleOk && !bigmapReady) { closeBigMap(); mapFailed(); } });
  // 底圖樣式要用、但圖示集裡沒有的圖（例如樹林的紋理）：給一張透明的 1×1 小圖，免得 Console 一直警告
  bigmap.on('styleimagemissing', e => { if (!bigmap.hasImage(e.id)) bigmap.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
  bigmap.on('load', () => {
    tuneBasemap(bigmap);
    const color = CONFIG.MAP.colors.accent;   // 地點光暈的顏色
    addDistrictLayers(bigmap);
    bigmap.addSource('venues', { type: 'geojson', data: geoFc([]) });
    // 光點大小、亮度依 score（0～5，例如評分）決定；沒有 score 當成 0，畫成最小、最暗。
    // venue-glow 的半徑由視覺層每 50ms 改寫（呼吸效果），所以依 score 放大的光暈另開一層 venue-halo
    const score = ['coalesce', ['get', 'score'], 0];
    const byScore = stops => ['interpolate', ['linear'], score, ...stops.flat()];
    // 看全台北時縮到一半以下，不然市中心的點會疊成一大片（MapLibre 規定 zoom 只能放在最外層）
    const byZoom = e => ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.45, e], 13, e];
    const dotPx = byScore([[0, 6], [3, 8], [4, 10], [4.5, 13], [5, 16]]);
    bigmap.addLayer({ id: 'venue-halo', type: 'circle', source: 'venues', filter: ['>', score, 0],
      paint: { 'circle-radius': byZoom(byScore([[0, 12], [3, 18], [4, 24], [4.5, 32], [5, 42]])), 'circle-color': color,
        'circle-opacity': byScore([[0, 0.15], [4, 0.35], [5, 0.6]]), 'circle-blur': 1 } });
    bigmap.addLayer({ id: 'venue-glow', type: 'circle', source: 'venues', paint: { 'circle-radius': 20, 'circle-color': color, 'circle-opacity': 0.28, 'circle-blur': 0.9 } });
    bigmap.addLayer({ id: 'venue-sel', type: 'circle', source: 'venues', filter: ['==', ['get', 'id'], ''],
      paint: { 'circle-radius': byZoom(['+', dotPx, 9]), 'circle-color': 'rgba(255,255,255,.12)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
    // 地點本體用主題色圓底的圖示。資料還沒有 category，暫時用店名猜種類；
    // 之後補上 category 欄位就改成 ['get', 'category']
    addVenueIcons(bigmap);
    const name = ['downcase', ['get', 'name']], has = (...ws) => ['any', ...ws.map(w => ['in', w, name])];
    const kind = ['case', has('咖啡', 'coffee', 'cafe', 'café'), 'v-cafe', has('酒', 'bar'), 'v-bar', has('burger', '漢堡'), 'v-burger', 'v-food'];
    bigmap.addLayer({ id: 'venue-dot', type: 'symbol', source: 'venues',
      layout: { 'icon-image': kind, 'icon-size': byZoom(byScore([[0, 0.9], [3, 1.05], [4, 1.2], [4.5, 1.45], [5, 1.7]])),
        'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': score },   // 分數高的後畫，疊在上面
      paint: { 'icon-opacity': byScore([[0, 0.85], [3, 0.95], [4.5, 1]]) } });
    bigmap.addLayer({ id: 'venue-label', type: 'symbol', source: 'venues',
      layout: { 'text-field': ['get', 'label'], 'text-font': [CONFIG.MAP.font], 'text-size': 13, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-max-width': 9 },
      paint: { 'text-color': CONFIG.MAP.colors.ink, 'text-halo-color': CONFIG.MAP.colors.halo, 'text-halo-width': 1.8 } });
    bigmap.moveLayer('dlabel');   // 區名疊在地點上面，不被亮點蓋住
    bigmap.addSource('me', { type: 'geojson', data: geoFc([]) });   // 我的位置（藍點）
    bigmap.addLayer({ id: 'me-halo', type: 'circle', source: 'me', paint: { 'circle-radius': 22, 'circle-color': '#3d9bff', 'circle-opacity': 0.25, 'circle-blur': 0.6 } });
    bigmap.addLayer({ id: 'me-dot', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#3d9bff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
    // 手指點不準：在點擊位置周圍一圈找最近的地點，不要求剛好點在亮點上
    bigmap.on('click', e => {
      const r = 24, hits = bigmap.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['venue-dot'] });
      if (!hits.length) return;
      const dist = f => { const p = bigmap.project(f.geometry.coordinates); return (p.x - e.point.x) ** 2 + (p.y - e.point.y) ** 2; };
      selectVenue(hits.sort((a, b) => dist(a) - dist(b))[0].properties.id, true);
    });
    bigmapReady = true;
    drawVenues(); drawDistricts(); refreshStart(); fitVenues(); drawMe();
    // 平面模式下，視覺層的開場鏡頭（斜角＋旋轉）播完要轉回正北；maxPitch 0 讓它傾斜不了
    bigmap.on('moveend', () => { if (flatMap && Math.abs(bigmap.getBearing()) > 0.5) bigmap.easeTo({ bearing: 0, duration: 300 }); });
    if (flatMap) applyMapMode(false);
  });
}
function closeBigMap() {   // 底圖載不到時把地圖拆掉，改用清單
  if (bigmap) { try { bigmap.remove(); } catch (e) {} }
  bigmap = null; bigmapReady = false;
}
(function loadMapLib() {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = SITE + '/vendor/maplibre-gl.css?v=5.24.0'; document.head.appendChild(css);
  const js = document.createElement('script'); js.src = SITE + '/vendor/maplibre-gl.js?v=5.24.0'; js.async = true;
  js.onload = initBigMap; js.onerror = mapFailed; document.head.appendChild(js);
})();

async function loadVenues() {
  try {
    const r = await fetch(CONFIG.URL.venues + '?b=' + Math.floor(Date.now() / CONFIG.VENUES_MS));
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.venues)) { CONFIG.VENUES = j.venues.filter(v => typeof v.lat === 'number' && typeof v.lng === 'number'); venuesLoaded = true; } }
  } catch (e) {}
  // 之前選的地點如果被下架了，退回「還沒選」。只在清單真的抓到時才判斷：網路一時抓不到不能把人家選好的清掉
  if (venuesLoaded && venue && !venueById(venue)) {
    venue = ''; store.set('ls_venue', '');
  }
  if (bigmapReady) { drawVenues(); fitVenues(); }
  refreshStart();
  if ($('places').classList.contains('on')) buildPlaceList();
}
function buildPlaceList() {
  const q = $('venueSearch').value.trim(), box = $('placeList'); box.innerHTML = '';
  if (!CONFIG.VENUES.length) { box.innerHTML = '<p>店家陸續整理中，晚一點再回來看看</p>'; return; }
  const match = v => !q || v.name.includes(q) || v.area.includes(q) || (v.address || '').includes(q);
  const add = (v, sub) => {
    const b = document.createElement('button'); b.type = 'button';
    b.innerHTML = `<b>${esc(v.name)}${v.note ? `<em>${esc(v.note)}</em>` : ''}</b><span>${esc(sub)}</span>`;
    b.onclick = () => selectVenue(v.id, true);
    box.appendChild(b);
  };
  const heading = t => { const h = document.createElement('h3'); h.textContent = t; box.appendChild(h); };
  if (myPos) {   // 定位過就照遠近排
    const list = CONFIG.VENUES.filter(match).map(v => [distKm(myPos, [v.lng, v.lat]), v]).sort((a, b) => a[0] - b[0]);
    if (list.length) heading('離你最近（直線距離）');
    list.forEach(([d, v]) => add(v, `${fmtDist(d)}・${v.area}區・${v.address || ''}`));
  } else {
    const list = CONFIG.VENUES.filter(match);
    if (list.length) heading(`全部店家（${list.length}）`);
    list.forEach(v => add(v, `${v.area}區・${v.address || ''}`));
  }
  if (!box.children.length) box.innerHTML = '<p>找不到符合的店家</p>';
}

/* ---- 我的位置（找店時地圖上看不出自己在哪）。找店用的位置只在這支手機上算，不會送出 ---- */
let myPos = null;   // [lng, lat]
const distKm = ([lng1, lat1], [lng2, lat2]) => { const r = Math.PI / 180, x = (lng2 - lng1) * r * Math.cos((lat1 + lat2) / 2 * r), y = (lat2 - lat1) * r; return Math.hypot(x, y) * 6371; };
const fmtDist = km => km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} 公尺` : `${km.toFixed(1)} 公里`;
function locate(then) {
  if (!navigator.geolocation) { toast('這個瀏覽器不支援定位'); return; }
  const btn = $('btnLocate'); btn.classList.add('busy');
  navigator.geolocation.getCurrentPosition(p => {
    btn.classList.remove('busy'); btn.classList.add('on');
    myPos = [p.coords.longitude, p.coords.latitude];
    $('btnNear').textContent = '◎ 重新定位';
    drawMe(); then();
  }, () => { btn.classList.remove('busy'); toast('無法取得位置，請確認瀏覽器已允許定位'); },
  { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}
function drawMe() { if (bigmapReady && myPos) bigmap.getSource('me').setData(geoFc([geoPoint(myPos, {})])); }
function flyToMe() {
  if (!bigmapReady) return;
  const near = Math.min(Infinity, ...CONFIG.VENUES.map(v => distKm(myPos, [v.lng, v.lat])));
  if (near > 30) { toast('你附近 30 公里內還沒有店家'); return; }
  // 視覺層的開場鏡頭還在跑時，等它停了再移過去，不然會被它蓋掉
  const go = () => bigmap.easeTo({ center: myPos, zoom: Math.max(bigmap.getZoom(), 14.5), offset: [0, -$('sheet').offsetHeight / 2], duration: 800 });
  const dropPending = !flatMap && bigmap.getLayer('fx-bldg') && bigmap.getPitch() < 1;   // 開場鏡頭還沒播：等它傾斜完
  if (!bigmap.isMoving() && !dropPending) { go(); return; }
  let done = false; const once = () => { if (!done) { done = true; go(); } };
  bigmap.once(dropPending ? 'pitchend' : 'moveend', once);
  setTimeout(() => { if (!bigmap.isMoving()) once(); }, 3000);   // 開場鏡頭沒出現也照樣移過去
}
$('btnLocate').onclick = () => locate(flyToMe);

/* ---- 平面／立體切換（3D 斜角又不是正北朝上，找位置反而不方便）。預設照視覺層的 3D，選擇記在這支手機 ---- */
let flatMap = store.get('ls_flat') === '1';
function applyMapMode(animate) {
  $('btnMapMode').textContent = flatMap ? '3D' : '平面';
  if (!bigmapReady) return;
  const vis = (id, on) => { if (bigmap.getLayer(id)) bigmap.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); };
  try {
    if (flatMap) {
      vis('fx-bldg', false); vis(CONFIG.MAP.buildings.flat, true);
      bigmap.touchZoomRotate.disableRotation();
      bigmap.easeTo({ pitch: 0, bearing: 0, duration: animate ? 600 : 0 });
      bigmap.once('moveend', () => { if (flatMap) bigmap.setMaxPitch(0); });
    } else {
      bigmap.setMaxPitch(60);
      if (bigmap.getLayer('fx-bldg')) { vis('fx-bldg', true); vis(CONFIG.MAP.buildings.flat, false); }
      bigmap.touchZoomRotate.enableRotation();
      bigmap.easeTo({ pitch: 52, bearing: -14, duration: animate ? 800 : 0 });
    }
  } catch (e) {}
}
$('btnMapMode').onclick = () => { flatMap = !flatMap; store.set('ls_flat', flatMap ? '1' : ''); applyMapMode(true); };
applyMapMode(false);
$('btnNear').onclick = () => locate(buildPlaceList);
const syncSheetH = () => $('start').style.setProperty('--sheet-h', ($('start').clientHeight - $('sheet').offsetTop) + 'px');
if (window.ResizeObserver) new ResizeObserver(syncSheetH).observe($('sheet'));
addEventListener('resize', syncSheetH); syncSheetH();
$('btnPlaces').onclick = () => { buildPlaceList(); $('places').classList.add('on'); };
$('btnPlacesClose').onclick = () => $('places').classList.remove('on');
$('venueSearch').addEventListener('input', buildPlaceList);
$('introVenue').onclick = $('introClose').onclick = () => $('intro').classList.remove('on');
$('btnVenueBack').onclick = resetChoice;
// 第一次來（還沒選過地點）才跳說明卡；選過的人直接看到上次選的地點
if (!venue) $('intro').classList.add('on');
refreshStart();
$('mapAttr').innerHTML = CONFIG.MAP.attribution;   // 底圖的版權標示跟著設定走
loadVenues();
setInterval(loadVenues, CONFIG.VENUES_MS);
loadDistricts();

