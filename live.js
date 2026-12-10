/* Amgad Library 4.16 — غرفة اللايف: أورب متحرك، موجة صوت حية، ترجمة عربية، حالات واضحة */
import { AL, $, esc, render, save, toast, speak, stopSpeak, listen, micOn, micOff, micMute, micUnmute, micPump, ICON } from './core.js';
import { answer, answerEx } from './ai.js';

AL.live = AL.live || { on: false, listening: false, turns: [], state: 'idle' };

const STATE_AR = {
  idle: 'جاهز… اضغط ابدأ',
  ready: 'دوس على المايك تتكلم',
  listening: 'بيسمعك… اتكلم براحتك',
  thinking: 'بيفكر…',
  speaking: 'بيتكلم…',
  busy: 'المايك مشغول… هستنى شوية',
  heard: 'مسمعتش… قول تاني',
  denied: 'محتاج إذن المايك',
  muted: 'المايك مقفول — دوس على المايك ترجع تتكلم',
};

/* بعد كل سؤال المايك بيقفل لوحده، وده اللي بيتقال على الشاشة */
window.setLiveIdle = () => {
  try { setLiveState('ready'); } catch (e) {}
};

/* حالة المكالمة: وقت، وعدد الأدوار، وهل الصوت بيتكلم */
AL.live.startedAt = AL.live.startedAt || 0;
AL.live.timer = AL.live.timer || 0;

let raf = 0;
let lvl = 0;
let reveal = 0;

export function setLiveState(s) {
  const was = AL.live.state;
  AL.live.state = s;
  const pill = document.getElementById('liveState');
  if (pill) { pill.textContent = STATE_AR[s] || ''; pill.setAttribute('data-s', s); }
  const orb = document.getElementById('orb');
  if (orb) {
    orb.setAttribute('data-s', s);
    orb.setAttribute('aria-label', STATE_AR[s] || '');
  }
  const wrap = document.getElementById('livewrap');
  if (wrap) wrap.setAttribute('data-s', s);
  if (was !== s && AL.N && AL.N.vibrate) { try { AL.N.vibrate(s === 'listening' ? 12 : 20); } catch (e) {} }
  const mb = document.querySelector('.micbig');
  if (mb) {
    mb.classList.toggle('rec', s === 'listening');
    mb.setAttribute('aria-pressed', s === 'listening' ? 'true' : 'false');
    mb.setAttribute('aria-label', s === 'listening' ? 'بيسمعك دلوقتي' : 'اتكلم');
  }
}

function tickTimer() {
  const el = document.getElementById('callTimer');
  if (!el) return;
  const sec = AL.live.startedAt ? Math.max(0, Math.floor((Date.now() - AL.live.startedAt) / 1000)) : 0;
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  el.textContent = m + ':' + (r < 10 ? '0' + r : r);
}

function startTimer() {
  stopTimer();
  AL.live.startedAt = Date.now();
  tickTimer();
  AL.live.timer = setInterval(tickTimer, 1000);
}

function stopTimer() {
  if (AL.live.timer) { clearInterval(AL.live.timer); AL.live.timer = 0; }
}

function level() {
  const s = AL.live.state;
  const r = Math.random();
  if (s === 'listening') return 0.35 + r * 0.45;
  if (s === 'speaking') return 0.45 + Math.sin(Date.now() / 90) * 0.25 + r * 0.15;
  if (s === 'thinking') return 0.12 + r * 0.1;
  return 0.06 + r * 0.05;
}

function draw() {
  raf = requestAnimationFrame(draw);
  const c = document.getElementById('wave');
  if (!c) { cancelAnimationFrame(raf); raf = 0; return; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth || 320, h = c.clientHeight || 88;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const target = level();
  lvl = lvl + (target - lvl) * 0.25;
  const bars = Math.max(18, Math.floor(w / 9));
  const bw = w / bars;
  const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#12c2a0';
  for (let i = 0; i < bars; i++) {
    const t = i / (bars - 1);
    const env = Math.sin(Math.PI * t);
    const wob = 0.55 + 0.45 * Math.sin(Date.now() / 220 + i * 0.7);
    const bh = Math.max(4, env * wob * lvl * (h - 12) + 3);
    const x = w - (i * bw + bw * 0.5) - bw * 0.25;
    const r = Math.min(bw * 0.3, 4);
    ctx.fillStyle = brand;
    ctx.globalAlpha = 0.35 + env * 0.65;
    ctx.beginPath();
    const y = h / 2 - bh / 2;
    const bwid = Math.max(2, bw * 0.5);
    if (ctx.roundRect) ctx.roundRect(x, y, bwid, bh, r); else ctx.rect(x, y, bwid, bh);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function startLoop() {
  if (raf) cancelAnimationFrame(raf);
  raf = requestAnimationFrame(draw);
}

function captions() {
  const box = document.getElementById('liveCap');
  if (!box) return;
  const last = AL.live.turns.slice(-1)[0];
  const me = AL.live.turns.filter((t) => t.who === 'me').slice(-1)[0];
  box.innerHTML =
    (me ? `<div class="cap me">${esc(me.text)}</div>` : '') +
    (last && last.who === 'bot' ? `<div class="cap bot" id="capBot">${esc(last.text)}</div>` : '') ||
    (AL.live.on ? '' : '<div class="cap hint">اتكلم وأنا هكتب اللي بتقوله هنا، وأرد عليك بصوت.</div>');
}

export function stopReveal() { try { clearInterval(reveal); } catch (e) {} }

function revealWords(text) {
  const el = document.getElementById('capBot');
  if (!el) return;
  const words = String(text).split(/\s+/);
  clearInterval(reveal);
  let i = 0;
  el.textContent = '';
  reveal = setInterval(() => {
    i += 1;
    if (i >= words.length) { el.textContent = words.join(' '); clearInterval(reveal); return; }
    el.textContent = words.slice(0, i).join(' ');
  }, 110);
}

AL.live = AL.live || {};
AL.live.stopReveal = stopReveal;

AL.screens.live = () => {
  const on = AL.live.on;
  const muted = !!(AL.mic && AL.mic.muted);
  const st = on ? AL.live.state : 'idle';
  return `<div class="section-title"><i class="bar"></i>غرفة اللايف</div>
  <div class="live" id="livewrap" data-s="${st}">
    ${on ? `<div class="callhead"><span class="livebadge">مكالمة</span><span class="callname">أمجد AI</span><span class="calltimer" id="callTimer" aria-label="مدة المكالمة">0:00</span></div>` : ''}
    <div class="orbwrap">
      <div class="orb" id="orb" data-s="${st}" role="img" aria-label="${STATE_AR[st]}"><i class="orbglow" aria-hidden="true"></i><span></span></div>
      <canvas id="wave" aria-hidden="true"></canvas>
    </div>
    <div class="pillstate" id="liveState" data-s="${st}" role="status" aria-live="off">${STATE_AR[st]}</div>
    ${on ? '<button class="btn soft sm" data-act="live:stopvoice" aria-label="وقّف الصوت دلوقتي واتكلم">وقّف الصوت</button>' : ''}
  </div>
  <div class="liveask">
    <input id="liveIn" type="text" placeholder="أو اكتب سؤالك هنا…" aria-label="سؤالك في غرفة اللايف" enterkeyhint="send" />
    <button class="btn" data-act="live:type" aria-label="ابعت السؤال">ابعت</button>
  </div>
  <p class="muted tiny">${on ? 'المكالمة شغالة. الكلام اللي بتقوله بيتكتب هنا، وأنا برد بصوت.' : 'بيرد بالصوت على طول من غير ما تلمس حاجة. ولو المايك مش متاح، اكتب هنا.'}</p>
  <div class="caps" id="liveCap" role="log" aria-live="polite"></div>
  <p class="muted tiny" id="partial"></p>
  ${on ? `<div class="callbar">
    <button class="callmic ${muted ? 'off' : ''}" data-act="live:mute" aria-pressed="${muted ? 'false' : 'true'}" aria-label="${AL.speakingNow ? 'اقطع الكلام واتكلم' : (muted ? 'شغّل المايك' : 'اكتم المايك')}">${ICON.mic}</button>
    <button class="callend" data-act="live:toggle" aria-label="اقفل المكالمة الصوتية">${ICON.phone}</button>
  </div>`
  : `<div class="callbar"><button class="callmic start" data-act="live:toggle" aria-label="ابدأ المكالمة الصوتية">${ICON.mic}</button></div>`}
  ${on ? '<div style="height:112px" aria-hidden="true"></div>' : ''}`;
};

AL.after = AL.after || {};
AL.after.live = () => { startLoop(); captions(); if (AL.live.on) { if (!AL.live.timer) startTimer(); tickTimer(); } };

AL.acts['live:toggle'] = () => {
  if (AL.live.on) { liveStop(); return; }
  AL.live.on = true;
  AL.live.turns = [];
  AL.live.state = 'idle';
  AL.live.retries = 0;
  render();
  startTimer();
  try { if (AL.N && AL.N.keepAwake) AL.N.keepAwake(true); } catch (e) {}
  setLiveState('speaking');
  AL.mic.onError = (m, code) => liveFail(m, code);
  micOn((t) => liveTurn(t));
  speak('أهلاً بيك. أنا معاك، اسأل براحتك.', {});
};

/* المايك بتاعه هو: بيكتمه ويرجّعه بنفسه */
AL.acts['live:mute'] = () => {
  if (!AL.live.on) return;
  /* لو التطبيق بيتكلم دلوقتي: الدوسة بتقطع الكلام وتفتح المايك على طول */
  if (AL.speakingNow) {
    stopSpeak();
    AL.afterSpeak = null;
    if (AL.mic.muted) micUnmute();
    AL.mic.hold = false;
    setLiveState('listening');
    toast('وقفت الكلام. اتكلم براحتك.');
    micPump(true);
    render();
    return;
  }
  if (AL.mic.muted) {
    micUnmute();
    setLiveState('listening');
    toast('المايك رجع شغال');
  } else {
    micMute();
    setLiveState('muted');
    toast('المايك مقفول. دوس على المايك ترجع تتكلم.');
  }
  render();
};

AL.acts['live:again'] = () => { if (AL.live.on) { micUnmute(); setLiveState('listening'); } };
AL.acts['live:barge'] = () => {
  if (!AL.live.on) return;
  stopSpeak();
  AL.mic.hold = false;
  speak('اتفضل، سامعك.');
};

AL.acts['live:type'] = () => {
  const el = document.getElementById('liveIn');
  const t = el ? el.value.trim() : '';
  if (!t) { toast('اكتب سؤالك الأول'); return; }
  if (el) el.value = '';
  /* لو كتب وهو مش في مكالمة، بنبدأ المكالمة كاملة (مايك + مؤقت) مش نص مكالمة */
  if (!AL.live.on) {
    AL.live.on = true;
    AL.live.turns = [];
    AL.live.state = 'idle';
    AL.live.retries = 0;
    render();
    startTimer();
    try { if (AL.N && AL.N.keepAwake) AL.N.keepAwake(true); } catch (e) {}
    AL.mic.onError = (m, code) => liveFail(m, code);
    micOn((x) => liveTurn(x));
  }
  liveTurn(t);
};

function liveStop() {
  AL.live.on = false;
  AL.live.listening = false;
  AL.live.state = 'idle';
  AL.afterSpeak = null;
  AL.liveListenAgain = null;
  AL.mic.onError = null;
  micOff();
  try { if (AL.N && AL.N.keepAwake) AL.N.keepAwake(false); } catch (e) {}
  stopTimer();
  stopSpeak();
  render();
  toast('قفلت المكالمة');
}

/* وقّف الصوت في اللحظة وبعدها اسمعه على طول */
AL.acts['live:stopvoice'] = () => {
  stopSpeak();
  AL.afterSpeak = null;
  if (AL.live.on) { AL.mic.hold = false; setLiveState('listening'); micPump(true); }
};

/* التطبيق خرج من الشاشة أو رجع: المايك بيتقفل مع الخروج ويرجع لوحده */
window.onAppPause = () => {
  if (!AL.live.on) return;
  setLiveState('busy');
};
window.onAppResume = () => {
  if (!AL.live.on) return;
  if (!AL.mic.muted) { setLiveState('listening'); micPump(true); }
};

/* فشل السماع: المايك بيفضل مفتوح، والحالة بس اللي بتتغير */
function liveFail(msg, code) {
  if (!AL.live.on) return;
  const c = Number(code || 0);
  const p = document.getElementById('partial');
  const denied = (c === 9) || /إذن/.test(String(msg || ''));
  const busy = (c === 2 || c === 3 || c === 1 || c === 4 || c === 5) || /مشغول|النت/.test(String(msg || ''));
  if (denied) {
    setLiveState('denied');
    if (p) p.textContent = 'محتاج إذن المايك. تقدر تسمح بيه من الإعدادات، أو تكتب سؤالك.';
    return;
  }
  if (busy) {
    setLiveState('busy');
    if (p) p.textContent = String(msg || 'المايك مشغول دلوقتي.');
    setTimeout(() => { if (AL.live.on && !AL.mic.muted) { setLiveState('listening'); micPump(true); } }, 900);
    return;
  }
  /* سكوت أو كلام مش واضح: بنعيد الفتح في نفس اللحظة، ومفيش رسالة */
  if (!AL.mic.muted) { setLiveState('listening'); micPump(true); }
}

window.__liveFail = liveFail;

/* فحص دورة اللايف: بنسجّل أربع حالات — التسجيل، الطلب، الرد، التشغيل */
export function liveDiagNew(extra) {
  AL.ldiag = { at: Date.now(), cap: null, req: null, resp: null, play: null, note: (extra && extra.note) || '' };
  return AL.ldiag;
}
export function liveDiagReport() {
  const d = AL.ldiag || {};
  const L = [];
  L.push('فحص اللايف — ' + new Date(d.at || Date.now()).toLocaleString('ar-EG-u-nu-latn'));
  const cap = d.cap;
  L.push('١) التسجيل: ' + (!cap ? 'مفيش تسجيل خالص' : (cap.bytes > 0 ? ('اتسجل ' + cap.bytes + ' بايت ونص الكلام: ' + (cap.text || 'فاضي')) : 'التسجيل طلع فاضي (صفر بايت)')));
  const req = d.req;
  L.push('٢) الطلب: ' + (!req ? 'مفيش طلب اتبعت' : ('راح على ' + (req.path || '؟') + (req.ms ? (' ورد في ' + req.ms + ' مللي') : ''))));
  const rp = d.resp;
  L.push('٣) الرد: ' + (!rp ? 'مفيش رد رجع' : ((rp.len > 0) ? ('وصل ' + rp.len + ' حرف: ' + String(rp.text || '').slice(0, 70)) : 'رجع فاضي')));
  const pl = d.play;
  L.push('٤) الصوت: ' + (!pl ? 'مش اتجرب' : (pl.ok ? ('اشتغل من ' + (pl.by || '؟')) : ('فشل — ' + (pl.err || 'مفيش صوت')))));
  if (d.note) L.push('ملاحظة: ' + d.note);
  return L.join('\n');
}

export async function liveTurn(t) {
  if (!t || !t.trim()) { if (AL.live.on && !AL.mic.muted) micPump(true); return; }
  const lastMe = AL.live.turns.filter((x) => x.who === 'me').slice(-1)[0];
  if (lastMe && lastMe.text === t && Date.now() - (lastMe.at || 0) < 5000) return;
  AL.live.retries = 0;
  AL.live.listening = false;
  AL.mic.hold = true;
  AL.live.turns.push({ who: 'me', text: t, at: Date.now() });
  captions();
  setLiveState('thinking');
  let reply, early = false, spokenEarly = '';
  const dg = AL.ldiag;
  const t0 = Date.now();
  /* اللايف بيمشي على فريق اللايف: نفس السياق محفوظ، فلو النائب كمّل مايضيّعش الكلام */
  let liveQ = t;
  try {
    if (AL.crewMod) { AL.crewMod.crewRemember('live', 'me', t); liveQ = AL.crewMod.crewPrompt('live', t); }
  } catch (e) {}
  try {
    const rr = await answerEx(liveQ);
    reply = (rr && rr.text) || ''; early = !!(rr && rr.earlySpoken);
    spokenEarly = String((rr && rr.spoken) || '');
    if (dg) {
      const via = (rr && rr.via) || '';
      dg.req = { path: via === 'ai' ? 'فايربيس' : via === 'appkey' ? 'السيرفر (مفتاح التطبيق)' : via === 'key' ? 'السيرفر (مفتاح احتياطي)' : via === 'local' ? 'من غير سيرفر (محلي)' : (via || 'غير معروف'), ms: Date.now() - t0 };
      dg.resp = { len: String(reply).length, text: String(reply) };
    }
  } catch (e) {
    reply = '';
    if (dg) { dg.req = { path: 'فشل قبل الطلب', ms: Date.now() - t0 }; dg.resp = { len: 0, text: '', err: String((e && e.message) || e) }; }
  }
  /* اللايف مايسكتش أبدًا: لو الرد رجع فاضي بنقول حاجة مفهومة بالصوت */
  if (!String(reply || '').trim()) reply = 'مش سامع نفسي كويس. قول السؤال تاني، وأنا أرد.';
  try { if (AL.crewMod) AL.crewMod.crewRemember('live', 'bot', reply); } catch (e) {}
  AL.live.turns.push({ who: 'bot', text: reply });
  if (AL.live.turns.length > 100) AL.live.turns = AL.live.turns.slice(-100);
  captions();
  setLiveState('speaking');
  revealWords(reply);
  if (!early) speak(String(reply).replace(/\n/g, ' '));
  else {
    /* اللايف مايقطعش الرد: بنقول الباقي اللي مااتقالش بدري */
    let rest = '';
    try { const m = await import('/ai.js'); rest = m.remainderAfter(String(reply), spokenEarly).replace(/\n/g, ' '); }
    catch (e) { rest = ''; }
    if (rest && rest.length > 3) speak(rest);
  }
  if (dg) {
    const before = AL.ttsStarted;
    setTimeout(() => {
      dg.play = { ok: !!AL.ttsStarted && AL.ttsStarted !== before ? true : !!AL.ttsStarted, by: AL.ttsStartedBy || '', err: AL.voiceTrouble || '' };
      try { if (AL.S.screen === 'diag' && AL.acts['diag:liveshow']) AL.acts['diag:liveshow'](); } catch (e) {}
    }, 1900);
  }
  /* المكالمة تفضل شغالة لوحدها: أول ما الرد يخلص، المايك يرجع يفتح من غير أي لمس */
  AL.liveListenAgain = () => {
    if (!AL.live.on || AL.mic.muted) return;
    AL.mic.hold = false;
    setLiveState('listening');
    micPump(true);
  };
  AL.mic.hold = false;
  AL.afterSpeak = null;
  /* شبكة أمان: لو الجهاز مابلّغش إن الكلام خلص، بنرجع نفتح المايك بعد وقت الرد المتوقع */
  const words = String(reply).split(/\s+/).filter(Boolean).length;
  const est = Math.min(60000, Math.max(4000, words * 380 + 1800));
  try { clearTimeout(AL._liveBack); } catch (e) {}
  AL._liveBack = setTimeout(() => {
    if (!AL.live.on || AL.mic.muted) return;
    if (AL.speakingNow) return;
    AL.mic.hold = false;
    setLiveState('listening');
    micPump(true);
  }, est + 2500);
}
