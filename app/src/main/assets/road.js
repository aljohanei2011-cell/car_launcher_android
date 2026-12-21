/* خلفية الطريق لبطاقة عداد السرعة.
   رسم متجهي بسيط على Canvas: سماء حسب وقت اليوم، طريق بمنظور، وخطوط متقطعة تقترب بسرعة السيارة الحقيقية
   (خط كل 12 متراً). 30 إطاراً في الثانية كحد أقصى، ويتوقف الرسم تماماً عند الوقوف أو إخفاء الشاشة
   أو تخفيف الرسوميات أو نقص الذاكرة، فلا يستهلك شيئاً وهو لا يتحرك. */
(function () {
  var SKY = {
    fajr:  ['#2a2350', '#b0607a', '#f0a070'],
    day:   ['#2f6fb8', '#79b4e6', '#cfe6f6'],
    dusk:  ['#2b1d4a', '#a2466a', '#f39a52'],
    night: ['#03060f', '#0a1530', '#16264a']
  };
  var st = { off: 0, v: 0, over: false, last: 0, raf: 0, vAt: 0, cv: null, ctx: null, w: 0, h: 0, period: '', periodAt: 0 };

  function mode(){
    var p = loadPrefsCached(), m = p.speedBg || 'auto';
    if (m === 'auto') m = (typeof oledOn === 'function' && oledOn()) ? 'off' : (LITE || perfOn(p)) ? 'static' : 'anim';
    if (m === 'anim' && perfOn(p)) m = 'static';
    return m;
  }
  function period(){
    if (Date.now() - st.periodAt > 60000) { st.periodAt = Date.now(); try { st.period = dayPeriod(); } catch (e) { st.period = 'day'; } }
    return st.period || 'day';
  }
  function sample(){
    if (Date.now() - st.vAt < 500) return;
    st.vAt = Date.now();
    var t = natJSON('trip') || {}, v = t.gps ? +t.speed || 0 : 0;
    st.v = v;
    var lim = +prefs.speedLimit || 120, rl = prefs.roadLimitOn && HAS_NATIVE ? (natJSON('roadLimit') || {}) : {}, rlim = +rl.limit || 0;
    st.over = (prefs.speedOn && v > lim) || (rlim && v > rlim + (+prefs.roadTol || 10));
  }
  function draw(){
    var c = st.ctx, W = st.w, H = st.h; if (!c || !W || !H) return;
    var hz = Math.round(H * 0.42), pr = period(), sk = SKY[pr] || SKY.day;
    // السماء
    var g = c.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, sk[0]); g.addColorStop(0.65, sk[1]); g.addColorStop(1, sk[2]);
    c.fillStyle = g; c.fillRect(0, 0, W, hz);
    // الأرض
    c.fillStyle = pr === 'night' ? '#05070c' : pr === 'day' ? '#6b5a44' : '#2a1f22';
    c.fillRect(0, hz, W, H - hz);
    // الطريق (شبه منحرف)
    var cx = W / 2, topW = W * 0.04, botW = W * 1.1;
    c.fillStyle = pr === 'night' ? '#14171f' : '#2a2d33';
    c.beginPath(); c.moveTo(cx - topW, hz); c.lineTo(cx + topW, hz); c.lineTo(cx + botW / 2, H); c.lineTo(cx - botW / 2, H); c.closePath(); c.fill();
    // الحواف
    var edge = st.over ? '#ff4d4d' : pr === 'night' ? '#c9a54a' : '#e8e8e8';
    c.strokeStyle = edge; c.lineWidth = Math.max(2, W / 160);
    c.beginPath(); c.moveTo(cx - topW * 0.9, hz); c.lineTo(cx - botW * 0.45, H); c.moveTo(cx + topW * 0.9, hz); c.lineTo(cx + botW * 0.45, H); c.stroke();
    // الخطوط المتقطعة: z بالمتر من 2 إلى 120، y = الأفق + (H-الأفق) × (2/z)
    c.fillStyle = st.over ? '#ff7a7a' : '#f4f4f4';
    var Z0 = 2, SP = 12, LEN = 3, off = st.off % SP;
    for (var z = SP - off; z < 120; z += SP) {
      var z1 = Math.max(Z0, z), z2 = z + LEN;
      var y1 = hz + (H - hz) * (Z0 / z1), y2 = hz + (H - hz) * (Z0 / z2);
      if (y1 <= hz + 1) continue;
      var w1 = (botW * 0.018) * (Z0 / z1) * 6, w2 = (botW * 0.018) * (Z0 / z2) * 6;
      c.beginPath(); c.moveTo(cx - w2, y2); c.lineTo(cx + w2, y2); c.lineTo(cx + w1, y1); c.lineTo(cx - w1, y1); c.closePath(); c.fill();
    }
    // تعتيم ليبقى العداد واضحاً
    var sh = c.createLinearGradient(0, 0, 0, H);
    sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(0.5, 'rgba(0,0,0,.25)'); sh.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = sh; c.fillRect(0, 0, W, H);
    if (st.over) { c.fillStyle = 'rgba(200,0,0,.12)'; c.fillRect(0, 0, W, H); }
  }
  function visible(){
    var cv = st.cv; if (!cv || !cv.isConnected || document.hidden) return false;
    if (typeof restOpen === 'function' && restOpen()) return false;
    var r = cv.getBoundingClientRect(); if (r.width < 10) return false;
    return r.right > 0 && r.left < (window.innerWidth || 1280);
  }
  function frame(ts){
    st.raf = 0;
    if (!visible() || mode() !== 'anim') return;
    sample();
    if (st.v < 1) { draw(); return; } // متوقفة: إطار ثابت واحد ثم لا شيء
    if (ts - st.last >= 33) {
      var dt = st.last ? Math.min(0.1, (ts - st.last) / 1000) : 0;
      st.last = ts; st.off += st.v / 3.6 * dt; draw();
    }
    st.raf = requestAnimationFrame(frame);
  }
  function kick(){ if (!st.raf && mode() === 'anim') { st.last = 0; st.raf = requestAnimationFrame(frame); } }

  /* تُستدعى بعد كل رسم لبطاقة السرعة: تعيد لوحة الرسم نفسها للبطاقة (لا تُنشأ من جديد) */
  window.roadAttach = function (el) {
    var m = mode();
    if (m === 'off') { if (st.cv && st.cv.parentNode === el) el.removeChild(st.cv); el.classList.remove('hasRoad'); return; }
    if (!st.cv) {
      st.cv = document.createElement('canvas'); st.cv.className = 'roadBg'; st.cv.setAttribute('aria-hidden', 'true');
      st.ctx = st.cv.getContext('2d');
    }
    if (st.cv.parentNode !== el || el.firstChild !== st.cv) el.insertBefore(st.cv, el.firstChild);
    el.classList.add('hasRoad');
    var w = el.clientWidth, h = el.clientHeight;
    if (w && h && (w !== st.w || h !== st.h)) { st.w = st.cv.width = w; st.h = st.cv.height = h; draw(); }
    sample();
    if (m === 'static' || st.v < 1) draw();
    kick();
  };
  // يستأنف بعد ظهور الشاشة أو التمرير لصفحة البطاقة
  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
  setInterval(function () { if (!st.raf && st.cv && visible()) { sample(); if (st.v >= 1) kick(); } }, 2000);

  var css = document.createElement('style');
  css.textContent = '.roadBg{position:absolute;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;border-radius:inherit}' +
    '.card.hasRoad>*:not(.roadBg){position:relative;z-index:1}.card.hasRoad .k-lbl,.card.hasRoad .k-sub{text-shadow:0 1px 3px rgba(0,0,0,.8)}';
  document.head.appendChild(css);
})();
