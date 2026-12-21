/* ملف مشترك لكل صفحات التطبيق: التحجيم، المواقيت، الإعدادات، الجسر مع النظام */

/* ===== التحجيم: التصميم على 1280×720 ويُكبَّر أو يُصغَّر لأي شاشة =====
   الشاشات العريضة (مثل 1920×720) أو الأطول (16:10) تتمدد الواجهة فيها لتملأ الشاشة بدل الأشرطة السوداء */
function fitStage(){
  var el = document.getElementById('stage');
  if (!el) return;
  var W = window.innerWidth, H = window.innerHeight;
  if (!W || !H) return;
  var stretch = true;
  try { var pp = JSON.parse(localStorage.getItem('carlauncher.prefs') || '{}'); stretch = pp.stretch !== false; } catch (e) {}
  var r = W / H, base = 1280 / 720, sw = 1280, sh = 720;
  if (stretch && r > base + 0.02) sw = Math.min(Math.round(720 * r), Math.round(1280 * 1.45));
  else if (stretch && r < base - 0.02) sh = Math.min(Math.round(1280 / r), Math.round(720 * 1.3));
  el.style.width = sw + 'px'; el.style.height = sh + 'px';
  var s = Math.min(W / sw, H / sh);
  var tx = Math.round((W - sw * s) / 2), ty = Math.round((H - sh * s) / 2);
  el.style.transform = (s === 1 && !tx && !ty) ? 'none' : 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
}
window.addEventListener('resize', fitStage);
fitStage();

/* هل الصفحة داخل نافذة الاستراحة فوق الرئيسية؟ */
var IN_FRAME = window.parent !== window;
/* ===== التوافق مع متصفحات الصفحات القديمة في بعض الشاشات =====
   نفحص ما يدعمه المتصفح، ونضيف بديلاً تلقائياً لما لا يدعمه */
var WV = (function () { var m = navigator.userAgent.match(/Chrome\/(\d+)/); return m ? +m[1] : 0; })();
(function compat(){
  var h = document.documentElement;
  try {
    var t = document.createElement('div'); t.style.cssText = 'display:flex;flex-direction:column;gap:1px;position:absolute;visibility:hidden';
    t.appendChild(document.createElement('div')); t.appendChild(document.createElement('div'));
    (document.body || h).appendChild(t); var ok = t.scrollHeight === 1; t.remove();
    if (!ok) h.classList.add('nogap');
  } catch (e) {}
  try { if (!(window.CSS && CSS.supports && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')))) h.classList.add('noblur'); } catch (e) { h.classList.add('noblur'); }
  if (WV && WV < 80) h.classList.add('oldwv');
})();
/* الرسائل بين النافذة والرئيسية تعمل حتى لو اعتبر المتصفح الملفين من مصدرين مختلفين */
function goHome(reload){ if (IN_FRAME) { try { window.parent.postMessage({ rafiq: reload ? 'reloadHome' : 'closeRest' }, '*'); return; } catch (e) {} } location.href = 'index.html'; }
/* فتح صفحة: من الرئيسية تُفتح كنافذة فوقها (بدون إعادة تحميل الرئيسية)، ومن غيرها انتقال عادي */
function go(url){ if (typeof window.openPage === 'function') window.openPage(url); else location.href = url; }
/* سجل الصفحات داخل النافذة (يُحفظ في اسم الإطار فيبقى بين التنقلات) لمعرفة متى يُغلق زر الرجوع النافذة */
function _frameStack(){ try { return window.name.indexOf('rafiq:') === 0 ? JSON.parse(window.name.slice(6)) : []; } catch (e) { return []; } }
if (IN_FRAME) (function () {
  var t = ''; try { var n = performance.getEntriesByType('navigation')[0]; t = n ? n.type : (performance.navigation.type === 2 ? 'back_forward' : performance.navigation.type === 1 ? 'reload' : ''); } catch (e) {}
  if (t === 'back_forward' || t === 'reload') return;
  var st = _frameStack(); st.push(location.pathname.split('/').pop()); window.name = 'rafiq:' + JSON.stringify(st);
})();
/* رسائل من الرئيسية للصفحة المفتوحة فوقها: الرجوع، والعودة للتطبيق */
window.addEventListener('message', function (e) {
  if (!IN_FRAME || !e.data) return;
  if (e.data.rafiq === 'back') goBack(); else if (e.data.rafiq === 'resume' && window.onResumeNative) window.onResumeNative();
});
/* الرجوع خطوة واحدة (زر الرجوع في الصفحة وزر الجهاز بنفس السلوك).
   الصفحة تقدر تعالجه بنفسها (مثل تبويبات الإعدادات) عبر window.onPageBack */
function goBack(fallback){
  try { if (window.onPageBack && window.onPageBack()) return; } catch (e) {}
  if (IN_FRAME) {
    var st = _frameStack();
    if (st.length > 1) { st.pop(); window.name = 'rafiq:' + JSON.stringify(st); history.back(); return; }
    if (fallback && !/index\.html/.test(fallback)) { location.href = fallback; return; }
    goHome(); return;
  }
  if (history.length > 1 && document.referrer) { history.back(); return; }
  location.href = fallback || 'index.html';
}
/* زر الرجوع يظهر تلقائياً بجانب زر الرئيسية في كل الصفحات، وأزرار «رجوع» القديمة تصير رجوعاً حقيقياً */
var BACK_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
function addBackButtons(){
  var page = location.pathname.split('/').pop();
  if (page === 'index.html' || page === 'rest.html' || page === '') return;
  [].forEach.call(document.querySelectorAll('a.icon-btn[aria-label="رجوع"]'), function (a) {
    var fb = a.getAttribute('href'); a.classList.add('backBtn');
    a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); goBack(fb); }, true);
  });
  if (document.querySelector('.backBtn')) return;
  var home = document.querySelector('a.icon-btn[href="index.html"]');
  if (!home) return;
  var b = document.createElement('button'); b.className = 'icon-btn backBtn'; b.setAttribute('aria-label', 'رجوع'); b.innerHTML = BACK_SVG;
  b.style.width = home.style.width || ''; b.style.height = home.style.height || '';
  b.onclick = function () { goBack(); };
  home.parentNode.insertBefore(b, home);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBackButtons); else setTimeout(addBackButtons, 0);
/* أي رابط للرئيسية من داخل نافذة الاستراحة يغلقها بدل تحميل رئيسية ثانية */
document.addEventListener('click', function (e) {
  if (!IN_FRAME) return;
  var a = e.target.closest && e.target.closest('a[href]');
  if (a && /(^|\/)index\.html/.test(a.getAttribute('href'))) { e.preventDefault(); goHome(); }
}, true);

/* ===== الجسر مع أندرويد (Native). في المتصفح يعمل كل شيء بدونه ===== */
var HAS_NATIVE = typeof window.Native !== 'undefined';
/* أي خطأ في الصفحات يُسجَّل في سجل الأعطال */
window.addEventListener('error', function (e) {
  try { if (HAS_NATIVE && Native.logError) Native.logError((location.pathname.split('/').pop() || '') + ': ' + (e.message || '') + ' @' + (e.lineno || 0)); } catch (x) {}
});
var _natCache = {}, NAT_READS = { autoBackups: 1, memKills: 1, memKillsWeek: 1, trip: 1, media: 1, status: 1, weather: 1, memInfo: 1, park: 1, ramResult: 1, version: 1, notifs: 1, volume: 1, brightness: 1, canWriteSettings: 1, isDefaultHome: 1, updateState: 1, tripLog: 1, obd: 1, obdDevices: 1, roadLimit: 1, fonts: 1, images: 1, bootId: 1, hasLocation: 1 };
/* قراءات سريعة التغير: لا تُحفظ ولا تلغي المحفوظ */
var NAT_FRESH = { alertsTake: 1, matchesState: 1, matchesConfig: 1, matchesTeams: 1, events: 1, cleanAvail: 1, cleanResult: 1, voiceState: 1, voiceCaps: 1, voiceEnabled: 1, apps: 1, appIcon: 1, updChannel: 1, isLite: 1 };
function nat(fn){
  if (!HAS_NATIVE || typeof Native[fn] !== 'function') return null;
  if (!NAT_READS[fn] && !NAT_FRESH[fn]) _natCache = {}; // أي أمر (تشغيل، إيقاف...) يلغي القراءات المحفوظة
  try { return Native[fn].apply(Native, Array.prototype.slice.call(arguments, 1)); } catch (e) { return null; }
}
/* قراءات الجسر تُحفظ لأقل من ثانية حتى لا تتكرر من كل بطاقة (أخف على المعالج) */
function natJSON(fn){
  if (arguments.length === 1 && NAT_READS[fn]) {
    var c = _natCache[fn];
    if (c && Date.now() - c.t < 800) return c.v;
    var v = natJSONraw(fn);
    _natCache[fn] = { t: Date.now(), v: v };
    return v;
  }
  return natJSONraw.apply(null, arguments);
}
function natJSONraw(fn){
  var r = nat.apply(null, arguments);
  if (r === null || r === undefined || r === '') return null;
  try { return JSON.parse(r); } catch (e) { return null; }
}

/* ===== النسخة الخفيفة: نفس الكود بدون صور الثيمات والمزايا الثقيلة ===== */
var LITE = (function () { if (HAS_NATIVE) return nat('isLite') === true; try { return localStorage.getItem('carlauncher.liteTest') === '1'; } catch (e) { return false; } })();
/* ===== الإعدادات المحفوظة (آمنة إن فشل التخزين) ===== */
var PREFS_KEY = 'carlauncher.prefs';
/* ===== راديو السيارة الأصلي (FM) =====
   نتعرف على تطبيق راديو الشاشة من الأسماء المعروفة، وإلا يختاره المستخدم مرة واحدة */
var RADIO_HINTS = ['radio', 'fmradio', 'fm.radio', 'syu.radio', 'tw.radio', 'ts.radio', 'microntek.radio', 'hct.radio', 'nwd.radio', 'autochips.radio', 'carradio', 'fyt.radio', 'android.fm', 'qf.radio', 'mediatek.fmradio'];
function findRadioApp(){
  var p = loadPrefsCached(); if (p.radioApp) return p.radioApp;
  var apps = natJSON('apps') || [], hit = null;
  apps.some(function (a) { var k = (a.pkg || '').toLowerCase(), l = a.label || ''; if (/راديو|radio|\bfm\b|إذاعة/i.test(l) || RADIO_HINTS.some(function (h) { return k.indexOf(h) >= 0; })) { hit = a.pkg; return true; } });
  return hit;
}
function openRadioApp(){
  var pkg = findRadioApp();
  if (pkg && nat('launch', pkg)) { var p = loadPrefs(); if (!p.radioApp) { p.radioApp = pkg; savePrefs(p); } return; }
  if (window.openPage) openPage('apps.html?pick=radio'); else location.href = 'apps.html?pick=radio';
}
function isRadioMedia(m){ var r = findRadioApp(); return !!(m && r && m.pkg === r); }

/* ===== الاستراحة الخفيفة (أصلية بدون محرك الصفحات) =====
   تُستخدم للأنماط: كلاسيكي، ساعة فقط، فاخرة. الزخرفة والمعرض والقيلولة تبقى بالاستراحة الكاملة */
function nativeRestConfig(){
  var p = loadPrefs(), th = effectiveTheme(p), bg;
  if (p.restBg && p.restBg !== 'auto') bg = themeBg(p.restBg, 'rest'); else bg = th.indexOf('user:') === 0 ? themeBg(th, 'home') : themeBg(th, 'rest');
  var vids = []; try { vids = JSON.parse(nat('videos') || '[]'); } catch (e) {}
  var vpath = function (n) { var v = vids.filter(function (x) { return x.name === n; })[0]; return v ? String(v.url).replace('file://', '') : ''; };
  var vid = p.restVideo, vidN = p.restVideoNight;
  if (p.restVideoRotate && vids.length) { vid = vids[Math.floor(Math.random() * vids.length)].name; vidN = ''; }
  var killed = nat('restKilledRecently') === true;
  var brand = p.brand === 'none' ? '' : p.brand === 'text' ? (p.brandText || 'رفيق الطريق') : p.brand === 'image' ? '' : (BRANDS[p.brand] || BRANDS.toyota).text;
  var show = Object.assign({ dua: true, prayer: true, date: true }, p.restShow || {});
  return JSON.stringify({
    style: p.restStyle === 'night' ? 'clock' : (p.restStyle || 'classic'), bg: bg, brand: brand, h24: !!p.h24,
    video: LITE || killed ? '' : vpath(vid), videoNight: LITE || killed ? '' : vpath(vidN),
    pos: p.restClockPos || 'c', look: p.restClockLook === 'thin' || p.restClockLook === 'lux' || p.restClockLook === 'capsule' ? 'thin' : (p.restClockLook || ''),
    shade: +p.restShadeV || 0, dim: p.restDim || 'night', nightVideo: p.restNightVideo || 'dim', pauseMove: p.restPauseMove !== false,
    restReturn: +p.restReturn || 0, dua: show.dua, prayer: show.prayer, date: show.date, duas: duaList(), duaSec: +p.duaSec || 15,
    accent: /^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent : '#F2C879'
  });
}
function nativeRestOk(){
  var p = loadPrefsCached(), st = p.restStyle || 'classic';
  // الاستراحة كلها أصلية (أخف بكثير)؛ القيلولة وحدها صفحة لأنها تحتاج المنبّه
  return HAS_NATIVE && st !== 'nap' && typeof Native.openNativeRest === 'function';
}

/* ===== حماية الإعدادات: نسخة ثانية داخل التطبيق =====
   عند فتح الرئيسية: إذا كانت الإعدادات مفقودة أو تالفة ووُجدت نسخة محفوظة، نستعيد كل شيء بصمت ونسجّل ذلك. */
(function mirrorRestore(){
  if (!HAS_NATIVE || IN_FRAME || !/(^|\/)(index\.html)?$/.test(location.pathname)) return;
  var raw = null, ok = false;
  try { raw = localStorage.getItem(PREFS_KEY); if (raw) { JSON.parse(raw); ok = true; } } catch (e) { ok = false; }
  if (ok) return;
  var m = null; try { m = JSON.parse(Native.mirrorGet() || 'null'); } catch (e) {}
  if (!m || !m[PREFS_KEY]) return;
  try {
    Object.keys(m).forEach(function (k) { if (k.indexOf('carlauncher.') === 0) localStorage.setItem(k, m[k]); });
    Native.logEvent('استُعيدت الإعدادات تلقائياً من النسخة المحفوظة (كانت ' + (raw ? 'تالفة' : 'مفقودة') + ')');
  } catch (e) {}
})();
var _mirrorT = null;
function mirrorSave(now){
  if (!HAS_NATIVE) return;
  clearTimeout(_mirrorT);
  _mirrorT = setTimeout(function () {
    try {
      var o = {};
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('carlauncher.') === 0) { var v = localStorage.getItem(k); if (v && v.length < 300000 && k !== 'carlauncher.appcache') o[k] = v; } });
      if (o[PREFS_KEY]) Native.mirrorSet(JSON.stringify(o));
    } catch (e) {}
  }, now ? 0 : 4000);
}
var DEFAULT_PREFS = {
  theme: 'mountain', font: 'thmanyah', solid: false, city: 'dhahran',
  brand: 'toyota', subBrands: [], brandText: '', brandSize: 'm',
  autoNight: true, pinSys: true, departBrief: true, roadAlert: true, speedBg: 'auto', autoCalm: true, nightTheme: 'night', restBg: 'auto',
  midCard: 'media', mapsApp: '', musicApp: '',
  adhan: true, preMin: 10, sound: true, duck: true,
  rest: true, restMin: 120, travel: true, travelKm: 80,
  odoOffset: null,
  speedOn: false, speedLimit: 120, roadLimitOn: false, roadTol: 10, obdAlerts: true, customSound: true,
  bootAction: 'none', pin: '', nightBright: false, nightPct: 30, reminders: true,
  /* العرض */
  h24: false, digits: 'en', clockFont: '', duaFont: 'alyamama', skin: 'classic',
  /* الواجهة: التصميم، الصفحات والبطاقات لكل تصميم، القائمة السفلية */
  layout: 'classic', homes: null,
  dock: ['maps', 'music', 'apps', 'rest', 'azkar', 'trip', 'settings'], dockLabels: true,
  statusIcons: { bt: true, wifi: true, gps: true }, favApps: [], radioApp: '',
  /* التذكيرات */
  sysRem: { friday: true, fasting: true, white: true, ramadan: true, eid: true, dhulhijja: true }, remPlace: 'banner',
  /* شاشة الاستراحة */
  restStyle: 'classic', restShow: { dua: true, wird: true, remind: true, prayer: true, date: true },
  duaSec: 15, restReturn: 0, restAuto: 'manual', restAutoMin: 5, customDuas: [], hiddenDuas: [],
  /* القيادة */
  safeMode: true, weatherOn: true, cleanBtn: true, cardGap: 'm', iconMode: 'issues', iconDim: true, iconStyle: 'auto', weatherFx: true, accent: '',
  clockStyle: 'digital', textScale: 1,
  driveSimple: { on: false, speed: 80 }, zoneSpeed: { on: false, city: 80, hwy: 120, margin: 10 }, drowsy: true, weatherAlerts: true, ramadanOn: true, qasrNote: true, callCard: true, msgNotify: true,
  khatma: null, quranApp: '', kidsApp: '', fridayOn: true, fridayMin: 45, azkarAuto: true, occasions: true, arrive: { on: false, phone: '', name: '', text: 'وصلت الحمد لله ✓', place: 'البيت', lat: null, lng: null }, obdAuto: false,
  stretch: true, miqat: true, guest: false, fuelPrice: 2.33, kmpl: null,
  voiceName: 'رفيق', voiceReply: true, voiceOffline: false, voiceWake: false, wakePauseMusic: true, cardsLocked: false, hideEmpty: true, emptyAlt: 'times', activeProfile: '',
  perf: 'auto', perfDetected: null, watchdog: true,
  /* التنبيهات الزجاجية: المكان العام ولكل نوع، والمدة، والظهور فوق الخرائط */
  alertPos: 'tc', alertPosT: {}, alertSec: 6, glassOverlay: true, alertSpeak: false, stayRest: true, resumeNav: true,
  /* الشريط العلوي */
  restEngine: 'native', liteCards: 'normal', liteLook: 'oled', oledMode: 'auto', quranReciter: 'ar.alafasy', clockDial: 'gold', restDim: 'night', restVideo: false, restVideoNight: false, restVideoRotate: false, restClockPos: 'c', restClockLook: 'thin', restShadeV: 20, restPauseMove: true, restNightVideo: 'dim',
  topBar: { size: 'm', order: ['gps', 'wifi', 'bt'], place: 'clock' }
};
function loadPrefs(){
  try {
    var raw = localStorage.getItem(PREFS_KEY);
    var p = Object.assign({}, DEFAULT_PREFS, raw ? JSON.parse(raw) : {});
    // الخطوط المحذوفة من التطبيق تُستبدل بالافتراضي (الخطوط المرفوعة u: تبقى)
    ['font', 'clockFont', 'duaFont'].forEach(function (k) { if (p[k] && !FONTS[p[k]] && String(p[k]).indexOf('u:') !== 0) p[k] = k === 'duaFont' ? 'alyamama' : k === 'clockFont' ? '' : 'thmanyah'; });
    if (['ring', 'flip', 'words'].indexOf(p.clockStyle) >= 0) p.clockStyle = 'digital';
    // تحرير الذاكرة يدوي فقط
    p.ramOnRest = false; p.ramOnBoot = false;
    // مزايا محذوفة: التبديل التلقائي للتخطيط، ورسالة الوصول
    delete p.autoProfile; if (p.arrive) p.arrive.on = false;
    // استبدال بطاقة الموسيقى الفارغة يصير افتراضياً (مرة واحدة)
    if (!p._v31) { p._v31 = 1; p.hideEmpty = true; if (!p.emptyAlt) p.emptyAlt = 'times'; }
    // 3.3: الوضع الليلي التلقائي (من المغرب إلى الفجر) يعمل افتراضياً، مرة واحدة
    if (!p._v33) { p._v33 = 1; p.autoNight = true; }
    if (p.restStyle === 'night') { p.restStyle = 'clock'; p.restDim = 'always'; }
    // الزخرفة والمعرض حُذفا (كانا يعملان بمحرك الصفحات الثقيل فقط): نرجع للكلاسيكي
    if (p.restStyle === 'pattern' || p.restStyle === 'gallery') p.restStyle = 'classic';
    if (LITE) liteFix(p);
    return p;
  } catch (e) { return Object.assign({}, DEFAULT_PREFS); }
}
function savePrefs(p){
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) {}
  pushConfig(p);
  mirrorSave();
}
/* إرسال إعدادات التنبيهات للخدمة التي تعمل في الخلفية */
function pushConfig(p){
  nat('setConfig', JSON.stringify({ adhan: p.adhan, preMin: +p.preMin, sound: p.sound, duck: p.duck,
    rest: p.rest, restMin: +p.restMin, travel: p.travel, travelKm: +p.travelKm,
    speedOn: p.speedOn, speedLimit: +p.speedLimit, roadLimitOn: !!p.roadLimitOn, roadTol: +p.roadTol || 10, obdAlerts: p.obdAlerts !== false, customSound: p.customSound, watchdog: p.watchdog !== false,
    glassOverlay: p.glassOverlay !== false, stayRest: p.stayRest !== false, resumeNav: p.resumeNav !== false, alertSec: +p.alertSec || 6, alertPos: p.alertPos || 'tc',
    alertPos_rem: (p.alertPosT || {}).rem || '', alertPos_note: (p.alertPosT || {}).note || '', alertPos_match: (p.alertPosT || {}).match || '',
    alertPos_prayer: (p.alertPosT || {}).prayer || '', alertPos_drive: (p.alertPosT || {}).drive || '', keyMap: p.keyMap || {} }));
}

var THEMES = {
  mountain: { label: 'الجبلي', bg: 'bg/home_mountain.jpg', rest: 'bg/rest_mountain.jpg' },
  night:    { label: 'الليلي', bg: 'bg/home_night.jpg',    rest: 'bg/rest_night.jpg' },
  desert:   { label: 'الصحراوي', bg: 'bg/home_desert.jpg', rest: 'bg/rest_desert.jpg' },
  day:      { label: 'النهاري', bg: 'bg/home_day.jpg',     rest: 'bg/rest_day.jpg' },
  violet:   { label: 'البنفسجي', bg: 'bg/home_violet.jpg', rest: 'bg/rest_violet.jpg' },
  glow:     { label: 'الذهبي', bg: 'bg/home_glow.jpg',     rest: 'bg/rest_glow.jpg' },
  lux_gold:   { label: 'فاخر ذهبي', bg: 'skins/lux/bg_gold.jpg', rest: 'skins/lux/bg_gold.jpg' },
  lux_blue:   { label: 'فاخر أزرق', bg: 'skins/lux/bg_blue.jpg', rest: 'skins/lux/bg_blue.jpg' },
  gold_auto:  { label: 'ذهبي تلقائي (حسب الوقت)', auto: 'gold', bg: 'skins/gold/bg_night.jpg', rest: 'skins/gold/bg_night.jpg' },
  gold_night: { label: 'ذهبي ليلي', bg: 'skins/gold/bg_night.jpg', rest: 'skins/gold/bg_night.jpg' },
  gold_fajr:  { label: 'ذهبي فجر', bg: 'skins/gold/bg_fajr.jpg', rest: 'skins/gold/bg_fajr.jpg' },
  gold_day:   { label: 'ذهبي نهار', bg: 'skins/gold/bg_day.jpg', rest: 'skins/gold/bg_day.jpg' },
  gold_dusk:  { label: 'ذهبي مغرب', bg: 'skins/gold/bg_dusk.jpg', rest: 'skins/gold/bg_dusk.jpg' },
  red_auto:   { label: 'فضي أحمر تلقائي', auto: 'red', bg: 'skins/red/bg_night.jpg', rest: 'skins/red/bg_night.jpg' },
  red_night:  { label: 'طريق ليلي', bg: 'skins/red/bg_night.jpg', rest: 'skins/red/bg_night.jpg' },
  red_sunset: { label: 'طريق الغروب', bg: 'skins/red/bg_sunset.jpg', rest: 'skins/red/bg_sunset.jpg' },
  red_day:    { label: 'طريق نهاري', bg: 'skins/red/bg_day.jpg', rest: 'skins/red/bg_day.jpg' },
  red_carbon: { label: 'كربون', bg: 'skins/red/bg_carbon.jpg', rest: 'skins/red/bg_carbon.jpg' },
  red_silver: { label: 'ألمنيوم', bg: 'skins/red/bg_silver.jpg', rest: 'skins/red/bg_silver.jpg' },
  saudi_auto:  { label: 'سعودي تلقائي (حسب الوقت)', auto: 'saudi', bg: 'skins/saudi/bg_riyadh_night.jpg', rest: 'skins/saudi/bg_riyadh_night.jpg' },
  saudi_riyadh:{ label: 'الرياض ليلاً', bg: 'skins/saudi/bg_riyadh_night.jpg', rest: 'skins/saudi/bg_riyadh_night.jpg' },
  saudi_alula: { label: 'العُلا', bg: 'skins/saudi/bg_alula_day.jpg', rest: 'skins/saudi/bg_alula_day.jpg' },
  saudi_asir:  { label: 'عسير', bg: 'skins/saudi/bg_asir_fajr.jpg', rest: 'skins/saudi/bg_asir_fajr.jpg' },
  saudi_dunes: { label: 'الربع الخالي', bg: 'skins/saudi/bg_desert_dusk.jpg', rest: 'skins/saudi/bg_desert_dusk.jpg' },
  light_sky:   { label: 'سماء صافية', bg: 'skins/light/bg_sky.jpg', rest: 'skins/ptime/bg_isha.jpg' },
  light_road:  { label: 'طريق مشمس', bg: 'skins/light/bg_road.jpg', rest: 'skins/ptime/bg_isha.jpg' },
  light_abstract: { label: 'أبيض ناعم', bg: 'skins/light/bg_abstract.jpg', rest: 'skins/ptime/bg_isha.jpg' },
  ptime_auto:  { label: 'حسب وقت الصلاة', auto: 'ptime', bg: 'skins/ptime/bg_isha.jpg', rest: 'skins/ptime/bg_isha.jpg' },
  ptime_fajr:  { label: 'الفجر', bg: 'skins/ptime/bg_fajr.jpg', rest: 'skins/ptime/bg_fajr.jpg' },
  ptime_duha:  { label: 'الضحى', bg: 'skins/ptime/bg_duha.jpg', rest: 'skins/ptime/bg_duha.jpg' },
  ptime_dhuhr: { label: 'الظهر', bg: 'skins/ptime/bg_dhuhr.jpg', rest: 'skins/ptime/bg_dhuhr.jpg' },
  ptime_asr:   { label: 'العصر', bg: 'skins/ptime/bg_asr.jpg', rest: 'skins/ptime/bg_asr.jpg' },
  ptime_maghrib:{ label: 'المغرب', bg: 'skins/ptime/bg_maghrib.jpg', rest: 'skins/ptime/bg_maghrib.jpg' },
  ptime_isha:  { label: 'العشاء', bg: 'skins/ptime/bg_isha.jpg', rest: 'skins/ptime/bg_isha.jpg' }
};
/* فترة اليوم حسب الصلاة: فجر، ضحى، ظهر، عصر، مغرب، عشاء */
function prayerPeriod(d){
  d = d || new Date();
  var t = prayerTimes(d), now = riyadhMinutes(d);
  if (now >= t.fajr && now < t.sunrise + 20) return 'fajr';
  if (now >= t.sunrise + 20 && now < t.dhuhr) return 'duha';
  if (now >= t.dhuhr && now < t.asr) return 'dhuhr';
  if (now >= t.asr && now < t.maghrib - 20) return 'asr';
  if (now >= t.maghrib - 20 && now < t.isha) return 'maghrib';
  return 'isha';
}
/* الخلفية حسب وقت اليوم (فجر، نهار، مغرب، ليل) */
function dayPeriod(d){
  d = d || new Date();
  var t = prayerTimes(d), now = riyadhMinutes(d);
  if (now >= t.fajr && now < t.sunrise + 45) return 'fajr';
  if (now >= t.sunrise + 45 && now < t.maghrib - 50) return 'day';
  if (now >= t.maghrib - 50 && now < t.maghrib + 40) return 'dusk';
  return 'night';
}
function autoBg(kind){
  var p = dayPeriod();
  if (kind === 'gold') return 'skins/gold/bg_' + p + '.jpg';
  if (kind === 'ptime') return 'skins/ptime/bg_' + prayerPeriod() + '.jpg';
  if (kind === 'saudi') return 'skins/saudi/bg_' + ({ fajr: 'asir_fajr', day: 'alula_day', dusk: 'desert_dusk', night: 'riyadh_night' })[p] + '.jpg';
  return 'skins/red/bg_' + (p === 'dusk' ? 'sunset' : p === 'night' ? 'night' : 'day') + '.jpg';
}
/* الثيمات: شكل البطاقات والألوان والزخارف */
var SKINS = {
  classic: { label: 'الافتراضي', theme: 'mountain' },
  gold:    { label: 'ليلي ذهبي', theme: 'gold_auto' },
  red:     { label: 'فضي أحمر', theme: 'red_auto' },
  light:   { label: 'أبيض نهاري', theme: 'light_sky' },
  saudi:   { label: 'سعودي', theme: 'saudi_auto' },
  ptime:   { label: 'أوقات الصلاة', theme: 'ptime_auto' },
  lux:     { label: 'فاخر ذهبي (زجاجي)', theme: 'lux_gold' },
  luxblue: { label: 'فاخر أزرق (زجاجي)', theme: 'lux_blue' }
};
/* في النسخة الخفيفة: ثيم واحد داكن وخلفية الليل (أو صورتك)، ووضع الأداء دائماً */
if (LITE) {
  Object.keys(THEMES).forEach(function (k) { if (k !== 'night') delete THEMES[k]; });
  Object.keys(SKINS).forEach(function (k) { if (k !== 'classic') delete SKINS[k]; });
  SKINS.classic.theme = 'night';
}
function liteFix(p){
  var ok = function (k) { return !!k && (THEMES[k] || String(k).indexOf('user:') === 0); };
  p.skin = 'classic'; if (!ok(p.theme)) p.theme = 'night'; if (!ok(p.nightTheme)) p.nightTheme = 'night';
  if (p.restBg && p.restBg !== 'auto' && !ok(p.restBg)) p.restBg = 'auto';
  p.weatherFx = false; p.perf = 'on'; p.voiceWake = false;
  if (['digital', 'thin', 'capsule', 'dual'].indexOf(p.clockStyle) < 0) p.clockStyle = 'digital';
  p.driveSimple = { on: false, speed: 80 }; p.obdAuto = false;
}
var SKIN_CLASSES = ['skin-gold', 'skin-red', 'skin-light', 'skin-saudi', 'skin-ptime', 'skin-lux', 'skin-luxblue', 'skinx'];
/* ألوان التمييز التي يختارها المستخدم (فوق لون الثيم) */
var ACCENTS = [['', 'لون الثيم'], ['#2BB673', 'أخضر'], ['#D9B65C', 'ذهبي'], ['#2F7BFF', 'أزرق'], ['#FF8A4C', 'برتقالي'], ['#FF5FA2', 'وردي'], ['#9B7BFF', 'بنفسجي'], ['#E8334A', 'أحمر']];
/* نوع تأثير الطقس من بيانات الطقس */
function weatherFx(w){
  w = w || {};
  if (!w.at || Date.now() - w.at > 3 * 3600000) return '';
  var c = +w.code;
  if (w.dust > 150 || w.pm10 > 300 || (w.vis != null && w.vis < 3000 && w.hum < 45 && w.wind > 20)) return 'dust';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) return 'rain';
  if (c === 45 || c === 48) return 'fog';
  if (w.temp >= 44) return 'heat';
  if (c === 2 || c === 3) return 'clouds';
  return '';
}

/* صور المستخدم (من الجوال أو من الجهاز). الاسم: home_123.jpg / rest_123.jpg / logo_123.png */
var _imgs = null;
function userImages(){
  if (_imgs) return _imgs;
  _imgs = natJSON('images') || [];
  return _imgs;
}
function userImageUrl(name){
  var list = userImages();
  for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i].url;
  return null;
}
function themeBg(key, which){
  if (key && key.indexOf('user:') === 0) {
    var u = userImageUrl(key.slice(5));
    if (u) return u;
    key = 'mountain';
  }
  var t = THEMES[key] || THEMES.mountain;
  if (t.auto) return autoBg(t.auto);
  return which === 'rest' ? t.rest : t.bg;
}

/* الخطوط: للواجهة، وللساعة والأرقام الكبيرة، وللأدعية */
var FONTS = {
  thmanyah: { label: 'ثمانية سانس', css: "'Thmanyah'" },
  alyamama: { label: 'اليمامة', css: "'Alyamama'" },
  system:   { label: 'خط الجهاز', css: "'Noto Sans Arabic',Tahoma,'Segoe UI',Arial" }
};
/* خطوط المستخدم المرفوعة من الجوال (تبقى على الجهاز فقط). المفتاح: u:<اسم الملف> */
var _ufonts = null;
function userFonts(){
  if (_ufonts) return _ufonts;
  _ufonts = (natJSON('fonts') || []).map(function (f, i) { return { key: 'u:' + f.file, file: f.file, label: f.name || ('خطي ' + (i + 1)), fam: 'UF_' + f.file.replace(/[^A-Za-z0-9]/g, '_'), url: f.url }; });
  if (_ufonts.length) {
    var st = document.getElementById('userFontsCss') || document.createElement('style');
    st.id = 'userFontsCss';
    st.textContent = _ufonts.map(function (f) { return "@font-face{font-family:'" + f.fam + "';src:url('" + f.url + "');font-display:swap}"; }).join('\n');
    (document.head || document.documentElement).appendChild(st);
  }
  return _ufonts;
}
function fontInfo(key){
  if (!key) return null;
  if (FONTS[key]) return FONTS[key];
  if (key.indexOf('u:') === 0) { var u = userFonts(); for (var i = 0; i < u.length; i++) if (u[i].key === key) return { label: u[i].label, css: "'" + u[i].fam + "'" }; }
  return null;
}
/* كل الخطوط المتاحة للاختيار: [مفتاح، الاسم، css، خط مرفوع؟] */
function allFonts(){
  return Object.keys(FONTS).map(function (k) { return [k, FONTS[k].label, FONTS[k].css, false]; })
    .concat(userFonts().map(function (f) { return [f.key, f.label, "'" + f.fam + "'", true]; }));
}
function fontCss(key, fallback){ var f = fontInfo(key) || fontInfo(fallback) || FONTS.thmanyah; return f.css + ", 'Thmanyah', 'Noto Sans Arabic', Tahoma, sans-serif"; }
function fontStack(p){ return fontCss(p.font, 'thmanyah'); }

/* هل الوقت الآن ليل؟ (بين المغرب والشروق بتوقيت المدينة) */
function isNight(d){
  var t = prayerTimes(d || new Date());
  var now = riyadhMinutes(d || new Date());
  return now >= t.maghrib || now < t.sunrise;
}
function effectiveTheme(p){
  return (p.autoNight && isNight()) ? (p.nightTheme || 'night') : p.theme;
}

/* تطبيق الإعدادات على الصفحة الحالية */
function applyPrefs(bgKey, p){
  setCity(p.city);
  var wc = document.getElementById('weatherCity');
  if (wc) wc.textContent = cityLabel();
  var img = document.getElementById('bg');
  if (img) {
    var th = effectiveTheme(p);
    var src;
    if (bgKey === 'rest') {
      if (p.restBg && p.restBg !== 'auto') src = themeBg(p.restBg, 'rest');
      else src = th.indexOf('user:') === 0 ? themeBg(th, 'home') : themeBg(th, 'rest');
    } else src = themeBg(th, 'home');
    if (img.getAttribute('src') !== src) img.src = src;
  }
  var stage = document.getElementById('stage');
  if (stage) {
    stage.style.fontFamily = fontStack(p);
    stage.style.setProperty('--font-clock', fontCss(p.clockFont || p.font, 'thmanyah'));
    stage.style.setProperty('--font-dua', fontCss(p.duaFont || 'alyamama', 'alyamama'));
  }
  document.body.classList.toggle('solid', !!p.solid);
  document.body.classList.toggle('perf', perfOn(p));
  // الوضع الخفيف: بطاقات بتدرّج لوني بدل الزجاج، وشكل البطاقات المختار (عادي/أقصر/أربع)
  document.body.classList.toggle('lite', LITE);
  // خلفية فاتحة: تظليل أقوى للنص (وضوح بنظرة سريعة)
  var _th = effectiveTheme(p); document.body.classList.toggle('bright', !LITE && (/(^|_)(day|silver|alula)$/.test(_th) || _th === 'day'));
  document.body.classList.toggle('lite-short', LITE && p.liteCards === 'short');
  if (typeof oledApply === 'function') oledApply(p);
  var B = document.body;
  SKIN_CLASSES.forEach(function (c) { B.classList.remove(c); });
  var sk = p.skin || 'classic';
  // الأبيض النهاري لا يُطبَّق على شاشة الاستراحة (خلفيتها داكنة هادئة)
  if (bgKey === 'rest' && sk === 'light') sk = 'classic';
  if (sk !== 'classic' && SKINS[sk]) { B.classList.add('skin-' + sk); B.classList.add('skinx'); }
  if (sk === 'ptime') B.setAttribute('data-period', prayerPeriod()); else B.removeAttribute('data-period');
  B.classList.toggle('accent-custom', !!p.accent);
  if (p.accent) { B.style.setProperty('--accent', p.accent); B.style.setProperty('--accent2', p.accent); }
  else { B.style.removeProperty('--accent'); B.style.removeProperty('--accent2'); }
  renderBrand(p);
  /* حفظ الخلفية والأصناف لتُطبَّق فوراً عند فتح الصفحة التالية (بدون وميض الخلفية الافتراضية) */
  try { if (img) localStorage.setItem('carlauncher.bg.' + (bgKey === 'rest' ? 'rest' : 'home'), img.getAttribute('src') || '');
        localStorage.setItem('carlauncher.bodycls', ['solid','perf','lite','oled','ol'].concat(SKIN_CLASSES).filter(function(c){ return document.body.classList.contains(c); }).join(' ')); } catch (e) {}
}

/* ===== مواقيت الصلاة على الجهاز (بدون إنترنت) — طريقة أم القرى =====
   الفجر 18.5°، العشاء بعد المغرب بـ 90 دقيقة (120 في رمضان)، العصر مثل الظل.
   تمت مقارنتها بجدول أم القرى للرياض: الفرق دقيقة واحدة أو أقل. */
var CITIES = {
  riyadh:  { label: 'الرياض',  lat: 24.7136, lng: 46.6753 },
  yanbu:   { label: 'ينبع',    lat: 24.0895, lng: 38.0618 },
  taif:    { label: 'الطائف',  lat: 21.2703, lng: 40.4158 },
  hail:    { label: 'حائل',    lat: 27.5114, lng: 41.7208 },
  jazan:   { label: 'جازان',   lat: 16.8892, lng: 42.5511 },
  najran:  { label: 'نجران',   lat: 17.5656, lng: 44.2289 },
  jubail:  { label: 'الجبيل',  lat: 27.0046, lng: 49.6460 },
  hofuf:   { label: 'الأحساء', lat: 25.3830, lng: 49.5866 },
  qatif:   { label: 'القطيف',  lat: 26.5196, lng: 50.0115 },
  khamis:  { label: 'خميس مشيط', lat: 18.3000, lng: 42.7333 },
  arar:    { label: 'عرعر',    lat: 30.9753, lng: 41.0381 },
  sakaka:  { label: 'سكاكا',   lat: 29.9697, lng: 40.2064 },
  baha:    { label: 'الباحة',  lat: 20.0129, lng: 41.4677 },
  ula:     { label: 'العُلا',  lat: 26.6080, lng: 37.9232 },
  hafar:   { label: 'حفر الباطن', lat: 28.4328, lng: 45.9708 },
  kharj:   { label: 'الخرج',   lat: 24.1556, lng: 47.3120 },
  unaizah: { label: 'عنيزة',   lat: 26.0843, lng: 43.9935 },
  rabigh:  { label: 'رابغ',    lat: 22.7986, lng: 39.0349 },
  dawadmi: { label: 'الدوادمي', lat: 24.5077, lng: 44.3924 },
  qurayyat:{ label: 'القريات', lat: 31.3318, lng: 37.3428 },
  bisha:   { label: 'بيشة',    lat: 20.0005, lng: 42.6052 },
  khafji:  { label: 'الخفجي',  lat: 28.4391, lng: 48.4913 },
  dhahran: { label: 'الظهران', lat: 26.29,   lng: 50.11 },
  dammam:  { label: 'الدمام',  lat: 26.4207, lng: 50.0888 },
  khobar:  { label: 'الخبر',   lat: 26.2172, lng: 50.1971 },
  jeddah:  { label: 'جدة',     lat: 21.4858, lng: 39.1925 },
  makkah:  { label: 'مكة المكرمة', lat: 21.3891, lng: 39.8579 },
  madinah: { label: 'المدينة المنورة', lat: 24.5247, lng: 39.5692 },
  qassim:  { label: 'بريدة',   lat: 26.3260, lng: 43.9750 },
  abha:    { label: 'أبها',    lat: 18.2164, lng: 42.5053 },
  tabuk:   { label: 'تبوك',    lat: 28.3835, lng: 36.5662 }
};
var LAT = 26.29, LNG = 50.11, TZ = 3, RAD = Math.PI / 180, DEG = 180 / Math.PI;
var CITY_KEY = 'dhahran', CITY_GPS = false;
function setCity(key){
  CITY_GPS = false;
  if (key === 'gps') {
    var t = natJSON('trip');
    if (t && typeof t.lat === 'number') { LAT = t.lat; LNG = t.lng; CITY_KEY = 'gps'; CITY_GPS = true; return; }
    key = 'dhahran';
  }
  var c = CITIES[key] || CITIES.dhahran; CITY_KEY = key; LAT = c.lat; LNG = c.lng;
}
function cityLabel(){ return CITY_GPS ? 'موقعي الحالي' : (CITIES[CITY_KEY] || CITIES.dhahran).label; }

function sinD(x){ return Math.sin(x*RAD); } function cosD(x){ return Math.cos(x*RAD); } function tanD(x){ return Math.tan(x*RAD); }
function norm360(x){ x = x % 360; return x < 0 ? x + 360 : x; }
function riyadhMinutes(d){ var s = new Date(d.getTime() + TZ * 3600000); return s.getUTCHours() * 60 + s.getUTCMinutes(); }
function isRamadan(d){
  try {
    var m = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric', timeZone: 'Asia/Riyadh' }).format(d);
    return parseInt(m, 10) === 9;
  } catch (e) { return false; }
}
/* أوقات اليوم بالدقائق من منتصف الليل بتوقيت السعودية */
function prayerTimes(d){
  var s = new Date(d.getTime() + TZ * 3600000);
  var JD = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), 12) / 86400000 + 2440587.5;
  var n = JD - 2451545;
  var L = norm360(280.460 + 0.9856474*n), g = norm360(357.528 + 0.9856003*n);
  var lam = L + 1.915*sinD(g) + 0.020*sinD(2*g);
  var eps = 23.439 - 0.0000004*n;
  var decl = Math.asin(sinD(eps)*sinD(lam)) * DEG;
  var ra = norm360(Math.atan2(cosD(eps)*sinD(lam), cosD(lam)) * DEG);
  var eq = L - ra; if (eq > 180) eq -= 360; if (eq < -180) eq += 360;
  var noon = 12 - LNG/15 - (eq*4)/60;
  function H(alt){ var c = (sinD(alt) - sinD(LAT)*sinD(decl)) / (cosD(LAT)*cosD(decl)); c = Math.max(-1, Math.min(1, c)); return Math.acos(c) * DEG / 15; }
  var asrAlt = Math.atan(1 / (1 + Math.abs(tanD(Math.abs(LAT - decl))))) * DEG;
  function m(h){ var x = Math.round((h + TZ) * 60); return ((x % 1440) + 1440) % 1440; }
  var maghrib = m(noon + H(-0.833));
  return {
    fajr: m(noon - H(-18.5)), sunrise: m(noon - H(-0.833)), dhuhr: m(noon),
    asr: m(noon + H(asrAlt)), maghrib: maghrib, isha: (maghrib + (isRamadan(d) ? 120 : 90)) % 1440
  };
}
/* قيام الليل: الليل من المغرب حتى فجر اليوم التالي */
function nightTimes(d){
  var t = prayerTimes(d), f2 = prayerTimes(new Date(d.getTime() + 86400000)).fajr + 1440, len = f2 - t.maghrib;
  return { middle: Math.round(t.maghrib + len / 2) % 1440, lastThird: Math.round(t.maghrib + len * 2 / 3) % 1440 };
}
var PRAYER_NAMES = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
function prayerMinutes(d){
  var t = prayerTimes(d);
  return PRAYER_NAMES.map(function (p) { return { key: p[0], name: p[1], min: t[p[0]] }; });
}
function hhmm(m){ var h = Math.floor(m/60) % 24, mm = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm; }
function nextPrayer(d){
  var nowMin = riyadhMinutes(d);
  var list = prayerMinutes(d);
  var next = list.find(function (p) { return p.min > nowMin; });
  if (!next) next = prayerMinutes(new Date(d.getTime() + 86400000))[0];
  var diff = next.min > nowMin ? next.min - nowMin : next.min + 1440 - nowMin;
  return { key: next.key, name: next.name, time: hhmm(next.min), timeFmt: fmtMin(next.min), diff: diff };
}
/* إرسال مواعيد اليوم والغد للخدمة لتنبّه حتى والخرائط مفتوحة */
function pushPrayerSchedule(){
  if (!HAS_NATIVE) return;
  var out = [], now = new Date();
  [0, 1, 2].forEach(function (k) {
    var d = new Date(now.getTime() + k * 86400000);
    var s = new Date(d.getTime() + TZ * 3600000);
    var mid = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()) - TZ * 3600000;
    prayerMinutes(d).forEach(function (p) { out.push({ name: p.name, at: mid + p.min * 60000 }); });
  });
  nat('setPrayers', JSON.stringify(out));
}

/* ===== القبلة: الاتجاه من الشمال نحو الكعبة ===== */
var KAABA = { lat: 21.4225, lng: 39.8262 };
function qiblaBearing(lat, lng){
  var p1 = lat * RAD, p2 = KAABA.lat * RAD, dl = (KAABA.lng - lng) * RAD;
  var y = Math.sin(dl) * Math.cos(p2);
  var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return norm360(Math.atan2(y, x) * DEG);
}
function distKm(a, b, c, d){
  var R = 6371, dLat = (c - a) * RAD, dLon = (d - b) * RAD;
  var h = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(a*RAD) * Math.cos(c*RAD) * Math.sin(dLon/2) * Math.sin(dLon/2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* ===== التاريخ: يتجاهل الفشل إن لم يدعم الجهاز التقويم الهجري ===== */
function fmt(opts, locale, d){
  try { return new Intl.DateTimeFormat(locale, opts).format(d); } catch (e) { return ''; }
}

/* ===== اسم السيارة مكان الشعار (نص فقط) أو صورة يختارها المستخدم ===== */
var BRANDS = {
  toyota:   { label: 'تويوتا',   text: 'TOYOTA' },
  lexus:    { label: 'لكزس',     text: 'LEXUS' },
  gr:       { label: 'GR',       text: 'GR' },
  daihatsu: { label: 'دايهاتسو', text: 'DAIHATSU' },
  hino:     { label: 'هينو',     text: 'HINO' }
};
var LOGO_KEY = 'carlauncher.logo';
function loadLogo(){
  var p = loadPrefs();
  if (p.logoImg) { var u = userImageUrl(p.logoImg); if (u) return u; }
  try { return localStorage.getItem(LOGO_KEY) || ''; } catch (e) { return ''; }
}
function saveLogo(d){
  // في التطبيق تُحفظ كملف؛ في المتصفح في التخزين المحلي
  if (!d) { try { localStorage.removeItem(LOGO_KEY); } catch (e) {} return true; }
  var name = nat('saveImage', 'logo', d);
  if (name) { _imgs = null; var p = loadPrefs(); p.logoImg = name; savePrefs(p); return true; }
  try { localStorage.setItem(LOGO_KEY, d); return true; } catch (e) { return false; }
}
function renderBrand(p){
  var els = document.querySelectorAll('.logo');
  for (var i = 0; i < els.length; i++) {
    var el = els[i];
    el.className = 'logo size-' + (p.brandSize || 'm');
    el.innerHTML = '';
    if (p.brand === 'none') { el.classList.add('hidden'); continue; }
    if (p.brand === 'image') {
      var src = loadLogo();
      if (src) { var im = document.createElement('img'); im.src = src; im.alt = 'شعار'; el.appendChild(im); continue; }
    }
    var main = p.brand === 'text' ? (p.brandText || 'رفيق الطريق') : (BRANDS[p.brand] || BRANDS.toyota).text;
    el.style.direction = p.brand === 'text' ? 'rtl' : '';
    var m = document.createElement('span'); m.textContent = main; el.appendChild(m);
    (p.subBrands || []).filter(function (k) { return k !== p.brand && BRANDS[k]; }).forEach(function (k) {
      var s = document.createElement('span'); s.className = 'sep'; s.textContent = '|'; el.appendChild(s);
      var b = document.createElement('span'); b.className = 'sub-brand'; b.textContent = BRANDS[k].text; el.appendChild(b);
    });
  }
}
/* تصغير الصورة قبل حفظها */
function resizeImage(file, cb){
  var r = new FileReader();
  r.onload = function () {
    var img = new Image();
    img.onload = function () {
      var h = Math.min(160, img.height), w = Math.round(img.width * h / img.height);
      if (w > 640) { w = 640; h = Math.round(img.height * w / img.width); }
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      cb(c.toDataURL('image/png'));
    };
    img.onerror = function () { cb(''); };
    img.src = r.result;
  };
  r.onerror = function () { cb(''); };
  r.readAsDataURL(file);
}

/* ===== التطبيقات: فتح الخرائط والموسيقى ===== */
var KNOWN_APPS = {
  maps: ['com.google.android.apps.maps', 'com.waze', 'com.here.app.maps', 'ru.yandex.yandexnavi'],
  music: ['com.spotify.music', 'com.google.android.apps.youtube.music', 'com.anghami', 'com.apple.android.music', 'com.soundcloud.android', 'com.android.music']
};
/* ▶ بدون تشغيل حالي: يفتح تطبيق الموسيقى المفضّل ثم يرسل أمر التشغيل */
function playPreferred(){ nat('playAfter', 2500); openRole('music'); }
/* أزرار المقود المتعلَّمة: تعمل في أي صفحة من التطبيق */
window.onMappedKey = function (a) {
  var p = loadPrefsCached();
  if (a === 'voice') { if (window.onVoiceKey) window.onVoiceKey(); else location.href = 'index.html'; }
  else if (a === 'home') location.href = 'index.html';
  else if (a === 'music') playPreferred();
  else if (a === 'maps') openRole('maps');
  else if (a === 'navhome') { var h = p.arrive || {}; if (typeof h.lat === 'number') nat('navigateTo', h.lat, h.lng, h.place || 'البيت', p.mapsApp || ''); else toast('احفظ مكان البيت من الإعدادات أولاً'); }
  else if (a === 'next' || a === 'prev' || a === 'play' || a === 'pause') nat('mediaCmd', a);
  else if (a === 'quick') { if (window.openQuickPanel) window.openQuickPanel(); else location.href = 'index.html'; }
};
function openRole(role){
  var p = loadPrefs();
  var pkg = role === 'maps' ? p.mapsApp : p.musicApp;
  if (pkg && nat('launch', pkg)) return;
  // لم يُختر تطبيق: نجرّب المعروف المثبت، وإلا نفتح قائمة الاختيار
  var cands = KNOWN_APPS[role] || [];
  for (var i = 0; i < cands.length; i++) {
    if (nat('installed', cands[i])) {
      if (role === 'maps') p.mapsApp = cands[i]; else p.musicApp = cands[i];
      savePrefs(p);
      nat('launch', cands[i]); return;
    }
  }
  go('apps.html?pick=' + role);
}

/* ===== الصيانة ===== */
var MAINT_KEY = 'carlauncher.maint';
var DEFAULT_MAINT = [
  { id: 'oil',   name: 'تغيير الزيت',       km: 5000,  months: 6 },
  { id: 'tires', name: 'تدوير الإطارات',    km: 10000, months: 0 },
  { id: 'filter',name: 'فلتر الهواء',       km: 20000, months: 12 },
  { id: 'reg',   name: 'تجديد الاستمارة',   km: 0,     months: 0 },
  { id: 'ins',   name: 'تجديد التأمين',     km: 0,     months: 12 },
  { id: 'mvpi',  name: 'الفحص الدوري',      km: 0,     months: 12 },
  { id: 'lic',   name: 'رخصة القيادة',      km: 0,     months: 0 }
];
function loadMaint(){
  try {
    var r = localStorage.getItem(MAINT_KEY);
    if (r) {
      var l = JSON.parse(r);
      // بنود جديدة في التحديثات تُضاف للقائمة المحفوظة
      DEFAULT_MAINT.forEach(function (x) { if (!l.some(function (y) { return y.id === x.id; })) l.push(Object.assign({ lastDate: '', lastKm: null, dueDate: '' }, x)); });
      return l;
    }
  } catch (e) {}
  return DEFAULT_MAINT.map(function (x) { return Object.assign({ lastDate: '', lastKm: null, dueDate: '' }, x); });
}
function saveMaint(l){ try { localStorage.setItem(MAINT_KEY, JSON.stringify(l)); } catch (e) {} }
/* عداد السيارة = مسافة GPS الكلية + فرق يضبطه المستخدم مرة واحدة */
function carOdometer(){
  var p = loadPrefs(), t = natJSON('trip');
  if (p.odoOffset === null || p.odoOffset === undefined || !t) return null;
  return Math.round(t.odo + p.odoOffset);
}
function maintStatus(it){
  var odo = carOdometer(), out = { kmLeft: null, daysLeft: null };
  if (it.km && it.lastKm !== null && it.lastKm !== '' && odo !== null) out.kmLeft = (+it.lastKm + it.km) - odo;
  else if (it.km && typeof it.lastAppOdo === 'number') {
    // بدون ضبط عداد السيارة: نحسب المسافة من رحلات التطبيق منذ آخر مرة
    var tt = natJSON('trip'); if (tt && typeof tt.odo === 'number') { out.kmLeft = Math.round(it.km - (tt.odo - it.lastAppOdo)); out.byApp = true; }
  }
  var due = it.dueDate;
  if (!due && it.months && it.lastDate) {
    var d = new Date(it.lastDate); d.setMonth(d.getMonth() + it.months); due = d.toISOString().slice(0, 10);
  }
  if (!due && it.days && it.lastDate) {
    var d2 = new Date(it.lastDate); d2.setDate(d2.getDate() + +it.days); due = d2.toISOString().slice(0, 10);
  }
  if (due) out.daysLeft = Math.ceil((new Date(due + 'T00:00:00') - new Date()) / 86400000);
  // الوثائق (بدون مسافة) ننبّه قبل انتهائها بشهر
  out.due = (out.kmLeft !== null && out.kmLeft <= 500) || (out.daysLeft !== null && out.daysLeft <= (it.days ? Math.min(3, Math.ceil(it.days / 4)) : it.km ? 14 : 30));
  out.dueDate = due;
  return out;
}

/* ===== تذكيرات من التقويم الهجري ===== */
function hijriParts(d){
  try {
    var parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', timeZone: 'Asia/Riyadh' }).formatToParts(d);
    var o = {}; parts.forEach(function (x) { o[x.type] = parseInt(x.value, 10); });
    return o.day && o.month ? { d: o.day, m: o.month } : null;
  } catch (e) { return null; }
}
function daysUntilHijri(month, day, from){
  for (var i = 0; i < 400; i++) {
    var h = hijriParts(new Date(from.getTime() + i * 86400000));
    if (!h) return null;
    if (h.m === month && h.d === day) return i;
  }
  return null;
}
/* تذكيرات اليوم: الجمعة، صيام الإثنين والخميس، الأيام البيض، العد التنازلي لرمضان والعيدين */
function hijriReminders(d){
  d = d || new Date();
  var out = [], wd = new Date(d.getTime() + TZ * 3600000).getUTCDay(), h = hijriParts(d);
  var tomorrow = new Date(d.getTime() + 86400000), ht = hijriParts(tomorrow);
  var sr = Object.assign({}, DEFAULT_PREFS.sysRem, loadPrefs().sysRem || {});
  if (sr.friday && wd === 5) out.push('يوم الجمعة: سورة الكهف والإكثار من الصلاة على النبي ﷺ');
  if (sr.fasting && (wd === 0 || wd === 3)) out.push('غداً ' + (wd === 0 ? 'الإثنين' : 'الخميس') + ': يُستحب صيامه');
  if (sr.white && ht && ht.d >= 13 && ht.d <= 15 && ht.m !== 9) out.push('الأيام البيض (13 و14 و15): يُستحب صيامها');
  if (h) {
    var r = h.m === 9 ? null : daysUntilHijri(9, 1, d);
    if (sr.ramadan && h.m === 9) out.push('رمضان مبارك — اليوم ' + h.d + ' من رمضان');
    else if (sr.ramadan && r !== null && r <= 30) out.push('باقي ' + r + ' يوم على رمضان');
    var f = daysUntilHijri(10, 1, d); if (sr.eid && f !== null && f > 0 && f <= 10) out.push('باقي ' + f + ' أيام على عيد الفطر');
    var a = daysUntilHijri(12, 10, d); if (sr.eid && a !== null && a > 0 && a <= 10) out.push('باقي ' + a + ' أيام على عيد الأضحى');
    if (sr.dhulhijja && h.m === 12 && h.d === 9) out.push('اليوم يوم عرفة: يُستحب صيامه لغير الحاج');
    if (sr.dhulhijja && h.m === 12 && h.d >= 1 && h.d <= 8) out.push('العشر من ذي الحجة: أيام فاضلة');
  }
  return out;
}

/* ===== القفل برقم سري لصفحات الإعدادات ===== */
function pinHash(p){ var h = 5381; for (var i = 0; i < p.length; i++) h = ((h << 5) + h + p.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36); }
function pinUnlocked(){ try { return sessionStorage.getItem('carlauncher.unlocked') === '1'; } catch (e) { return false; } }
/* حماية إعدادات أندرويد: إن وُجد رقم سري يُطلب قبل فتح تطبيق الإعدادات (حتى لا يغيّر الركاب أو الأطفال شيئاً بالخطأ) */
function launchGuarded(pkg){
  var p = loadPrefs();
  if (p.pin && p.pinSys !== false && /^com\.android\.settings$|\.settings$|^com\.android\.tv\.settings$/.test(pkg || '')) { requirePin(function () { nat('launch', pkg); }); return; }
  nat('launch', pkg);
}
function requirePin(onOk){
  var p = loadPrefs();
  if (!p.pin || pinUnlocked()) { onOk(); return; }
  var st = document.getElementById('stage') || document.body;
  var ov = document.createElement('div');
  ov.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;z-index:95;background:rgba(5,10,25,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#fff';
  ov.innerHTML = '<div style="font-size:26px;font-weight:700">أدخل الرقم السري</div><div id="pinDots" style="font-size:40px;letter-spacing:14px;height:48px;direction:ltr">&nbsp;</div><div id="pinPad" style="display:grid;grid-template-columns:repeat(3,96px);gap:12px;direction:ltr"></div><a href="index.html" style="font-size:18px;color:#9FB0CC;margin-top:6px">رجوع للرئيسية</a>';
  st.appendChild(ov);
  var val = '', pad = ov.querySelector('#pinPad'), dots = ov.querySelector('#pinDots');
  ['1','2','3','4','5','6','7','8','9','⌫','0','✓'].forEach(function (k) {
    var b = document.createElement('button');
    b.textContent = k;
    b.style.cssText = 'height:76px;border-radius:20px;background:#13254a;border:1px solid #2b4a80;font-size:30px;color:#fff;font-family:inherit';
    b.onclick = function () {
      if (k === '⌫') val = val.slice(0, -1);
      else if (k === '✓') {
        if (pinHash(val) === p.pin) { try { sessionStorage.setItem('carlauncher.unlocked', '1'); } catch (e) {} ov.remove(); onOk(); return; }
        dots.textContent = 'خطأ'; val = ''; setTimeout(function () { dots.innerHTML = '&nbsp;'; }, 900); return;
      } else if (val.length < 8) val += k;
      dots.textContent = val ? val.replace(/./g, '•') : '\u00a0';
    };
    pad.appendChild(b);
  });
}

/* ===== النسخة الاحتياطية: كل مفاتيح الواجهة ===== */
function webBackupJSON(){
  var o = {};
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf('carlauncher.') === 0) o[k] = localStorage.getItem(k); } } catch (e) {}
  return JSON.stringify(o);
}
/* ما يُنقل بين الشاشات في «الواجهة والمظهر فقط» */
var UI_TRANSFER = ['cardGap', 'iconMode', 'iconDim', 'iconStyle', 'clockDial', 'topBar', 'layout', 'homes', 'dock', 'dockLabels', 'statusIcons', 'favApps', 'skin', 'theme', 'accent', 'restBg', 'autoNight', 'nightTheme', 'font', 'clockFont', 'duaFont',
  'brand', 'subBrands', 'brandText', 'brandSize', 'solid', 'restStyle', 'restShow', 'duaSec', 'h24', 'digits', 'remPlace', 'clockStyle', 'textScale', 'cardsLocked', 'hideEmpty', 'emptyAlt',
  'weatherFx', 'voiceName', 'voiceReply', 'customDuas', 'hiddenDuas', 'occasions'];
function applyPendingRestore(){
  var r = nat('pendingRestore');
  if (!r) return false;
  try {
    var o = JSON.parse(r);
    if (o.__scope === 'ui') {
      // نقل الواجهة والمظهر فقط من شاشة أخرى: نُبقي بيانات هذه الشاشة (ملاحظات، مصاريف، صيانة، مدينة...)
      var cur = loadPrefs(), src = {}; try { src = JSON.parse(o[PREFS_KEY] || '{}'); } catch (e) {}
      UI_TRANSFER.forEach(function (k) { if (src[k] !== undefined) cur[k] = src[k]; });
      localStorage.setItem(PREFS_KEY, JSON.stringify(cur));
      ['carlauncher.profiles', 'carlauncher.logo'].forEach(function (k) { if (o[k] !== undefined) localStorage.setItem(k, o[k]); });
      _imgs = null; _prefsCache = null;
      return true;
    }
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('carlauncher.') === 0) localStorage.removeItem(k); });
    Object.keys(o).forEach(function (k) { if (k.indexOf('carlauncher.') === 0) localStorage.setItem(k, o[k]); });
    _imgs = null;
    return true;
  } catch (e) { return false; }
}

/* ===== عند الرجوع للتطبيق ===== */
window.onResumeNative = function () { _imgs = null; if (window.onPageResume) window.onPageResume(); };

/* عند تحميل أي صفحة: إرسال الإعدادات والمواقيت للخدمة */
(function () {
  try { if (applyPendingRestore()) { location.reload(); return; } } catch (e) {}
  try { pushConfig(loadPrefs()); setCity(loadPrefs().city); pushPrayerSchedule(); } catch (e) {}
})();


/* ================================================================
   العرض: صيغة الوقت 12/24 والأرقام العربية أو الإنجليزية
   ================================================================ */
function clockStr(d, withSec){
  var p = loadPrefsCached(), h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
  var hh = p.h24 ? (h < 10 ? '0' : '') + h : String(h % 12 || 12);
  var out = hh + ':' + (m < 10 ? '0' : '') + m;
  if (withSec) out += ':' + (s < 10 ? '0' : '') + s;
  return out;
}
function ampm(d){ return loadPrefsCached().h24 ? '' : (d.getHours() < 12 ? 'ص' : 'م'); }
/* وقت الصلاة من دقائق اليوم */
function fmtMin(min){
  var p = loadPrefsCached(), h = Math.floor(min / 60) % 24, m = min % 60;
  if (p.h24) return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'ص' : 'م');
}
/* «بعد 50 د» أو «بعد 1 س 5 د» */
function fmtDiff(min){
  var h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return 'بعد ' + m + ' د';
  return 'بعد ' + h + ' س' + (m ? ' ' + m + ' د' : '');
}
var _prefsCache = null, _prefsAt = 0;
function loadPrefsCached(){
  if (!_prefsCache || Date.now() - _prefsAt > 3000) { _prefsCache = loadPrefs(); _prefsAt = Date.now(); }
  return _prefsCache;
}
/* تحويل الأرقام في الصفحة كلها إلى ٠١٢٣ عند اختيار الأرقام العربية */
var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function toArDigits(t){ return t.replace(/[0-9]/g, function (c) { return AR_DIGITS[+c]; }); }
function localizeDigits(root){
  if (loadPrefsCached().digits !== 'ar' || !root) return;
  var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
  while ((n = w.nextNode())) {
    var pe = n.parentNode;
    if (!pe || pe.closest && pe.closest('input,textarea,script,style,.latin')) continue;
    if (/[0-9]/.test(n.nodeValue)) n.nodeValue = toArDigits(n.nodeValue);
  }
}
(function () {
  if (typeof MutationObserver === 'undefined') return;
  // التحويل يتم داخل المراقب نفسه (قبل رسم الشاشة) وللعناصر المتغيرة فقط، فلا تظهر رعشة بين الأرقام
  function conv(n){
    if (n.nodeType === 3) {
      var pe = n.parentNode;
      if (pe && pe.closest && pe.closest('input,textarea,script,style,.latin')) return;
      if (/[0-9]/.test(n.nodeValue)) n.nodeValue = toArDigits(n.nodeValue);
    } else if (n.nodeType === 1) localizeDigits(n);
  }
  var mo = new MutationObserver(function (list) {
    if (loadPrefsCached().digits !== 'ar') return;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') conv(m.target);
      else for (var k = 0; k < m.addedNodes.length; k++) conv(m.addedNodes[k]);
    }
  });
  function start(){ if (document.body) { localizeDigits(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ================================================================
   وضع القيادة الآمن: صفحات الكتابة والإعدادات تُقفل أثناء الحركة
   الصفحة تعلن ذلك بـ <body data-nodrive="1">
   ================================================================ */
function currentSpeed(){ var t = natJSON('trip'); return t && t.gps ? t.speed : 0; }
function isDriving(){ return loadPrefsCached().safeMode && currentSpeed() > 10; }
(function () {
  function check(){
    if (!document.body || !document.body.getAttribute('data-nodrive')) return;
    var ov = document.getElementById('driveLock');
    if (isDriving()) {
      if (!ov) {
        ov = document.createElement('div'); ov.id = 'driveLock';
        ov.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;z-index:60;background:rgba(5,10,25,.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;color:#fff;text-align:center';
        ov.innerHTML = '<div style="font-size:34px;font-weight:700">هذه الصفحة تعمل والسيارة متوقفة</div><div style="font-size:20px;color:#9FB0CC">للسلامة أثناء القيادة. يمكنك إيقاف هذا من الإعدادات ▸ النظام.</div><a href="index.html" style="height:64px;padding:0 34px;border-radius:20px;background:#1F5FD1;display:flex;align-items:center;font-size:22px">الرئيسية</a>';
        (document.getElementById('stage') || document.body).appendChild(ov);
      }
    } else if (ov) ov.remove();
  }
  setInterval(check, 2000);
  document.addEventListener('DOMContentLoaded', check);
})();

/* ================================================================
   الملاحظات، التذكيرات الشخصية، محطات الراديو (تخزين محلي)
   ================================================================ */
function lsGet(k, def){ try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch (e) { return def; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
var NOTES_KEY = 'carlauncher.notes', REM_KEY = 'carlauncher.reminders';
function loadNotes(){ return lsGet(NOTES_KEY, []); }
/* نوع الملاحظة ولونها: يُستنتج من الكلمات، ويمكن تغييره */
var NOTE_CATS = { buy: ['مشتريات', '#7FB8FF'], car: ['السيارة', '#5AD1A0'], imp: ['مهم', '#F2C879'], gen: ['عامة', '#B9C3D6'] };
function noteCat(n){
  if (n.cat && NOTE_CATS[n.cat]) return n.cat;
  var t = n.text || '';
  if (/مهم|ضروري|موعد|لا تنس/.test(t)) return 'imp';
  if (/زيت|كفر|إطار|اطار|سيار|صيان|فحص|بنزين|وقود|غسيل|تأمين|استمار/.test(t)) return 'car';
  if (/اشتر|مشتريات|خبز|حليب|ماء|سوبر|بقال|قائمة|أغراض|اغراض/.test(t)) return 'buy';
  return 'gen';
}
/* المثبّتة أولاً ثم الأحدث */
function sortedNotes(l){ return (l || loadNotes()).slice().sort(function (a, b) { return (!!b.pin - !!a.pin) || (b.at - a.at); }); }
function noteLines(n){ return (n.text || '').split(/\n|،|,/).map(function (x) { return x.replace(/^\s*[-•*✓]\s*/, '').trim(); }).filter(Boolean); }
function saveNotes(l){ lsSet(NOTES_KEY, l); mirrorSave(); }
function loadRems(){ return lsGet(REM_KEY, []); }
function saveRems(l){ lsSet(REM_KEY, l); pushReminderAlarms(); mirrorSave(); }

/* معرّف آمن للإدراج داخل onclick (المعرّفات من uid() أحرف وأرقام فقط) */
function sid(x){ return String(x == null ? '' : x).replace(/[^A-Za-z0-9_-]/g, ''); }
/* تذكير قادم من الجوال: نأخذ الحقول المعروفة فقط، والمعرّف نولّده نحن (لا نسمح للجوال بتحديده) */
function cleanRemFromPhone(d){
  var r = { id: uid(), text: String(d.text).slice(0, 200), kind: ['once', 'daily', 'weekly', 'start'].indexOf(d.kind) >= 0 ? d.kind : 'once' };
  if (/^\d{1,2}:\d{2}$/.test(String(d.time || ''))) r.time = String(d.time);
  if (r.kind === 'once') r.date = /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) ? String(d.date) : todayStr();
  if (r.kind === 'weekly') r.wd = Math.min(6, Math.max(0, parseInt(d.wd, 10) || 0));
  return r;
}
/* ما يصل من الجوال يُحفظ هنا */
function processInbox(){
  var items = natJSON('inbox');
  if (!items || !items.length) return 0;
  var notes = loadNotes(), rems = loadRems();
  items.forEach(function (it) {
    var d = it.data || {};
    if (it.type === 'note' && d.text) notes.unshift({ id: uid(), text: String(d.text).slice(0, 4000), at: it.at || Date.now() });
    if (it.type === 'reminder' && d.text) rems.push(cleanRemFromPhone(d));
    if (it.type === 'expense' && +d.amount > 0) { var ex = lsGet(EXP_KEY, []); ex.push({ id: uid(), amount: +d.amount, cat: EXP_CATS[d.cat] ? d.cat : 'other', note: String(d.note || '').slice(0, 120), at: +d.at || it.at || Date.now() }); lsSet(EXP_KEY, ex); }
  });
  saveNotes(notes); saveRems(rems);
  return items.length;
}

/* ===== مصاريف السيارة ===== */
var EXP_KEY = 'carlauncher.expenses';
var EXP_CATS = { fuel: 'وقود', wash: 'غسيل', service: 'صيانة', parts: 'قطع', fine: 'مخالفة', ins: 'تأمين وتجديد', other: 'أخرى' };
/* الوقود صار جزءاً من المصاريف: التعبئة = مصروف «وقود» مع اللترات والعداد (اختياريان).
   نقل السجل القديم مرة واحدة */
function fuelFills(){ return lsGet(EXP_KEY, []).filter(function (e) { return e.cat === 'fuel' && e.liters > 0 && e.odo > 0; }).map(function (e) { return { liters: e.liters, odo: e.odo, full: e.full !== false, cost: e.amount, date: e.at }; }); }
(function migrateFuel(){
  try {
    var old = localStorage.getItem('carlauncher.fuel'); if (!old) return;
    var list = JSON.parse(old) || [], ex = lsGet(EXP_KEY, []);
    list.forEach(function (f) { if (!f || !f.liters) return; ex.push({ id: uid(), amount: +f.cost || 0, cat: 'fuel', note: f.liters + ' لتر', at: f.date || Date.now(), liters: f.liters, odo: f.odo, full: f.full !== false }); });
    lsSet(EXP_KEY, ex); localStorage.removeItem('carlauncher.fuel');
  } catch (e) {}
})();
var WD_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
function todayStr(d){ d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function atTime(day, time){ var p = (time || '09:00').split(':'); var d = new Date(day); d.setHours(+p[0], +p[1], 0, 0); return d; }
/* موعد التذكير القادم (للتذكيرات المرتبطة بوقت) */
function remNext(r, from){
  from = from || new Date();
  if (r.kind === 'once') return r.date ? atTime(r.date + 'T00:00:00', r.time) : null;
  if (r.kind === 'daily') { var t = atTime(todayStr(from) + 'T00:00:00', r.time); if (t < from) t.setDate(t.getDate() + 1); return t; }
  if (r.kind === 'weekly') {
    var w = atTime(todayStr(from) + 'T00:00:00', r.time);
    var add = ((+r.wd) - w.getDay() + 7) % 7; w.setDate(w.getDate() + add);
    if (w < from) w.setDate(w.getDate() + 7);
    return w;
  }
  return null;
}
/* التذكيرات الظاهرة الآن */
function activeReminders(){
  var now = new Date(), list = loadRems(), out = [], t = natJSON('trip'), boot = String(nat('bootId'));
  list.forEach(function (r) {
    if (r.done) return;
    if (r.snoozeUntil && Date.now() < r.snoozeUntil) return;
    if (r.kind === 'start') { if (r.doneBoot !== boot) out.push(r); return; }
    if (r.kind === 'place') {
      if (t && typeof t.lat === 'number' && r.lat) {
        var inside = distKm(t.lat, t.lng, r.lat, r.lng) * 1000 <= (r.radius || 300);
        if (inside && !r.dismissedInside) out.push(r);
      }
      return;
    }
    if (r.kind === 'once') { var a = remNext(r); if (a && now >= a) out.push(r); return; }
    // يومي/أسبوعي: يظهر من وقته حتى نهاية اليوم، إلا إذا أُغلق اليوم
    var start = remNext(r, new Date(now.getTime() - 86400000 + 1));
    if (start && now >= start && todayStr(start) === todayStr(now) && r.doneDay !== todayStr(now)) out.push(r);
  });
  return out;
}
/* تأجيل التذكير: يختفي ثم يرجع بعد المدة (وتنبّه الخدمة عند رجوعه) */
function snoozeReminder(id, min){
  var list = loadRems();
  list.forEach(function (r) { if (r.id === id) r.snoozeUntil = Date.now() + min * 60000; });
  saveRems(list);
}
function dismissReminder(id){
  var list = loadRems(), boot = String(nat('bootId'));
  list.forEach(function (r) {
    if (r.id !== id) return;
    delete r.snoozeUntil;
    if (r.kind === 'once') r.done = true;
    else if (r.kind === 'start') r.doneBoot = boot;
    else if (r.kind === 'place') r.dismissedInside = true;
    else r.doneDay = todayStr();
  });
  saveRems(list);
}
/* تذكيرات المكان: تعود بعد الخروج من المنطقة */
function updatePlaceReminders(){
  var t = natJSON('trip'); if (!t || typeof t.lat !== 'number') return;
  var list = loadRems(), changed = false;
  list.forEach(function (r) {
    if (r.kind !== 'place' || !r.lat || !r.dismissedInside) return;
    if (distKm(t.lat, t.lng, r.lat, r.lng) * 1000 > (r.radius || 300) * 1.5) { r.dismissedInside = false; changed = true; }
  });
  if (changed) lsSet(REM_KEY, list);
}
function remDesc(r){
  if (r.kind === 'once') return (r.date || '') + ' ' + fmtMin(timeToMin(r.time));
  if (r.kind === 'daily') return 'يومياً ' + fmtMin(timeToMin(r.time));
  if (r.kind === 'weekly') return 'كل ' + WD_NAMES[+r.wd] + ' ' + fmtMin(timeToMin(r.time));
  if (r.kind === 'start') return 'عند تشغيل السيارة';
  if (r.kind === 'place') return 'عند الوصول للمكان المحفوظ';
  return '';
}
function timeToMin(t){ var p = (t || '00:00').split(':'); return (+p[0]) * 60 + (+p[1]); }
/* إرسال التذكيرات المؤقتة للخدمة لتنبّه في الخلفية */
function pushReminderAlarms(){
  if (!HAS_NATIVE) return;
  var out = [], now = new Date();
  loadRems().forEach(function (r) {
    if (r.done || !(r.kind === 'once' || r.kind === 'daily' || r.kind === 'weekly')) return;
    var n = remNext(r, now);
    if (n && n - now < 2 * 86400000 && n >= now - 600000) out.push({ at: n.getTime(), title: r.text });
  });
  loadRems().forEach(function (r) { if (!r.done && r.snoozeUntil && r.snoozeUntil > now.getTime()) out.push({ at: r.snoozeUntil, title: r.text }); });
  // مؤقت الموقف: تنبيه قبل النهاية بعشر دقائق وعند النهاية
  var pk = 0; try { pk = +localStorage.getItem('parkUntil') || 0; } catch (e) {}
  if (pk > now.getTime()) {
    if (pk - 600000 > now.getTime()) out.push({ at: pk - 600000, title: 'باقي 10 دقائق على انتهاء وقت الموقف' });
    out.push({ at: pk, title: 'انتهى وقت الموقف' });
  }
  nat('setReminders', JSON.stringify(out));
}

/* ================================================================
   الطقس (اختياري، يحتاج إنترنت)
   ================================================================ */
var WMO = { 0: 'صافٍ', 1: 'صافٍ غالباً', 2: 'غائم جزئياً', 3: 'غائم', 45: 'ضباب', 48: 'ضباب', 51: 'رذاذ خفيف', 53: 'رذاذ', 55: 'رذاذ كثيف',
  61: 'مطر خفيف', 63: 'مطر', 65: 'مطر غزير', 71: 'ثلج خفيف', 73: 'ثلج', 75: 'ثلج كثيف', 80: 'زخات مطر', 81: 'زخات مطر', 82: 'زخات غزيرة',
  95: 'عاصفة رعدية', 96: 'عاصفة رعدية وبَرَد', 99: 'عاصفة رعدية وبَرَد' };
function weatherData(){ return natJSON('weather') || {}; }
function weatherRefreshIfStale(){
  if (!HAS_NATIVE || !loadPrefsCached().weatherOn) return;
  var w = weatherData(), now = Date.now();
  var t = natJSON('trip'), lat = t && typeof t.lat === 'number' ? t.lat : LAT, lng = t && typeof t.lng === 'number' ? t.lng : LNG;
  var moved = w.lat ? distKm(w.lat, w.lng, lat, lng) > 25 : true;
  if ((!w.at || now - w.at > 30 * 60000 || moved) && (!w.lastError || now - w.lastError > 5 * 60000)) nat('weatherRefresh', lat, lng);
}
function agoText(ms){
  var m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'الآن'; if (m < 60) return 'قبل ' + m + ' د';
  var h = Math.round(m / 60); if (h < 24) return 'قبل ' + h + ' س';
  return 'قبل ' + Math.round(h / 24) + ' يوم';
}


/* ================================================================
   الأدعية وورد اليوم (مشتركة بين الرئيسية والاستراحة)
   ================================================================ */
var BASE_DUAS = [
  'اللهم إني أسألك من فضلك ورحمتك، فإنه لا يملكها إلا أنت',
  'ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار',
  'سبحان الذي سخّر لنا هذا وما كنا له مقرنين، وإنا إلى ربنا لمنقلبون',
  'لا حول ولا قوة إلا بالله',
  'سبحان الله وبحمده، سبحان الله العظيم',
  'أستغفر الله وأتوب إليه',
  'اللهم صلِّ وسلم على نبينا محمد',
  'حسبي الله لا إله إلا هو عليه توكلت',
  'رب اغفر لي ولوالديّ',
  'لا إله إلا أنت سبحانك إني كنت من الظالمين'
];
function duaList(){
  var p = loadPrefsCached();
  var hidden = p.hiddenDuas || [];
  return BASE_DUAS.filter(function (d) { return hidden.indexOf(d) < 0; }).concat(p.customDuas || []);
}
var WIRD = [
  ['ألا بذكر الله تطمئن القلوب', 'الرعد: 28'],
  ['فاذكروني أذكركم واشكروا لي ولا تكفرون', 'البقرة: 152'],
  ['إن مع العسر يسرا', 'الشرح: 6'],
  ['ومن يتوكل على الله فهو حسبه', 'الطلاق: 3'],
  ['وقل رب زدني علما', 'طه: 114'],
  ['لا يكلف الله نفسا إلا وسعها', 'البقرة: 286'],
  ['واصبر فإن الله لا يضيع أجر المحسنين', 'هود: 115'],
  ['وهو معكم أين ما كنتم', 'الحديد: 4'],
  ['ادعوني أستجب لكم', 'غافر: 60'],
  ['وإذا سألك عبادي عني فإني قريب أجيب دعوة الداع إذا دعان', 'البقرة: 186'],
  ['ولا تيأسوا من روح الله', 'يوسف: 87'],
  ['إنما الأعمال بالنيات', 'متفق عليه'],
  ['الكلمة الطيبة صدقة', 'متفق عليه'],
  ['من كان يؤمن بالله واليوم الآخر فليقل خيرا أو ليصمت', 'متفق عليه'],
  ['كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن: سبحان الله وبحمده، سبحان الله العظيم', 'متفق عليه'],
  ['أحب الأعمال إلى الله أدومها وإن قل', 'متفق عليه'],
  ['لا يؤمن أحدكم حتى يحب لأخيه ما يحب لنفسه', 'متفق عليه'],
  ['المسلم من سلم المسلمون من لسانه ويده', 'متفق عليه'],
  ['يسروا ولا تعسروا، وبشروا ولا تنفروا', 'متفق عليه'],
  ['الدين النصيحة', 'رواه مسلم'],
  ['إن الله رفيق يحب الرفق في الأمر كله', 'متفق عليه']
];
/* ورد اليوم بصوت قارئ (عند الطلب فقط، يحتاج إنترنت وقت الاستماع). المصدر: alquran.cloud */
var SURA_NO = { 'البقرة': 2, 'هود': 11, 'يوسف': 12, 'الرعد': 13, 'طه': 20, 'غافر': 40, 'الحديد': 57, 'الطلاق': 65, 'الشرح': 94 };
var RECITERS = [['ar.alafasy', 'مشاري العفاسي'], ['ar.husary', 'محمود خليل الحصري'], ['ar.minshawi', 'محمد صديق المنشاوي'], ['ar.abdulbasitmurattal', 'عبد الباسط عبد الصمد'], ['ar.mahermuaiqly', 'ماهر المعيقلي'], ['ar.saoodshuraym', 'سعود الشريم']];
function wirdAyah(w){ var m = /^(.+?):\s*(\d+)$/.exec((w || todayWird())[1] || ''); return m && SURA_NO[m[1].trim()] ? SURA_NO[m[1].trim()] + ':' + m[2] : null; }
var _qAudio = null;
function quranStop(){ if (_qAudio) { try { _qAudio.pause(); _qAudio.removeAttribute('src'); _qAudio.load(); } catch (e) {} _qAudio = null; } }
function quranPlay(ref, onState){
  quranStop(); if (!ref) { if (onState) onState('none'); return; }
  var rc = loadPrefsCached().quranReciter || 'ar.alafasy', cb = onState || function () {};
  cb('loading');
  fetch('https://api.alquran.cloud/v1/ayah/' + ref + '/' + rc).then(function (r) { return r.json(); }).then(function (j) {
    var url = j && j.data && (j.data.audio || (j.data.audioSecondary || [])[0]); if (!url) throw 0;
    var a = new Audio(url); _qAudio = a; a.onended = function () { _qAudio = null; cb('done'); }; a.onerror = function () { cb('error'); };
    var p = a.play(); if (p && p.catch) p.catch(function () { cb('error'); }); cb('playing');
  }).catch(function () { cb('error'); });
}
function quranPlaying(){ return !!(_qAudio && !_qAudio.paused); }
function todayWird(){
  var d = new Date(), start = new Date(d.getFullYear(), 0, 0);
  return WIRD[Math.floor((d - start) / 86400000) % WIRD.length];
}
/* تصغير الخط حتى يتسع النص في سطر واحد، وإن طال جداً يتحرك ببطء */
function fitOneLine(el, maxPx, minPx){
  if (!el) return;
  el.classList.remove('marquee');
  el.style.whiteSpace = 'nowrap'; el.style.overflow = 'hidden';
  var inner = el.firstElementChild && el.firstElementChild.classList.contains('mq') ? el.firstElementChild : null;
  if (!inner) { inner = document.createElement('span'); inner.className = 'mq'; inner.textContent = el.textContent; el.textContent = ''; el.appendChild(inner); }
  inner.style.animation = 'none'; inner.style.display = 'inline-block'; inner.style.paddingLeft = '0';
  el.style.justifyContent = '';
  var fs = maxPx;
  el.style.fontSize = fs + 'px';
  while (inner.offsetWidth > el.clientWidth && fs > minPx) { fs -= 2; el.style.fontSize = fs + 'px'; }
  if (inner.offsetWidth > el.clientWidth) {
    el.style.justifyContent = 'flex-start';
    var dist = inner.offsetWidth - el.clientWidth + 40;
    inner.style.setProperty('--mq', dist + 'px');
    inner.style.animation = 'mq ' + Math.max(8, dist / 40) + 's linear infinite alternate';
  }
}


/* ================================================================
   الواجهة: البطاقات المتاحة والتصاميم الافتراضية
   ================================================================ */
var CARD_CATALOG = [
  ['clock', 'الساعة'], ['prayer', 'الصلاة القادمة'], ['times', 'مواقيت اليوم'], ['media', 'الموسيقى'],
  ['speed', 'عداد السرعة'], ['trip', 'الرحلة'], ['qibla', 'القبلة'], ['weather', 'الطقس'],
  ['apps', 'تطبيقاتي المفضلة'], ['notes', 'الملاحظات'], ['reminders', 'تذكيراتي'], ['sysrem', 'تذكيرات اليوم'],
  ['maint', 'الصيانة القادمة'], ['fuel', 'الوقود'], ['wird', 'ورد اليوم'], ['radio', 'الراديو (FM)'], ['parking', 'موقف السيارة'], ['ram', 'الذاكرة (RAM)'],
  ['nearby', 'أقرب مكان'], ['ramadan', 'رمضان'], ['khatma', 'وردي من القرآن'], ['wallet', 'وثائق السيارة'], ['expenses', 'مصاريف السيارة'], ['obd', 'بيانات السيارة (OBD)'], ['matches', 'المباريات']
];
if (LITE) CARD_CATALOG = CARD_CATALOG.filter(function (c) { return c[0] !== 'obd'; });
var LAYOUTS = [['classic', 'كلاسيكي'], ['grid', 'شبكة'], ['side', 'جانبي'], ['minimal', 'بسيط']];
function defaultHomes(p){
  return {
    classic: [[{ id: 'clock', size: 'l' }, { id: (p && p.midCard) || 'media', size: 'm' }, { id: 'prayer', size: 'm' }],
              [{ id: 'speed', size: 'm' }, { id: 'trip', size: 'm' }, { id: 'times', size: 'm' }]],
    grid:    [[{ id: 'clock', size: 'l' }, { id: 'prayer', size: 's' }, { id: 'media', size: 'm' }, { id: 'times', size: 'm' }],
              [{ id: 'speed', size: 's' }, { id: 'weather', size: 's' }, { id: 'qibla', size: 's' }, { id: 'notes', size: 'm' }, { id: 'sysrem', size: 'm' }]],
    side:    [[{ id: 'clock', size: 'm' }, { id: 'prayer', size: 'm' }, { id: 'media', size: 'm' }, { id: 'times', size: 'm' }]],
    minimal: [[{ id: 'prayer', size: 's' }, { id: 'media', size: 's' }, { id: 'weather', size: 's' }]]
  };
}
function getHomes(p){
  var d = defaultHomes(p), h = p.homes || {}, out = {};
  Object.keys(d).forEach(function (k) { out[k] = (h[k] && h[k].length) ? h[k] : d[k]; });
  return out;
}


/* ================================================================
   تخصيص البطاقات: أجزاء يمكن إخفاؤها، أشكال الساعة، حجم النص
   ================================================================ */
var CARD_PARTS = {
  clock: [['greg', 'التاريخ الميلادي'], ['hijri', 'التاريخ الهجري'], ['ampm', 'ص / م']].concat(LITE ? [['wx', 'الطقس']] : []),
  prayer: [['city', 'اسم المدينة'], ['img', 'الصورة'], ['count', 'العد التنازلي'], ['list', 'مواقيت اليوم']],
  times: [['city', 'اسم المدينة']],
  media: [['art', 'الغلاف'], ['prog', 'شريط التقدم'], ['app', 'اسم التطبيق']],
  weather: [['range', 'العظمى والصغرى'], ['ago', 'وقت التحديث']],
  speed: [['ticks', 'الأرقام حول العداد']],
  trip: [['time', 'مدة القيادة'], ['cost', 'تكلفة الوقود']],
  qibla: [['txt', 'الوصف']]
};
var CLOCK_STYLES = [['digital', 'رقمية'], ['thin', 'رقمية نحيفة'], ['capsule', 'كبسولة زجاجية'], ['led', 'أرقام LED'], ['analog', 'بعقارب'], ['lux', 'عقارب فاخرة'], ['dual', 'مع الصلاة القادمة']];
var CLOCK_DIALS = [['gold', 'أسود ذهبي'], ['silver', 'فضي'], ['green', 'أخضر'], ['blue', 'أزرق']];
if (LITE) CLOCK_STYLES = CLOCK_STYLES.filter(function (x) { return ['digital', 'thin', 'capsule', 'dual'].indexOf(x[0]) >= 0; });
var TEXT_SCALES = [[0.9, 'أصغر'], [1, 'عادي'], [1.15, 'كبير'], [1.3, 'كبير جداً']];
function partHidden(o, k){ return !!(o && o.hide && o.hide[k]); }
/* الوقت بالحروف: «العاشرة والنصف مساءً» (يُقرَّب لأقرب 5 دقائق) */
var HOUR_WORDS = ['الثانية عشرة', 'الواحدة', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة'];
/* رسالة قصيرة أسفل الشاشة مع زر اختياري */
function toast(msg, btn, fn, ms){
  var st = document.getElementById('stage') || document.body, old = document.getElementById('toast');
  if (old) old.remove();
  var t = document.createElement('div'); t.id = 'toast';
  t.style.cssText = 'position:absolute;left:50%;bottom:170px;transform:translateX(-50%);z-index:90;background:rgba(8,14,28,.94);border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:22px;padding:14px 22px;font-size:20px;display:flex;align-items:center;gap:16px;box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:900px';
  t.appendChild(document.createTextNode(msg));
  if (btn) { var b = document.createElement('button'); b.textContent = btn; b.style.cssText = 'height:46px;padding:0 18px;border-radius:14px;border:none;background:#2F7BFF;color:#fff;font:inherit;font-size:18px'; b.onclick = function () { t.remove(); fn(); }; t.appendChild(b); }
  st.appendChild(t);
  setTimeout(function () { if (t.parentNode) t.remove(); }, ms || 4500);
}

var LUX_DIALS = {
  gold:   { dial: ['#1b1b1d', '#050506'], bezel: ['#8a6a2a', '#f3d78e'], num: '#E7C77A', tick: '#E7C77A', hand: '#F1D48A', sec: '#E0B65C' },
  silver: { dial: ['#2a2c30', '#0d0e10'], bezel: ['#7d838b', '#eef1f4'], num: '#E6E9EE', tick: '#C9CED6', hand: '#F2F4F7', sec: '#D9B46A' },
  green:  { dial: ['#145a40', '#05241a'], bezel: ['#8a6a2a', '#f3d78e'], num: '#E7C77A', tick: '#E7C77A', hand: '#F1D48A', sec: '#E0B65C' },
  blue:   { dial: ['#1a4590', '#06142e'], bezel: ['#7d838b', '#eef1f4'], num: '#E6E9EE', tick: '#C9CED6', hand: '#F2F4F7', sec: '#D9B46A' }
};
var _luxN = 0;
/* قرص العقارب الفاخرة (يُستخدم في بطاقة الساعة وشاشة الاستراحة) */
function luxDialSvg(d, dial, style){
  var D = LUX_DIALS[dial] || LUX_DIALS.gold, uid = 'lx' + (_luxN++ % 4);
  var h = d.getHours() % 12, m = d.getMinutes(), sec = d.getSeconds();
  var ha = h * 30 + m * 0.5, ma = m * 6 + sec * 0.1, sa = sec * 6, ticks = '', nums = '';
  for (var i = 0; i < 60; i++) { if (i % 5 === 0) continue; ticks += '<line x1="100" y1="13" x2="100" y2="17" stroke="' + D.tick + '" stroke-opacity=".55" stroke-width="1" transform="rotate(' + i * 6 + ' 100 100)"/>'; }
  var AR = ['١٢', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠', '١١'];
  for (var k = 0; k < 12; k++) {
    var an = k * 30 * Math.PI / 180, x = 100 + Math.sin(an) * 70, y = 100 - Math.cos(an) * 70 + 7;
    nums += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" fill="' + D.num + '" font-size="' + (k % 3 === 0 ? 21 : 17) + '" font-weight="700" font-family="Tahoma,sans-serif">' + AR[k] + '</text>';
    nums += '<rect x="99" y="10" width="2" height="9" rx="1" fill="' + D.num + '" transform="rotate(' + k * 30 + ' 100 100)"/>';
  }
  var hand = function (a, len, w, col) { return '<path d="M' + (100 - w) + ' 104 L100 ' + (100 - len) + ' L' + (100 + w) + ' 104 Z" fill="' + col + '" transform="rotate(' + a + ' 100 100)"/>'; };
  return '<svg viewBox="0 0 200 200" style="' + (style || '') + ';max-width:100%" aria-label="' + clockStr(d) + '"><defs>' +
    '<radialGradient id="' + uid + 'd" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="' + D.dial[0] + '"/><stop offset="1" stop-color="' + D.dial[1] + '"/></radialGradient>' +
    '<linearGradient id="' + uid + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + D.bezel[0] + '"/><stop offset=".5" stop-color="' + D.bezel[1] + '"/><stop offset="1" stop-color="' + D.bezel[0] + '"/></linearGradient></defs>' +
    '<circle cx="100" cy="100" r="98" fill="url(#' + uid + 'b)"/><circle cx="100" cy="100" r="91" fill="url(#' + uid + 'd)"/>' + ticks + nums +
    hand(ha, 46, 4.2, D.hand) + hand(ma, 70, 3.2, D.hand) + '<line x1="100" y1="118" x2="100" y2="22" stroke="' + D.sec + '" stroke-width="1.2" transform="rotate(' + sa + ' 100 100)"/>' +
    '<circle cx="100" cy="100" r="5" fill="' + D.sec + '"/><circle cx="100" cy="100" r="2" fill="' + D.dial[1] + '"/></svg>';
}

/* ================================================================
   المباريات (البيانات من الخدمة)
   ================================================================ */
var MATCH_LEAGUES = [['ksa.1', 'دوري روشن'], ['ksa.kings.cup', 'كأس الملك'], ['afc.champions', 'نخبة آسيا'], ['fifa.worldq.afc', 'تصفيات كأس العالم'],
  ['afc.asian.cup', 'كأس آسيا'], ['fifa.world', 'كأس العالم'], ['uefa.champions', 'أبطال أوروبا'], ['eng.1', 'الدوري الإنجليزي'], ['esp.1', 'الدوري الإسباني']];
function leagueName(k){ var l = MATCH_LEAGUES.filter(function (x) { return x[0] === k; })[0]; return l ? l[1] : k; }
function matchesData(){
  var st = {}; try { st = JSON.parse(nat('matchesState') || '{}'); } catch (e) {}
  var cfg = {}; try { cfg = JSON.parse(nat('matchesConfig') || '{}'); } catch (e) {}
  var evs = st.events || [], now = Date.now(), live = null, next = null, last = null;
  evs.forEach(function (e) {
    if (e.state === 'in' && !live) live = e;
    else if (e.state === 'pre' && e.date > now - 3 * 3600000 && !next) next = e;
    else if (e.state === 'post') last = e;
  });
  return { cfg: cfg, st: st, live: live, next: next, last: last, events: evs };
}
function matchWhen(t){
  var d = new Date(t), now = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  var hm = fmt({ hour: 'numeric', minute: '2-digit' }, 'ar-u-nu-latn', d);
  return (days === 0 ? 'الليلة ' : days === 1 ? 'غداً ' : days > 1 && days < 7 ? WD_NAMES[d.getDay()] + ' ' : fmt({ day: 'numeric', month: 'short' }, 'ar-u-nu-latn', d) + ' ') + hm;
}
function matchResult(e, ids){
  var h = +e.home.score || 0, a = +e.away.score || 0, mineH = ids.indexOf(e.home.id) >= 0;
  if (h === a) return ['تعادل', '#F2C879'];
  return (h > a) === mineH ? ['فوز', '#5AD1A0'] : ['خسارة', '#FF8A80'];
}

/* ================================================================
   التنبيه الزجاجي: تذكير، ملاحظة، مباراة، صلاة، قيادة.
   o = { type, title, sub, buttons: [[نص, دالة]], sticky, ms, page }
   المكان حسب الإعدادات (عام أو لكل نوع)، والشاشات الضعيفة بدون ضبابية.
   ================================================================ */
var ALERT_STYLE = { rem: ['#F2C879', '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'],
  note: ['#7FB8FF', '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="M9 13h6M9 17h4"/>'],
  match: ['#5AD1A0', '<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 5h-5L8 10z"/>'],
  prayer: ['#C9B6FF', '<path d="M12 3c2 2 4 3.5 4 6a4 4 0 0 1-8 0c0-2.5 2-4 4-6z"/><path d="M4 21V13h16v8M9 21v-4a3 3 0 0 1 6 0v4"/>'],
  drive: ['#FF9E80', '<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2"/><circle cx="8" cy="14" r=".8"/><circle cx="16" cy="14" r=".8"/>'] };
var ALERT_POS = { tc: 'أعلى الوسط', tl: 'أعلى الزاوية', bc: 'أسفل فوق الشريط', cl: 'بجوار الساعة' };
function alertPosFor(type, p){ p = p || loadPrefsCached(); return (p.alertPosT || {})[type] || p.alertPos || 'tc'; }
function glassAlert(o){
  var st = document.getElementById('stage') || document.body, p = loadPrefsCached();
  var pos = o.pos || alertPosFor(o.type, p), sty = ALERT_STYLE[o.type] || ALERT_STYLE.note;
  // أكثر من تنبيه في نفس المكان: تتراص فوق بعض (حد أقصى 3)
  var same = [].slice.call(document.querySelectorAll('.galert[data-pos="' + pos + '"]:not(.out)'));
  if (same.length >= 3) { same[0].remove(); same.shift(); }
  var lite = LITE || p.perf === 'on' || document.body.classList.contains('perf');
  var a = document.createElement('div'); a.className = 'galert gp-' + pos + (lite ? ' nb' : ''); a.dataset.pos = pos; a.setAttribute('role', 'alert');
  a.innerHTML = '<span class="gi" style="background:' + sty[0] + '33;color:' + sty[0] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + sty[1] + '</svg></span><span class="gt"><b></b><small></small></span>';
  a.querySelector('b').textContent = o.title || ''; a.querySelector('small').textContent = o.sub || '';
  if (!o.sub) a.querySelector('small').remove();
  function close(){ if (!a.parentNode) return; a.classList.add('out'); setTimeout(function () { a.remove(); }, 260); }
  (o.buttons || [['تم', null]]).forEach(function (bt) {
    var b = document.createElement('button'); b.textContent = bt[0];
    b.onclick = function (e) { e.stopPropagation(); close(); if (bt[1]) bt[1](); };
    a.appendChild(b);
  });
  if (o.page) a.onclick = function () { close(); if (window.openPage) openPage(o.page); else location.href = o.page; };
  st.appendChild(a);
  var off = 0; same.forEach(function (x) { off += x.offsetHeight + 10; });
  if (off) { if (pos === 'bc') a.style.bottom = (150 + off) + 'px'; else a.style.top = ((pos === 'cl' ? 14 : 86) + off) + 'px'; }
  if (pos === 'cl') {
    // بجوار الساعة العلوية تماماً، دون تغطية الشريط الأوسط
    var ck = document.getElementById('clockTop'), sr = st.getBoundingClientRect(), sc = sr.width / (st.offsetWidth || 1280);
    if (ck) { var r = ck.getBoundingClientRect(); a.style.left = Math.round((r.right - sr.left) / sc + 14) + 'px'; }
    var bn = document.getElementById('banner');
    if (bn && bn.offsetWidth && !off) { var br = bn.getBoundingClientRect(); a.style.maxWidth = Math.max(320, Math.round((br.left - sr.left) / sc - parseInt(a.style.left || 300) - 10)) + 'px'; }
  }
  requestAnimationFrame(function () { a.classList.add('in'); });
  var ms = o.ms || (Math.max(3, +p.alertSec || 6) * 1000 + (o.sticky ? 6000 : 0));
  setTimeout(close, ms);
  return a;
}

/* ===== التنبيهات الزجاجية ===== */
/* التذكير عند وقته: مرة لكل موعد، مع التأجيل. الشريحة بجوار الساعة تبقى حتى «تم» */
var _remShown = null;
function remAlerts(){
  if (!_remShown) _remShown = lsGet('carlauncher.remShown', {});
  var a = activeReminders(), day = todayStr(), changed = false;
  a.forEach(function (r) {
    var k = r.id + ':' + (r.kind === 'once' ? (r.snoozeUntil || 0) : day + (r.snoozeUntil || ''));
    if (_remShown[k]) return;
    _remShown[k] = Date.now(); changed = true;
    glassAlert({ type: 'rem', title: r.text, sub: 'تذكير' + (r.kind === 'place' ? ' عند المكان' : ''), sticky: true,
      buttons: [['10 د', function () { snoozeReminder(r.id, 10); if (window.renderRemChip) renderRemChip(); }], ['ساعة', function () { snoozeReminder(r.id, 60); if (window.renderRemChip) renderRemChip(); }], ['تم', function () { dismissReminder(r.id); if (window.renderRemChip) renderRemChip(); if (window.tick) tick(); }]] });
    if (prefs.alertSpeak && nat('voiceEnabled')) nat('speak', 'تذكير: ' + r.text);
  });
  if (changed) {
    var cut = Date.now() - 3 * 86400000; Object.keys(_remShown).forEach(function (k) { if (_remShown[k] < cut) delete _remShown[k]; });
    lsSet('carlauncher.remShown', _remShown);
  }
}
/* ما وصل من الخدمة: صلاة، مباريات، قيادة، أو تأجيل/إنهاء تذكير من فوق الخرائط */
function nativeAlerts(){
  if (!HAS_NATIVE) return;
  var list = []; try { list = JSON.parse(nat('alertsTake') || '[]'); } catch (e) {}
  list.forEach(function (o) {
    if (o.type === 'rem') {
      if (!o.done && !o.snooze) return; // التذكيرات تعرضها الواجهة بنفسها
      var txt = o.sub || o.title, rr = loadRems().filter(function (r) { return r.text === txt && !r.done; })[0];
      if (rr) { if (o.done) dismissReminder(rr.id); else { var l = loadRems(); l.forEach(function (r) { if (r.id === rr.id) r.snoozeUntil = o.snooze; }); saveRems(l); } if (window.renderRemChip) renderRemChip(); }
      return;
    }
    glassAlert({ type: o.type, title: o.title, sub: o.sub, page: o.page && o.page !== 'index.html' ? o.page : '' });
    if (o.type === 'match' && window.tick) tick();
  });
}

/* ===== التخطيطات المحفوظة (سفر، مدينة، ليل، أو لكل سائق) ===== */
var PROFILE_KEY = 'carlauncher.profiles';
var PROFILE_FIELDS = ['layout', 'homes', 'dock', 'dockLabels', 'skin', 'theme', 'accent', 'clockStyle', 'textScale', 'font', 'clockFont', 'duaFont', 'statusIcons', 'favApps', 'weatherFx', 'hideEmpty', 'emptyAlt', 'restStyle'];
function loadProfiles(){ return lsGet(PROFILE_KEY, []); }
function saveProfiles(l){ lsSet(PROFILE_KEY, l); }
function snapshotProfile(p){ var o = {}; PROFILE_FIELDS.forEach(function (k) { if (p[k] !== undefined) o[k] = JSON.parse(JSON.stringify(p[k])); }); return o; }
function applyProfile(id){
  var pr = loadProfiles().filter(function (x) { return x.id === id; })[0]; if (!pr) return false;
  var p = loadPrefs();
  Object.keys(pr.data || {}).forEach(function (k) { if (PROFILE_FIELDS.indexOf(k) >= 0) p[k] = pr.data[k]; });
  p.activeProfile = id; savePrefs(p); _prefsCache = null;
  return pr;
}


/* ===== تكلفة الوقود ===== */
/* استهلاك السيارة كم/لتر: من سجل الوقود (تعبئتان كاملتان على الأقل)، وإلا الرقم المدخل يدوياً */
function kmPerLiter(){
  var c = fuelStats();
  var km = c.km, L = c.L;
  if (L > 0 && km / L > 3 && km / L < 40) return { v: km / L, src: 'log' };
  var p = loadPrefsCached();
  return { v: +p.kmpl || 12, src: p.kmpl ? 'manual' : 'default' };
}
/* الاستهلاك بين تعبئتين كاملتين */
function fuelStats(){
  var items = fuelFills().sort(function (a, b) { return a.odo - b.odo; });
  var last = null, lit = 0, km = 0, L = 0;
  items.forEach(function (it) { if (last) lit += it.liters; if (it.full) { if (last && it.odo > last.odo && lit > 0) { km += it.odo - last.odo; L += lit; } last = it; lit = 0; } });
  return { n: items.length, km: km, L: L, kml: L > 0 ? km / L : null };
}
function fuelCost(km){ var p = loadPrefsCached(), k = kmPerLiter().v; return km / k * (+p.fuelPrice || 2.33); }
function sar(v){ return (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en')) + ' ر.س'; }

/* ===== وضع الضيف: يخفي البيانات الخاصة ويقفل الإعدادات ===== */
var GUEST_CARDS = { notes: 1, reminders: 1, expenses: 1, wallet: 1 };
var GUEST_PAGES = ['settings.html', 'notes.html', 'reminders.html', 'expenses.html', 'log.html', 'parking.html', 'upload.html', 'maintenance.html', 'features.html', 'check.html', 'wizard.html', 'apps.html'];
function guestOn(){ return !!loadPrefsCached().guest; }
function setGuest(on){
  var p = loadPrefs(); p.guest = !!on; savePrefs(p); _prefsCache = null;
  if (on) { try { sessionStorage.removeItem('carlauncher.unlocked'); } catch (e) {} }
}
function exitGuest(cb){ requirePin(function () { setGuest(false); if (cb) cb(); }); }
(function () {
  var page = location.pathname.split('/').pop();
  if (GUEST_PAGES.indexOf(page) < 0) return;
  function lock(){
    if (!guestOn()) return;
    var st = document.getElementById('stage') || document.body;
    var ov = document.createElement('div');
    ov.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;z-index:60;background:rgba(5,10,25,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;color:#fff;text-align:center';
    ov.innerHTML = '<div style="font-size:34px;font-weight:700">وضع الضيف مفعّل</div><div style="font-size:20px;color:#9FB0CC">هذه الصفحة مخفية حتى يُنهى وضع الضيف.</div>';
    var r = document.createElement('div'); r.style.cssText = 'display:flex;gap:14px';
    var b1 = document.createElement('button'); b1.textContent = 'إنهاء وضع الضيف'; b1.style.cssText = 'height:60px;padding:0 26px;border-radius:18px;border:1px solid #6FA8FF;background:#1F5FD1;color:#fff;font:inherit;font-size:20px';
    b1.onclick = function () { exitGuest(function () { ov.remove(); location.reload(); }); };
    var b2 = document.createElement('button'); b2.textContent = 'الرئيسية'; b2.style.cssText = 'height:60px;padding:0 26px;border-radius:18px;border:1px solid #2b4a80;background:#13254a;color:#fff;font:inherit;font-size:20px';
    b2.onclick = function () { goHome(); };
    r.appendChild(b1); r.appendChild(b2); ov.appendChild(r); st.appendChild(ov);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lock); else setTimeout(lock, 0);
})();

/* ===== مواقيت الإحرام (إحداثيات تقريبية لمساجد المواقيت) ===== */
var MIQATS = [
  { n: 'ذو الحليفة (أبيار علي)', lat: 24.4136, lng: 39.5431 },
  { n: 'الجحفة', lat: 22.7140, lng: 39.1450 },
  { n: 'قرن المنازل (السيل الكبير)', lat: 21.6305, lng: 40.4265 },
  { n: 'وادي مَحرم', lat: 21.3750, lng: 40.2850 },
  { n: 'يلملم (السعدية)', lat: 20.5290, lng: 39.8740 },
  { n: 'ذات عرق', lat: 21.9300, lng: 40.4300 }
];
var MAKKAH = { lat: 21.4225, lng: 39.8262 };

/* ===== الذاكرة ===== */
function gb(b){ return (b / 1073741824).toFixed(1); }
function memText(){
  var m = natJSON('memInfo'); if (!m || !m.total) return null;
  var used = m.total - m.avail;
  return { pct: Math.round(used / m.total * 100), used: gb(used), total: gb(m.total), avail: gb(m.avail), low: m.low };
}

/* ===== وضع الأداء ===== */
var _memKills = null;
/* التهدئة التلقائية: حرارة الجهاز أو توفير الطاقة أو ذاكرة منخفضة تُخفف الحركة مؤقتاً، وتعود وحدها */
var _calm = null, _calmAt = 0;
function calmNow(){
  if (!HAS_NATIVE) return false;
  if (_calm === null || Date.now() - _calmAt > 60000) {
    _calmAt = Date.now();
    var c = natJSON('calmHint') || {};
    _calm = !!(c.ps || c.low || (c.thermal >= 2));
  }
  return _calm;
}
function perfOn(p){
  if (LITE) return true;
  p = p || loadPrefsCached();
  if (p.perf === 'on') return true;
  if (p.perf !== 'auto') return false;
  if (p.perfDetected && p.perfDetected.on) return true;
  // إذا أغلق النظام محرك الصفحات لنقص الذاكرة خلال آخر 3 أيام، نخفف الواجهة تلقائياً
  if (_memKills === null) _memKills = HAS_NATIVE ? (nat('memKills') || 0) : 0;
  if (p.autoCalm !== false && calmNow()) return true;
  return _memKills > 0;
}
/* قياس سرعة الرسم (إطارات في الثانية) */
function measureFps(ms, cb){
  var n = 0, t0 = 0;
  function f(t){ if (!t0) t0 = t; n++; if (t - t0 < ms) requestAnimationFrame(f); else cb(Math.round(n * 1000 / (t - t0))); }
  requestAnimationFrame(f);
}
/* أول تشغيل: نقيس الشاشة ونقرر وضع الأداء تلقائياً */
function autoDetectPerf(){
  var p = loadPrefs();
  if (p.perf !== 'auto' || (p.perfDetected && p.perfDetected.v === 1)) return;
  setTimeout(function () {
    measureFps(3000, function (fps) {
      var m = natJSON('memInfo'), ram = m && m.total ? m.total / 1073741824 : 4;
      var q = loadPrefs(); q.perfDetected = { v: 1, fps: fps, ram: Math.round(ram * 10) / 10, on: fps < 45 || ram < 2.6, at: Date.now() };
      savePrefs(q); _prefsCache = null;
      document.body.classList.toggle('perf', perfOn(q));
    });
  }, 4000);
}

/* صورة مصغّرة للخلفيات المدمجة (أخف على الذاكرة في الإعدادات) */
function thumb(p){ return /^(bg|skins)\//.test(p) ? 'thumbs/' + p.replace(/\//g, '_') : p; }
