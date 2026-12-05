// Page body markup; behavior is attached by public/sites/storemap/js/*.js
// Kept as a template literal so the HTML stays readable; it must not contain backticks or "${".
export const storemapMarkup = `<section id="start" class="screen on">
  <div id="bigmap"></div>
  <div class="topbar">
    <div class="kicker">店家地圖</div><b>找到你附近的好店</b><span id="startCount"></span>
  </div>

  <button id="btnMapMode" type="button" aria-label="切換平面或立體地圖">平面</button>
  <button id="btnLocate" type="button" aria-label="移到我的位置" title="我的位置"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg></button>
  <div id="sheet">
    <div id="shDefault" class="on">
      <div class="q">想去哪一家？</div>
      <div class="hint" id="pickHint">點地圖上的店家圖示，或是：</div>
      <div class="row">
        <button id="btnPlaces" class="btn" type="button">📋 店家清單</button>
      </div>
    </div>
    <div id="shVenue">
      <button class="back" id="btnVenueBack" type="button">← 重新選</button>
      <div class="vhead">
        <div class="vname" id="vName"></div>
        <a id="vGmap" class="btn primary" target="_blank" rel="noopener">帶我去 ↗</a>
      </div>
      <div class="vaddr" id="vAddr"></div>
    </div>
    <div class="attr" id="mapAttr"></div>
  </div>

  <div id="intro">
    <div class="card">
      <button id="introClose" type="button" aria-label="關閉">✕</button>
      <div class="kicker">店家地圖</div>
      <h1>找到你附近的<br>好店</h1>
      <p>在地圖上看看附近有哪些店，<br>點一下就能看到地址和導航。</p>
      <button id="introVenue" class="btn primary" type="button">📍 開始探索</button>
    </div>
  </div>
</section>

<section id="places">
  <header><b>店家清單</b><button id="btnPlacesClose" type="button">關閉</button></header>
  <input id="venueSearch" type="search" placeholder="搜尋店名、行政區或地址" autocomplete="off">
  <button id="btnNear" type="button">◎ 離我最近的店</button>
  <div id="placeList"></div>
  <div class="disclaimer" style="margin-top:10px">店家資料僅供參考，出發前請先確認營業狀況。</div>
</section>

<section id="lightbox">
  <img id="lbImg" alt="">
  <div id="lbCap"></div>
</section>

<div id="toast"></div>`;
