/* ==========================================================
   視覺層
   放在主程式 app.js 之後載入。只做外觀：
   - 地圖重新上色成夜景、地點呼吸光、選中時的瞄準框
   - 說明卡關掉時淡出
   - 按鈕上的 emoji 換成線條圖示
   不改任何資料流、網址、文案或判斷；所有掛勾都包在 try 裡，出錯時原功能照常。
   用到主程式的全域名稱：CONFIG（底圖設定）、tuneBasemap、refreshStart、bigmap、bigmapReady、venue、venueById
   ========================================================== */
(function () {
  'use strict';
  const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const $ = id => document.getElementById(id);
  const safe = fn => { try { return fn(); } catch (e) { if (window.console) console.warn('[night-v2]', e); } };

  /* ---------- 1. 地圖配色（白天暖色調；函式名稱 nightTheme 是歷史命名） ---------- */
  // 依 OpenMapTiles 的圖層名稱上色（換別家底圖時，這裡的名稱要跟著改）
  function nightTheme(map) {
    const set = (id, p, v) => { try { if (map.getLayer(id)) map.setPaintProperty(id, p, v); } catch (e) {} };
    const flat = typeof CONFIG !== 'undefined' && CONFIG.MAP && CONFIG.MAP.buildings && CONFIG.MAP.buildings.flat;
    // 道路線寬自己指定，不依賴底圖樣式，換底圖粗細也不變
    const width = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
    const W = { motorway: width(3, 0, 6, 1.1, 12, 1.6, 15, 5, 18, 15), major: width(6, 0, 12, 1.6, 15, 3, 18, 13),
      minor: width(11, 0, 12.5, 0.5, 15, 2, 18, 11), path: width(14, 0.5, 20, 12) };
    const road = id => /motorway/.test(id) ? 'motorway' : /major/.test(id) ? 'major' : /^highway_minor/.test(id) ? 'minor' : /^highway_path/.test(id) ? 'path' : null;
    for (const l of map.getStyle().layers) {
      const id = l.id;
      // OpenMapTiles 沒有「陸地」這一層，背景就是陸地：奶油色
      if (l.type === 'background') set(id, 'background-color', '#f6efe6');
      else if (id === 'water') set(id, 'fill-color', '#a8d5d8');                 // 水：柔和的藍綠
      else if (id === 'waterway') set(id, 'line-color', '#8cc6cb');
      else if (id === flat) { set(id, 'fill-color', '#ece2d5'); set(id, 'fill-outline-color', '#e2d0bc'); }   // 平面建築：外框也要淺色，不然一棟棟都框著黑邊
      else if (l.type === 'fill') {
        set(id, 'fill-color', /park|wood|grass/.test(id) ? '#e1e9cf' : '#f6efe6');   // 綠地：淡淡的鼠尾草綠
        if (l.paint && l.paint['fill-pattern']) set(id, 'fill-pattern', undefined);  // 樹林的紋理圖圖示集裡沒有，改用純色
      }
      else if (l.type === 'line' && /casing/.test(id)) { set(id, 'line-color', '#e7d9c8'); if (road(id)) set(id, 'line-width', W[road(id)]); }
      else if (l.type === 'line' && /motorway/.test(id)) { set(id, 'line-color', '#f2c7a4'); set(id, 'line-width', W.motorway); }   // 高速公路：淡橘
      else if (l.type === 'line' && /major/.test(id)) { set(id, 'line-color', '#ffffff'); set(id, 'line-width', W.major); }         // 主要道路：白
      else if (l.type === 'line' && road(id)) { set(id, 'line-color', '#fdf9f4'); set(id, 'line-width', W[road(id)]); }              // 小路：接近陸地色
      else if (l.type === 'line' && /^road_/.test(id)) set(id, 'line-color', '#fdf9f4');
      else if (l.type === 'line' && /^railway/.test(id)) set(id, 'line-color', '#cdbfae');
      else if (l.type === 'line' && /^aeroway/.test(id)) set(id, 'line-color', '#e7d9c8');
      else if (l.type === 'line' && /^boundary/.test(id)) set(id, 'line-color', '#d9c7b4');
      else if (l.type === 'symbol') set(id, 'text-color', /water/.test(id) ? '#4f8fa0' : '#7b6a5f');
    }
  }
  // 主程式自己加的圖層（行政區線、人潮光點）在 load 之後才出現，等第一次 idle 再調色
  function tuneOwnLayers(map) {
    const set = (id, p, v) => { try { if (map.getLayer(id)) map.setPaintProperty(id, p, v); } catch (e) {} };
    set('dist-line', 'line-color', '#d9b79c'); set('dist-line', 'line-opacity', 0.9);
    set('dlabel', 'text-color', '#5a4a40'); set('dlabel', 'text-halo-color', '#fffaf4');   // 區名比店名、地名都深，一眼找得到
    set('venue-label', 'text-halo-color', '#fffaf4');
    set('venue-sel', 'circle-stroke-opacity', 0);   // 換成下面的瞄準框
    set('dist-mine', 'line-color', '#e0663a'); set('dist-mine', 'line-width', 2);   // 選中店家所在的區：主題色
    // 自己所在的區：外面加一圈柔光（濾鏡跟著主程式的 dist-mine 走）
    try {
      if (map.getLayer('dist-mine') && !map.getLayer('v2-dist-glow')) {
        map.addLayer({ id: 'v2-dist-glow', type: 'line', source: 'dist', filter: map.getFilter('dist-mine') || ['==', ['get', 'name'], ''],
          paint: { 'line-color': '#e0663a', 'line-width': 10, 'line-opacity': 0.25, 'line-blur': 6 } }, 'dist-mine');
      }
    } catch (e) {}
  }
  function syncDistGlow(map) { try { if (map && map.getLayer('v2-dist-glow')) map.setFilter('v2-dist-glow', map.getFilter('dist-mine')); } catch (e) {} }
  safe(() => {
    if (typeof tuneBasemap !== 'function') return;
    const orig = tuneBasemap;
    tuneBasemap = function (map) {
      const r = orig.apply(this, arguments);
      safe(() => { nightTheme(map); setTimeout(() => safe(() => tuneOwnLayers(map)), 0); });   // 主程式在同一個 load 裡接著加圖層；下一輪再調色（不用 idle：燈光一直重畫，地圖可能永遠不 idle）
      return r;
    };
  });

  /* ---------- 2. 地點呼吸光＋瞄準框 ---------- */
  let beaconH = 0, lock = null;
  function beacon() {
    beaconH = 0;
    if (RM || document.hidden || !bigmapReady || !bigmap) return;
    const k = 0.5 + 0.5 * Math.sin(performance.now() / 1000 * 2.2);
    safe(() => { bigmap.setPaintProperty('venue-glow', 'circle-radius', 16 + 12 * k); bigmap.setPaintProperty('venue-glow', 'circle-opacity', 0.38 - 0.2 * k); });
    beaconH = setTimeout(() => requestAnimationFrame(beacon), 50);   // 約 20fps 就夠
  }
  function syncLock() {
    if (lock) { safe(() => lock.remove()); lock = null; }
    if (!bigmapReady || !bigmap || !window.maplibregl) return;
    const v = venue && venueById(venue);
    safe(() => bigmap.setFilter('venue-label', v ? ['!=', ['get', 'id'], v.id] : null));   // 選中的店名已在面板上，讓瞄準框完整露出
    if (!v) return;
    const el = document.createElement('div'); el.className = 'v2-lock'; el.innerHTML = '<i></i><i></i><i></i><i></i>';
    lock = new maplibregl.Marker({ element: el }).setLngLat([v.lng, v.lat]).addTo(bigmap);
  }
  safe(() => {
    if (typeof refreshStart !== 'function') return;
    const orig = refreshStart;
    refreshStart = function () { const r = orig.apply(this, arguments); safe(syncLock); safe(() => bigmapReady && syncDistGlow(bigmap)); if (!beaconH) safe(beacon); return r; };
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !beaconH) safe(beacon); });

  /* ---------- 3. 說明卡關掉時淡出 ---------- */
  safe(() => {
    const intro = $('intro'); if (!intro) return;
    let wasOn = intro.classList.contains('on');
    // 主程式關掉說明卡時只是拿掉 on；這裡補一段淡出，不要一下子消失
    new MutationObserver(() => {
      const on = intro.classList.contains('on');
      if (!on && wasOn && !RM && !intro.classList.contains('v2-leave')) {
        intro.classList.add('v2-leave'); setTimeout(() => intro.classList.remove('v2-leave'), 700);
      }
      wasOn = on;
    }).observe(intro, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---------- 4. emoji 換成線條圖示（文字不變） ---------- */
  const ICON = {
    list: '<path d="M5 6h14M5 12h14M5 18h9"/>',
    pin: '<path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  };
  const svg = k => `<svg class="v2-ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const EMOJI = /^[\s\u{1F300}-\u{1FAFF}☀-➿️]+/u;
  function swap(el, k) { if (!el) return; const t = el.textContent.replace(EMOJI, ''); if (t === el.textContent && el.querySelector('.v2-ic')) return; el.innerHTML = (k ? svg(k) : '') + esc2(t); }
  const esc2 = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  safe(() => {
    swap($('btnPlaces'), 'list'); swap($('introVenue'), 'pin');
    const back = document.querySelectorAll('.back'); back.forEach(b => { b.textContent = b.textContent.replace(/^←\s*/, '‹ '); });
  });
})();

/* ==========================================================
   FX 層（第二階段）：3D 城市、開場鏡頭
   ========================================================== */
(function () {
  'use strict';
  const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const $ = id => document.getElementById(id);
  const safe = fn => { try { return fn(); } catch (e) { if (window.console) console.warn('[night-fx]', e); } };

  /* ---------- 3D：立體建築＋傾斜鏡頭 ---------- */
  function addBuildings(map) {
    const b = typeof CONFIG !== 'undefined' && CONFIG.MAP && CONFIG.MAP.buildings;
    if (!b || map.getLayer('fx-bldg') || !map.getSource(b.source)) return;   // 底圖沒有這個來源：不做 3D 建築
    // 插在底圖第一個文字圖層之前：建築不會蓋住地名（我們自己的行政區、店家圖層之後才加，本來就在最上面）
    const firstText = map.getStyle().layers.find(l => l.type === 'symbol');
    const h = ['coalesce', ['get', b.height], 5];
    map.addLayer({ id: 'fx-bldg', type: 'fill-extrusion', source: b.source, 'source-layer': b.layer, minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],   // OpenMapTiles 標了 hide_3d 的（例如建築的一部分）不要立起來
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], h, 0, '#efe4d6', 40, '#e2d0bc', 120, '#d4bca2'],   // 米色，越高越深
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.2, h],
        'fill-extrusion-base': b.base ? ['coalesce', ['get', b.base], 0] : 0,
        'fill-extrusion-opacity': 0.9, 'fill-extrusion-vertical-gradient': true } }, firstText && firstText.id);
    if (b.flat) safe(() => map.setLayoutProperty(b.flat, 'visibility', 'none'));
  }
  let dropped = false;
  function dropIn() {   // 開場鏡頭：從正上方俯衝成斜角城市
    if (dropped || !bigmapReady || !bigmap) return;
    dropped = true;
    const z = bigmap.getZoom();
    bigmap.easeTo({ pitch: 52, bearing: -14, zoom: z + 0.35, duration: RM ? 0 : 2400, easing: t => 1 - Math.pow(1 - t, 3) });
  }
  safe(() => {
    if (typeof tuneBasemap !== 'function') return;
    const orig = tuneBasemap;
    tuneBasemap = function (map) {
      const r = orig.apply(this, arguments);
      safe(() => {
        addBuildings(map);
        const id = map.getContainer && map.getContainer().id;
        map.setMaxPitch && map.setMaxPitch(60);
        if (id === 'bigmap') setTimeout(() => safe(() => { if (!$('intro') || !$('intro').classList.contains('on')) dropIn(); }), 600);
      });
      return r;
    };
  });
  safe(() => {
    const intro = $('intro'); if (!intro) return;
    new MutationObserver(() => { if (!intro.classList.contains('on')) setTimeout(dropIn, 250); }).observe(intro, { attributes: true, attributeFilter: ['class'] });
  });
})();
