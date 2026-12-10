/* Amgad Library 4.16 — settings, account, theme, voice, plan, notes */
import { AL, $, esc, save, render, go, toast, speak, stopSpeak, tombAdd, applyTheme, ICON, errLogLines, openGate } from './core.js';
import { VCASH, FREE_SUMS, FREE_EXAMS, activate, tierLine, left, fullActive, fullDays, agentLink, agentAiActive, agentAiDays, instinctActive, instinctDays } from './paid.js';
const LANGS = [['ar','العربي'],['en','الإنجليزية'],['fr','الفرنسية'],['de','الألمانية'],['tr','التركية'],['ur','الأردية'],['fa','الفارسية'],['id','الإندونيسية'],['ru','الروسية'],['es','الإسبانية'],['it','الإيطالية'],['hi','الهندية'],['zh','الصينية'],['ja','اليابانية'],['ko','الكورية']];
import { lineText, noteText, acctText, paint, tryNow, wipeCloud, syncTone } from './cloud.js';
import { VOICES as GEM, VOICES_M, VOICES_F, VOICE_GENDER, DIALECTS, testVoice, DIALECT_VOICE } from './tts.js';
import { fbvCard } from './fbvoice.js';
import { glKeys } from './ai.js';

const TEST_LINE = 'بسم الله. الصوت شغال، والتطبيق بيقرأ عربي.';

/* اسم الصوت اللي جوه الجهاز بيتحوّل لعربي مفهوم: مفيش كلام إنجليزي على الشاشة */
const AR_LOCALE = [
  ['ar-sa', 'خليجي'], ['ar-xa', 'عربي'], ['ar-eg', 'مصري'], ['ar-ae', 'إماراتي'], ['ar-kw', 'كويتي'],
  ['ar-qa', 'قطري'], ['ar-bh', 'بحريني'], ['ar-om', 'عماني'], ['ar-jo', 'أردني'], ['ar-lb', 'لبناني'],
  ['ar-sy', 'سوري'], ['ar-iq', 'عراقي'], ['ar-ye', 'يمني'], ['ar-sd', 'سوداني'], ['ar-ly', 'ليبي'],
  ['ar-tn', 'تونسي'], ['ar-dz', 'جزائري'], ['ar-ma', 'مغربي'],
];
function arVoiceLabel(name) {
  const n = String(name || '').toLowerCase();
  let lab = 'عربي';
  for (const p of AR_LOCALE) if (n.indexOf(p[0]) >= 0) { lab = p[1]; break; }
  return lab + (n.indexOf('network') >= 0 ? ' — بالنت' : '');
}
function gulfFirst(list) {
  for (const v of list) if (String(v.name || '').toLowerCase().indexOf('ar-sa') >= 0) return v.name;
  for (const v of list) if (String(v.name || '').toLowerCase().indexOf('ar-xa') >= 0) return v.name;
  return '';
}

function voicesList() {
  try {
    if (AL.N && AL.N.voices) {
      const raw = AL.N.voices();
      const arr = JSON.parse(raw || '[]');
      if (Array.isArray(arr)) return arr;
    }
  } catch (e) {}
  return [];
}

/* أصوات الجهاز كلها ما عدا النسائية، عشان يسمعها ويختار */
function deviceVoices() {
  try {
    if (AL.N && AL.N.allVoices) {
      const arr = JSON.parse(AL.N.allVoices() || '[]');
      if (Array.isArray(arr)) return arr.filter((v) => v && v.name && v.gender !== 'female');
    }
  } catch (e) {}
  return [];
}
function devLabel(v, i) {
  const ar = v.arabic ? 'عربي' : 'لغة تانية';
  const g = v.gender === 'male' ? 'رجالي' : 'صوته مش معروف';
  const num = (typeof i === 'number') ? ('صوت رقم ' + (i + 1) + ' — ') : '';
  const conn = v.net ? ' — محتاج نت' : ' — من غير نت';
  return num + ar + ' — ' + g + conn;
}

/* ---------- شاشة الاشتراك ---------- */
AL.screens.paid = () => {
  const lines = tierLine();
  const step = (n, t) => `<div style="display:flex;gap:10px;align-items:flex-start;margin:8px 0">
      <span class="pill" aria-hidden="true" style="flex:0 0 auto">${n}</span>
      <span class="small" style="flex:1 1 auto;min-width:0;white-space:normal;line-height:1.6">${t}</span></div>`;
  return `<div class="section-title"><i class="bar"></i>الاشتراك والدفع</div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>إيه المتاح دلوقتي</div>
    ${lines.map((l) => `<p class="small">• ${esc(l)}</p>`).join('')}
    <p class="muted small">المجاني: ${FREE_SUMS} ملخصات و${FREE_EXAMS} امتحانات في اليوم، وبترجع تاني بعد نص الليل.</p>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>حوّل على الرقم ده</div>
    <p class="big-num" aria-label="رقم التحويل">${VCASH}</p>
    <p class="small"><b>فودافون كاش</b> — الرقم اللي بيستقبل التحويل.</p>
    <p class="small">لو بتحوّل من محفظة تانية (اتصالات كاش، أورنج كاش، ماي، إنستاباي)، حوّل على نفس الرقم لو محفظتك بتقبل، ولو مش بتقبل كلّم أمجد على واتساب وهو يقولك تحوّل إزاي.</p>
    <div class="row wrap">
      <button class="btn sm" data-act="paid:copy">انسخ الرقم</button>
      <button class="btn sm ghost" data-act="paid:saynum">اسمع الرقم</button>
    </div>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>الخطوات</div>
    ${step(1, 'حوّل المبلغ على الرقم اللي فوق من فودافون كاش أو من المحفظة اللي عندك.')}
    ${step(2, 'خد صورة أو سكرين شوت للتحويل.')}
    ${step(3, 'ابعت الصورة على واتساب بزرار تحت، ولو مش عارف تبعت صورة ابعت المبلغ ووقت التحويل مكتوبين.')}
    ${step(4, 'هيوصلك كود تنشيط. اكتبه في الخانة اللي تحت واضغط «فعّل».')}
    <p class="muted tiny">التفعيل يدوي: أمجد هو اللي بيبعت الكود بعد ما يشوف التحويل. التطبيق مش بيتحقق من الفلوس لوحده ومفيش أي بوابة دفع.</p>
    <div class="row wrap">
      <button class="btn primary" data-act="paid:wa">ابعت صورة التحويل على واتساب</button>
    </div>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>اسم أو معرّف مخصص</div>
    <p class="small">• اسم مخصص — <b>١٠٠ جنيه</b>.</p>
    <p class="small">• معرّف مخصص مميز — <b>١١٠ جنيه</b>.</p>
    <p class="small muted">الاسم بيتحفظ على جهازك وحسابك تلقائي بعد ما يتفعّل. الحقيقة اللي لازم تعرفها: التطبيق مش عنده سيرفر بيسجّل الأسماء لكل المستخدمين، فمفيش ضمان إن الاسم فريد بين كل الناس. بنقولك ده صريح بدل ما نوعدك بحاجة مش مضمونة.</p>
    <div class="field"><label for="idName">الاسم أو المعرّف اللي عايزه</label>
      <input id="idName" type="text" placeholder="مثال: amgad" aria-label="الاسم أو المعرّف اللي عايزه" value="${esc((AL.S.customId && AL.S.customId.name) || '')}" />
    </div>
    <div class="row wrap">
      <button class="btn primary" data-act="id:order">اطلب الاسم</button>
      <button class="btn sm" data-act="id:save">احفظه على حسابي</button>
      <button class="btn sm ghost" data-act="id:say">اسمع الحالة</button>
    </div>
    <p id="idMsg" class="small" role="status" aria-live="polite">${esc((AL.S.customId && AL.S.customId.name) ? 'الاسم المحفوظ دلوقتي: ' + AL.S.customId.name : 'لسه مفيش اسم محفوظ.')}</p>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>طلبات الدعم</div>
    ${(() => {
      let q = [];
      try { q = (AL.crewMod && AL.crewMod.supportQueue) ? AL.crewMod.supportQueue() : []; } catch (e) { q = []; }
      if (!q.length) return '<p class="small muted">مفيش طلبات مسجلة. لو حصلت مشكلة، افتح مسؤول الدعم في قسمها وهو هيسجلها.</p>';
      return q.slice(-6).reverse().map((x) => `<p class="small">• ${esc(String(x.text || '').slice(0, 120))}</p>`).join('') +
        `<button class="btn sm" data-act="sup:sendqueue">ابعت الطلبات لأمجد على واتساب</button>`;
    })()}
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>كود التنشيط</div>
    <div class="field"><label for="paidCode">الكود اللي وصلك</label>
      <input id="paidCode" type="text" inputmode="text" autocomplete="off" placeholder="AMG1.…" aria-label="كود التنشيط">
    </div>
    <div class="row wrap">
      <button class="btn primary" data-act="paid:act">فعّل</button>
      <button class="btn sm ghost" data-act="paid:say">اسمع المتاح</button>
    </div>
    <p id="paidMsg" class="small" role="status" aria-live="polite">${esc(AL.paidMsg || '')}</p>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>الفيديو</div>
    <p class="small">• فيلم ٣٠ دقيقة — <b>٩٥٠ جنيه</b>.</p>
    <p class="small">• فيلم ٣٥–٤٠ دقيقة — <b>١٠٥٠ جنيه</b>.</p>
    <p class="small">• فيلم ساعتين — <b>١٦٠٠ جنيه</b>.</p>
    <p class="small">• خطة شهرية: فيديو دقيقة كل يوم — <b>١٠٠٠ جنيه</b> في الشهر.</p>
    <p class="small">• توليد الصور — <b>مجاني</b>.</p>
    <p class="small">• مقاطع قصيرة من ٥ لـ١٥ ثانية — <b>مجانية</b>.</p>
    <p class="muted tiny">التطبيق بيكتب السكريبت والمشاهد، وبيبعتلك الطلب كامل على واتساب. تنفيذ الفيديو نفسه بيحتاج أداة مدفوعة، فمفيش فيديو بيتعمل جوه التطبيق — أمجد هو اللي بينفّذه ويسلّمه.</p>
    <div class="row wrap"><button class="btn sm" data-act="nav:studio">اطلب فيديو</button></div>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>اللي بتاخده لما تفعّل</div>
    <p class="small">• امتحانات غير محدودة لمدة شهر — <b>٢٥٠ جنيه</b>.</p>
    <p class="small">• كل صوت من أصوات جوجل لمدة شهر — <b>٢٠٠ جنيه</b> للصوت الواحد.</p>
    <p class="small">• اشتراك كامل لمدة شهر — <b>٢٠٠٠ جنيه</b>.</p>
    <p class="muted tiny">الدفع تحويل على المحفظة اللي فوق، والتفعيل يدوي بكود بيوصلك بعد ما نشوف التحويل. مفيش بوابة دفع ولا تحقق تلقائي من الفلوس.</p>
    <p class="muted tiny">لو التطبيق نزل على متجر جوجل بلاي، المشتريات الرقمية لازم تكون عن طريقه هو — مش عن طريق كود.</p>
  </div>`;
};
AL.acts['voice:status'] = () => {
  const q = AL.ttsQuota;
  let line;
  if (q && q.until && Date.now() < q.until) {
    const mins = Math.max(1, Math.round((q.until - Date.now()) / 60000));
    const hrs = Math.round(mins / 60);
    line = 'صوت جوجل الجميل خلصت حصته المجانية دلوقتي، وهي ١٠ طلبات في اليوم. هيرجع بعد حوالي ' +
      (hrs >= 1 ? hrs + ' ساعة' : mins + ' دقيقة') + '. ودلوقتي التطبيق بيقرأ بصوت الجهاز، وده شغال عادي.';
  } else {
    line = 'صوت جوجل الجميل شغال. لو حصته خلصت، التطبيق بيقرأ بصوت الجهاز لوحده.';
  }
  speak(line);
  toast(line);
};

AL.acts['id:order'] = () => {
  const el = document.getElementById('idName');
  const name = ((el && el.value) || '').trim();
  if (!name) { toast('اكتب الاسم اللي عايزه الأول'); speak('اكتب الاسم اللي عايزه الأول.'); return; }
  if (!/^[A-Za-z0-9_\u0621-\u064A]{3,20}$/.test(name)) {
    toast('الاسم من ٣ لـ٢٠ حرف، حروف وأرقام بس');
    speak('الاسم لازم يكون من ٣ لـ٢٠ حرف، حروف وأرقام بس.');
    return;
  }
  const txt = 'طلب اسم مخصص في تطبيق مكتبة أمجد\n' +
    'الاسم المطلوب: ' + name + '\n' +
    'السعر: ١٠٠ جنيه للاسم، ١١٠ جنيه للمعرّف المميز\n' +
    'ملاحظة: التطبيق مش بيضمن إن الاسم فريد بين كل المستخدمين.';
  try {
    if (AL.N && AL.N.openUrl) {
      const num = String(VCASH).replace(/[^0-9]/g, '');
      AL.N.openUrl('https://wa.me/20' + num.replace(/^0+/, '') + '?text=' + encodeURIComponent(txt));
      toast('الطلب اتفتح على واتساب');
      speak('الطلب اتفتح على واتساب. ابعت الرسالة وهيوصل لأمجد.');
      return;
    }
  } catch (e) {}
  try { if (AL.N && AL.N.copyText) { AL.N.copyText(txt); toast('الطلب اتنسخ'); speak('الطلب اتنسخ. ابعته على واتساب.'); return; } } catch (e) {}
  toast('مش قادر أفتح واتساب');
};

AL.acts['id:save'] = () => {
  const el = document.getElementById('idName');
  const name = ((el && el.value) || '').trim();
  if (!name) { toast('اكتب الاسم الأول'); speak('اكتب الاسم الأول.'); return; }
  AL.S.customId = { name: name, at: Date.now() };
  save();
  const m = document.getElementById('idMsg');
  if (m) m.textContent = 'الاسم المحفوظ دلوقتي: ' + name + ' (محفوظ على جهازك وحسابك، مش مضمون إنه فريد بين كل المستخدمين).';
  toast('الاسم اتحفظ');
  speak('الاسم اتحفظ على جهازك وحسابك. ومش مضمون إنه فريد بين كل المستخدمين.');
};

AL.acts['id:say'] = () => {
  const cid = AL.S.customId && AL.S.customId.name;
  speak(cid
    ? ('الاسم المحفوظ: ' + cid + '. محفوظ على جهازك وحسابك، ومش مضمون إنه فريد بين كل المستخدمين.')
    : 'لسه مفيش اسم محفوظ. اكتب الاسم واضغط احفظه على حسابي.');
};

AL.acts['sup:sendqueue'] = () => {
  let q = [];
  try { q = (AL.crewMod && AL.crewMod.supportQueue) ? AL.crewMod.supportQueue() : []; } catch (e) { q = []; }
  if (!q.length) { toast('مفيش طلبات'); return; }
  const txt = 'طلبات دعم من تطبيق مكتبة أمجد:\n' + q.slice(-10).map((x, i) => (i + 1) + ') ' + String(x.text || '').slice(0, 200)).join('\n');
  try { if (AL.N && AL.N.shareText) { AL.N.shareText(txt); return; } } catch (e) {}
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/?text=' + encodeURIComponent(txt)); return; } } catch (e) {}
  toast('مش قادر أفتح واتساب');
};

AL.acts['paid:copy'] = () => {
  try {
    if (AL.N && AL.N.copy) { AL.N.copy(VCASH); toast('اتنسخ الرقم'); speak('اتنسخ الرقم'); return; }
  } catch (e) {}
  toast('الرقم: ' + VCASH);
};
AL.acts['paid:saynum'] = () => {
  const d = String(VCASH).split('').join('، ');
  speak('الرقم هو ' + d);
  toast(VCASH);
};
AL.acts['paid:wa'] = () => {
  const msg = 'أنا حوّلت الاشتراك في تطبيق مكتبة أمجد. المبلغ: ... والوقت: ... (هبعت صورة التحويل)';
  const digits = String(VCASH).replace(/[^0-9]/g, '');
  const intl = '20' + digits.replace(/^0+/, '');
  try {
    if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/' + intl + '?text=' + encodeURIComponent(msg)); return; }
  } catch (e) {}
  /* مفيش فتح رابط: بننسخ الرسالة والرقم عشان يبعتهم بنفسه */
  try {
    if (AL.N && AL.N.copyText) { AL.N.copyText(intl + '\n' + msg); toast('الرقم والرسالة اتنسخوا. افتح واتساب وابعتهم.'); speak('الرقم والرسالة اتنسخوا.'); return; }
  } catch (e) {}
  toast('مش قادر أفتح واتساب. الرقم: ' + intl);
  speak('مش قادر أفتح واتساب. الرقم ' + intl);
};
AL.acts['nav:paid'] = () => { AL.S.screen = 'paid'; save(); render(); };

AL.acts['paid:act'] = async () => {
  const el = document.getElementById('paidCode');
  const msg = document.getElementById('paidMsg');
  const code = el ? el.value : '';
  if (!String(code || '').trim()) { if (msg) msg.textContent = 'اكتب الكود الأول.'; toast('اكتب الكود الأول'); return; }
  let r = null;
  try { r = await activate(code); }
  catch (e) { r = { ok: false, why: 'مش قادر أتحقق من الكود دلوقتي. جرّب تاني.' }; }
  if (r.ok) {
    const what = r.payload.t === 'full' ? 'الاشتراك الكامل لمدة شهر' : (r.payload.t === 'exam' ? 'امتحانات غير محدودة' : ('صوت ' + (r.payload.v || '') + ' غير محدود'));
    toast('تم التفعيل');
    speak('تم التفعيل. ' + what);
    if (el) el.value = '';
    AL.paidMsg = 'تم التفعيل: ' + what;
    render();
    const m2 = document.getElementById('paidMsg');
    if (m2) m2.textContent = AL.paidMsg;
  } else {
    if (msg) msg.textContent = r.why || 'الكود مش صحيح';
    toast(r.why || 'الكود مش صحيح');
    speak(r.why || 'الكود مش صحيح');
  }
};

AL.acts['paid:say'] = () => {
  const l = tierLine().join('، ');
  speak(l);
  toast(l);
};


/* ---------- فحص المايك ---------- */
AL.diag = AL.diag || { lines: [], info: null, running: false, heard: false, report: '' };

function dnote(m) { try { AL.diag.lines.push(m); } catch (e) {} }

function diagReport() {
  const d = AL.diag;
  const i = d.info || {};
  const yn = (v) => (v ? 'أيوه' : 'لأ');
  const out = [];
  out.push('تقرير فحص المايك — تطبيق مكتبة أمجد');
  out.push('الجهاز: ' + (i.device || 'مش معروف'));
  out.push('أندرويد: ' + (i.android || '?') + ' (SDK ' + (i.sdk || '?') + ')');
  out.push('توك باك شغال: ' + yn(i.talkback));
  out.push('التعرف على الكلام متاح: ' + yn(i.recognizer));
  out.push('أصوات الجهاز: ' + (i.voices || 0) + ' — الصوت الحالي: ' + (i.tts || 'مش معروف'));
  out.push('مسموح في الخلفية: ' + yn(i.batteryFree) + (i.voiceCalls ? (' — عدد مرات قراءة الأصوات: ' + i.voiceCalls) : ''));
  out.push('الأحداث (' + d.lines.length + '):');
  const seen = new Map();
  (d.lines.length ? d.lines : ['مفيش أحداث خالص']).forEach((l) => {
    const key = String(l).replace(/^\d+s /, '');
    seen.set(key, (seen.get(key) || 0) + 1);
  });
  seen.forEach((n, k) => out.push('- ' + k + (n > 1 ? (' ×' + n) : '')));
  const ev = d.lines.map((x) => String(x).replace(/^\d+s /, ''));
  const has = (re) => ev.some((x) => re.test(x));
  const recDone = ev.filter((x) => /^rec-done/.test(x))[0] || '';
  const recBytes = (recDone.match(/bytes=(\d+)/) || [])[1] || '';
  const recPathRan = has(/^rec-(start|ready|speech|done|silence)/);
  const recogRan = has(/startListening|^error=\d/);
  const pathLabel = recPathRan && recogRan ? 'الاتنين (تسجيل ثم محرك التعرف)' : recPathRan ? 'تسجيل داخلي' : recogRan ? 'محرك التعرف' : 'مش واضح';
  const sttOk = ev.filter((x) => /^stt-ok/.test(x))[0] || '';
  const sttFail = ev.filter((x) => /^stt-fail/.test(x))[0] || '';
  out.push('المسار اللي اشتغل فعلًا: ' + pathLabel);
  let verdict;
  if (recBytes) {
    const secs = (Number(recBytes) / 32000).toFixed(1);
    verdict = 'اتسجل صوت ' + secs + ' ثانية' + (has(/^rec-speech/) ? ' وفيه كلام اتسمع' : ' من غير كلام واضح');
    if (sttOk) verdict += '. والكلام اتحول لنص: ' + sttOk.replace(/^stt-ok:?\s*/, '');
    else if (sttFail) verdict += '. بس تحويل الكلام لنص فشل: ' + sttFail.replace(/^stt-fail:?\s*/, '');
    else if (ev.some((x) => /^stt-timeout/.test(x))) verdict += '. وتحويل الكلام لنص مردّش خلال 25 ثانية.';
    else verdict += '. وتحويل الكلام لنص لسه ما رجعش.';
  } else if (d.heard) verdict = 'المايك سمع كلام، بس مفيش تسجيل اتسجل.';
  else if (recPathRan) verdict = 'التسجيل اشتغل بس مفيش صوت اتسجل.';
  else if (has(/^error=\d/)) verdict = 'المايك وقف بخطأ: ' + ev.filter((x) => /^error=/.test(x)).join(' / ');
  else verdict = 'المايك مفتحش أو مسمعش أي كلام.';
  out.push('الخلاصة: ' + verdict);
  return out.join('\n');
}

AL.diagBuild = () => diagReport();
AL.screens.diag = () => {
  const d = AL.diag;
  return `<div class="section-title"><i class="bar"></i>فحص المايك</div>
  <div class="card stack">
    <p class="small">الفحص ده بيشغّل المايك عشر ثواني ويسجل كل اللي بيحصل جواه، عشان نعرف المايك بيقف ليه.</p>
    <p class="small">دوس الزرار، وبعد ما تسمع التعليمات قول أي كلام بصوت عالي لحد ما تسمع «خلص الفحص».</p>
    <div class="row wrap">
      <button class="btn primary" data-act="diag:start">ابدأ الفحص</button>
      <button class="btn sm" data-act="diag:say">اسمع النتيجة</button>
    </div>
    <p id="diagMsg" class="small" role="status" aria-live="polite">${d.running ? 'الفحص شغال دلوقتي…' : (d.report ? 'الفحص خلص. التقرير تحت.' : 'لسه مفيش فحص.')}</p>
  </div>
  ${d.report ? `<div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>التقرير</div>
    <pre id="diagOut" class="small" style="white-space:pre-wrap;margin:0">${esc(d.report)}</pre>
    <div class="row wrap">
      <button class="btn primary" data-act="diag:send">ابعت التقرير على واتساب</button>
      <button class="btn sm ghost" data-act="diag:copy">انسخ التقرير</button>
    </div>
  </div>` : ''}`;
};
AL.acts['nav:diag'] = () => { AL.S.screen = 'diag'; save(); render(); };
AL.acts['bg:allow'] = () => {
  try { if (AL.N && AL.N.askBattery) { AL.N.askBattery(); toast('اختار «سماح» للتطبيق'); speak('اختار سماح للتطبيق، وبعدين ارجع للتطبيق.'); return; } } catch (e) {}
  toast('مش قادر أفتح الإعدادات');
};

AL.acts['diag:start'] = () => {
  const d = AL.diag;
  if (d.running) { toast('الفحص شغال'); return; }
  if (!AL.N || !AL.N.diagClear) { toast('الفحص ده جوه التطبيق على الموبايل بس'); speak('الفحص ده جوه التطبيق على الموبايل بس.'); return; }
  d.lines = []; d.heard = false; d.report = ''; d.running = true; d.sttDone = false; d.waiting = false;
  try { d.info = JSON.parse(AL.N.diagInfo() || '{}'); } catch (e) { d.info = {}; }
  try { AL.N.diagClear(); } catch (e) {}
  dnote('screen=diag info-ok');
  /* نسجل أحداث الجافاسكريبت كمان */
  try {
    const op = window.onSpeechPartial, orr = window.onSpeechResult, oe = window.onSpeechErrorCode;
    window.onSpeechPartial = (t) => { dnote('js-partial'); try { op && op(t); } catch (e) {} };
    window.onSpeechResult = (t) => { if (String(t || '').trim()) d.heard = true; dnote('js-result'); try { orr && orr(t); } catch (e) {} };
    window.onSpeechErrorCode = (c) => { dnote('js-error=' + c); try { oe && oe(c); } catch (e) {} };
    d.restore = () => { window.onSpeechPartial = op; window.onSpeechResult = orr; window.onSpeechErrorCode = oe; };
  } catch (e) {}
  const msg = document.getElementById('diagMsg');
  if (msg) msg.textContent = 'بسمعك عشر ثواني… اتكلم دلوقتي.';
  speak('الفحص بدأ. اتكلم دلوقتي عشر ثواني. هقولك لما يخلص.');
  setTimeout(() => {
    try { if (AL.N && AL.N.startListening) AL.N.startListening(); } catch (e) {}
    dnote('js-start');
  }, 2600);
  setTimeout(() => {
    try { if (AL.N && AL.N.stopListening) AL.N.stopListening(); } catch (e) {}
    dnote('js-stop-10s');
    /* بنستنى تحويل الكلام لنص: التقرير في v102 اتعمل قبل ما التحويل يرجع،
       فطلع من غير سطر stt خالص */
    let waited = 0;
    const finish = () => {
      try { if (AL.N && AL.N.diagDump) { const arr = JSON.parse(AL.N.diagDump() || '[]'); arr.forEach((x) => d.lines.push(x)); } } catch (e) {}
      try { d.restore && d.restore(); } catch (e) {}
      if (!d.sttDone) d.lines.push('stt-timeout مفيش رد من التحويل خلال 25 ثانية');
      d.running = false;
      d.report = diagReport();
      try { render(); } catch (e) {}
      speak('خلص الفحص. التقرير جاهز. اضغط ابعت التقرير على واتساب.');
    };
    const recHappened = () => d.lines.some((x) => /^rec-(start|ready|speech|done)/.test(String(x).replace(/^\d+s /, '')));
    const tick = () => {
      waited += 500;
      /* لو مفيش تسجيل خالص (مسار محرك التعرف) مفيش تحويل نستناه */
      if (d.sttDone || waited >= 25000 || (!recHappened() && waited >= 3000)) { finish(); return; }
      setTimeout(tick, 500);
    };
    setTimeout(tick, 900);
  }, 12600);
};

AL.acts['diag:say'] = () => {
  const d = AL.diag;
  if (!d.report) { speak('لسه مفيش تقرير. اضغط ابدأ الفحص الأول.'); toast('لسه مفيش تقرير'); return; }
  const i = d.info || {};
  speak('الجهاز ' + (i.device || '') + '. توك باك ' + (i.talkback ? 'شغال' : 'مقفول') + '. ' + d.report.split('الخلاصة:')[1]);
};

AL.acts['diag:send'] = () => {
  const t = AL.diag.report || diagReport();
  try {
    if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/?text=' + encodeURIComponent(t)); return; }
  } catch (e) {}
  toast('مش عارف أفتح واتساب');
};

function errText() {
  const lines = errLogLines();
  if (!lines.length) return 'مفيش مشاكل متسجلة في التطبيق.';
  return 'سجل مشاكل Amgad Library — آخر ' + lines.length + ' مشكلة:\n' + lines.join('\n');
}
AL.acts['log:copy'] = () => {
  const t = errText();
  try { if (AL.N && AL.N.copyText) { AL.N.copyText(t); toast('السجل اتنسخ'); speak('السجل اتنسخ'); return; } } catch (e) {}
  try { navigator.clipboard.writeText(t); toast('السجل اتنسخ'); speak('السجل اتنسخ'); } catch (e) { toast('مش عارف أنسخ'); }
};
AL.acts['log:send'] = () => {
  const t = errText();
  try { if (AL.N && AL.N.shareText) { AL.N.shareText(t); toast('اختار واتساب'); return; } } catch (e) {}
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/?text=' + encodeURIComponent(t)); return; } } catch (e) {}
  toast('مش عارف أفتح واتساب');
};
AL.acts['log:clear'] = () => {
  AL.errLog = [];
  if (AL.S) AL.S.errLog = [];
  save();
  render();
  toast('السجل اتمسح');
  speak('السجل اتمسح.');
};

AL.acts['diag:copy'] = () => {
  const t = AL.diag.report || diagReport();
  try {
    if (AL.N && AL.N.copy) { AL.N.copy(t); toast('اتنسخ'); speak('اتنسخ'); return; }
  } catch (e) {}
  try { navigator.clipboard.writeText(t); toast('اتنسخ'); speak('اتنسخ'); } catch (e) { toast('مش عارف أنسخ'); }
};

/* ---------- فحص دورة اللايف: التسجيل ← الطلب ← الرد ← الصوت ---------- */
AL.screens.diagLive = () => `<div class="section-title"><i class="bar"></i>فحص اللايف</div>
  <div class="card stack">
    <p class="small">الفحص ده بيعمل دورة لايف واحدة ويسجل أربع حالات: سجّل صوت ولا لأ وكام بايت، والطلب راح فين، والرد وصل ولا لأ، والصوت اشتغل ولا فشل وليه.</p>
    <div class="row wrap">
      <button class="btn primary" data-act="diag:live">جرّب دورة لايف</button>
      <button class="btn sm" data-act="diag:liveshow">اعرض التقرير</button>
    </div>
    <p id="liveDiagMsg" class="small" role="status" aria-live="polite">${AL.ldiag ? 'فيه دورة متسجلة. اضغط اعرض التقرير.' : 'لسه مفيش دورة.'}</p>
  </div>
  <div id="liveDiagOut"></div>`;

AL.acts['diag:live'] = async () => {
  const l = await import('/live.js');
  l.liveDiagNew({ note: 'فحص يدوي من شاشة الفحص' });
  const m = document.getElementById('liveDiagMsg');
  if (m) m.textContent = 'الفحص شغال: اتكلم دلوقتي، وبعد ما تسكت هيسجّل الرد والصوت.';
  toast('اتكلم دلوقتي');
  speak('اتكلم دلوقتي. اسأل أي سؤال، وبعد ما تسكت هسجّل كل حاجة.');
  try {
    if (!AL.live.on) { AL.live.on = true; AL.live.turns = []; }
    AL.mic.onError = (msg, code) => { if (AL.ldiag) AL.ldiag.note = 'خطأ مايك ' + (code || '') + ' ' + (msg || ''); };
    micOn((t) => { import('/live.js').then((L2) => { if (L2.liveTurn) L2.liveTurn(t); }).catch(() => {}); });
  } catch (e) {}
};

AL.acts['diag:liveshow'] = async () => {
  const l = await import('/live.js');
  const box = document.getElementById('liveDiagOut');
  const txt = l.liveDiagReport();
  if (box) box.innerHTML = `<div class="card stack"><div class="section-title" style="margin:0"><i class="bar"></i>تقرير اللايف</div>
    <pre id="liveDiagText" class="small" style="white-space:pre-wrap;margin:0">${esc(txt)}</pre>
    <div class="row wrap">
      <button class="btn primary" data-act="diag:livesend">ابعت التقرير على واتساب</button>
      <button class="btn sm" data-act="diag:livesay">اسمع التقرير</button>
    </div></div>`;
  const m = document.getElementById('liveDiagMsg');
  if (m) m.textContent = 'التقرير جاهز تحت.';
};

AL.acts['diag:livesay'] = async () => {
  const l = await import('/live.js');
  speak(l.liveDiagReport());
};

AL.acts['diag:livesend'] = async () => {
  const l = await import('/live.js');
  const t = l.liveDiagReport();
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl('https://wa.me/?text=' + encodeURIComponent(t)); return; } } catch (e) {}
  try { if (AL.N && AL.N.shareText) { AL.N.shareText(t); return; } } catch (e) {}
  toast('مش عارف أفتح واتساب');
};

/* ---------- settings ---------- */
/* اشتراكين منفصلين، كل واحد ببطاقة وبصفحة:
   ١) وكيل ذكاء اصطناعي أمجد AI — المساعد المميز: ٢٥٠٠ جنيه كل ٧ شهور، ولينكه رقم أمجد نفسه.
   ٢) اشتراك المتابعة والدعم: ٢٥٠٠ جنيه كل ٣ شهور، ولينكه زي ما هو.
   القاعدة: وهو مقفول مفيش أي لينك ولا رقم في الصفحة، والزرار بيقول صريح إن الدفع مش متوصل. */
const AI_AGENT_WA = 'https://wa.me/201024847509';
const AI_AGENT_PRICE = '٢٥٠٠ جنيه كل ٧ شهور';
const SUPPORT_PRICE = '٢٥٠٠ جنيه كل ٣ شهور';

function paySoonBtn() {
  return `<button class="btn sm ghost wide" data-act="pay:soon" aria-label="زرار دفع — لسه مش متوصل، مش بياخد فلوس">زرار دفع — لسه مش متوصل</button>`;
}

function subCardHtml(kind) {
  const ai = kind === 'agentai';
  const on = ai ? agentAiActive() : instinctActive();
  const days = ai ? agentAiDays() : instinctDays();
  const title = ai ? 'وكيل ذكاء اصطناعي أمجد AI — المساعد المميز' : 'اشتراك المتابعة والدعم';
  const price = ai ? AI_AGENT_PRICE : SUPPORT_PRICE;
  const state = on ? ('مفتوح — باقي ' + days + ' يوم') : 'مقفول';
  const id = ai ? 'agentCard' : 'supportCard';
  return `<div class="card stack" id="${id}" role="group" aria-label="${esc(title)} — ${price} — ${esc(state)}">
    <div class="section-title" style="margin:0"><i class="bar"></i>${esc(title)}</div>
    <p class="small">${price}.</p>
    <p class="small">الحالة: <b>${esc(state)}</b>.</p>
    <button class="btn wide big ${on ? 'primary' : ''}" data-act="sub:open:${kind}" aria-label="${esc(title)} — ${esc(state)} — افتح الصفحة">افتح التفاصيل</button>
    ${paySoonBtn()}
  </div>`;
}

/* صفحة وكيل أمجد AI: بتقول هو بيعمل إيه بالظبط، وبعد الدفع بس بيظهر رقم أمجد */
AL.screens.agentai = () => {
  const on = agentAiActive();
  return `<div class="section-title"><i class="bar"></i>وكيل ذكاء اصطناعي أمجد AI — المساعد المميز</div>
  <div class="card stack">
    <p class="small">ده مساعد بيساعدك في شغلك اليومي: بيقعد معاك ويسمعك، وبيتعامل في حاجاتك بدالك، وبيعمل فيديوهات وأفلام قصيرة، وبيخلص حاجاتك من أولها لآخرها.</p>
    <p class="small">• بيكلمك ويسمعك ويجاوبك على أسئلتك.</p>
    <p class="small">• بيعمل فيديوهات قصيرة وأفلام — سكريبت ومشاهد وترتيب.</p>
    <p class="small">• بيتعامل في الطلبات والحاجات اللي بتوكلها له.</p>
    <p class="small">• بيمشي معاك في الشغل خطوة بخطوة لحد ما يخلص.</p>
    <p class="small"><b>السعر: ${AI_AGENT_PRICE}.</b></p>
    <p class="small">الحالة: <b>${on ? ('مفتوح — باقي ' + agentAiDays() + ' يوم') : 'مقفول'}</b>.</p>
    <p class="muted tiny">الدفع الإلكتروني لسه مش متوصل. الفلوس مش بتتاخد من الزرار ده، والتفعيل بيتم بكود بعد التحويل.</p>
    ${paySoonBtn()}
  </div>
  ${on ? `<div class="card stack" role="group" aria-label="لينك وكيل أمجد AI — مفتوح">
    <div class="section-title" style="margin:0"><i class="bar"></i>اللينك بتاعك</div>
    <p class="small">اشتراكك شغال. كلّم أمجد AI على واتساب من الزرار.</p>
    <p class="small" id="agentAiLink">اللينك: ${esc(AI_AGENT_WA)}</p>
    <button class="btn primary wide big" data-act="agentai:wa" aria-label="كلم أمجد AI عبر الواتساب">كلم أمجد AI عبر الواتساب</button>
  </div>` : `<div class="card stack" role="group" aria-label="لينك وكيل أمجد AI — مقفول لحد ما الاشتراك يتفعل">
    <div class="section-title" style="margin:0"><i class="bar"></i>اللينك بتاعك</div>
    <p class="small">اللينك بيظهر هنا بعد ما الاشتراك يتفعل. مفيش أي لينك ظاهر دلوقتي.</p>
  </div>`}
  <button class="btn wide" data-act="sub:back" aria-label="رجوع للإعدادات">رجوع للإعدادات</button>`;
};

/* صفحة اشتراك المتابعة: بتقول اللي أمجد بيعمله هو، مش إن إنستنكت حاجة بتتباع */
AL.screens.instinct = () => {
  const on = instinctActive();
  return `<div class="section-title"><i class="bar"></i>اشتراك المتابعة والدعم</div>
  <div class="card stack">
    <p class="small">اللي بتدفع فيه هو وقتي ومتابعتي ليك، مش برنامج ولا دعوة.</p>
    <p class="small">• بجهّزك من الأول: بنسطب التطبيق معاك، ونظبط الصوت والمايك على موبايلك.</p>
    <p class="small">• بمشي معاك خطوة بخطوة لحد ما تعرف تستخدمه لوحدك.</p>
    <p class="small">• بجاوبك على أسئلتك وبساعدك لما تحصل مشكلة، على واتساب.</p>
    <p class="small">• بتابع معاك اللي طلبته لحد ما يوصل.</p>
    <p class="small"><b>السعر: ${SUPPORT_PRICE}.</b></p>
    <p class="small">الحالة: <b>${on ? ('مفتوح — باقي ' + instinctDays() + ' يوم') : 'مقفول'}</b>.</p>
    <p class="muted tiny">دعوة إنستنكت نفسها مجانية. الاشتراك ده في التجهيز والمتابعة والدعم بس.</p>
    <p class="muted tiny">الدفع الإلكتروني لسه مش متوصل. الفلوس مش بتتاخد من الزرار ده، والتفعيل بيتم بكود بعد التحويل.</p>
    ${paySoonBtn()}
  </div>
  ${on ? `<div class="card stack" role="group" aria-label="لينك المتابعة — مفتوح">
    <div class="section-title" style="margin:0"><i class="bar"></i>اللينك بتاعك</div>
    <p class="small">اشتراكك شغال. كلّمني على واتساب من الزرار.</p>
    <p class="small" id="instinctLink">اللينك: ${esc(agentLink())}</p>
    <button class="btn primary wide big" data-act="instinct:wa" aria-label="كلم أمجد على واتساب">كلم أمجد على واتساب</button>
  </div>` : `<div class="card stack" role="group" aria-label="لينك المتابعة — مقفول لحد ما الاشتراك يتفعل">
    <div class="section-title" style="margin:0"><i class="bar"></i>اللينك بتاعك</div>
    <p class="small">اللينك بيظهر هنا بعد ما الاشتراك يتفعل. مفيش أي لينك ظاهر دلوقتي.</p>
  </div>`}
  <button class="btn wide" data-act="sub:back" aria-label="رجوع للإعدادات">رجوع للإعدادات</button>`;
};

AL.acts['set:signin'] = () => { try { openGate('signin'); } catch (e) {} };

AL.acts['sub:open'] = (arg) => {
  const k = String(arg || '');
  AL.S.screen = k === 'instinct' ? 'instinct' : 'agentai';
  save();
  render();
};
AL.acts['sub:back'] = () => { AL.S.screen = 'settings'; save(); render(); };

function openWa(url, msg) {
  try {
    if (AL.N && AL.N.openUrl) AL.N.openUrl(url);
    else window.open(url, '_blank');
    toast(msg || 'فتحت واتساب');
  } catch (e) {
    try { window.open(url, '_blank'); } catch (e2) {}
  }
}
AL.acts['agentai:wa'] = () => {
  if (!agentAiActive()) { toast('الاشتراك مش متفعل'); speak('الاشتراك مش متفعل.'); return; }
  openWa(AI_AGENT_WA, 'فتحت واتساب على أمجد AI');
};
AL.acts['instinct:wa'] = () => {
  if (!instinctActive()) { toast('الاشتراك مش متفعل'); speak('الاشتراك مش متفعل.'); return; }
  openWa(agentLink(), 'فتحت واتساب');
};

/* الزرار موجود، بس الدفع نفسه لسه مش متوصل — بنقولها صريحة ومفيش أي إيحاء إنه شغال */
AL.acts['pay:soon'] = () => {
  const m = 'الدفع الإلكتروني لسه مش متوصل، والزرار ده مش بياخد فلوس. التفعيل بيتم بكود بعد التحويل.';
  toast(m);
  speak(m);
};
AL.acts['agent:pay'] = AL.acts['pay:soon'];

AL.screens.settings = () => {
  const s = AL.S.settings;
  const keySet = (s.key || '').trim().length > 0;
  const dark = s.theme !== 'light';
  const fs = s.fs || 'sm';
  const vs = voicesList();
  const gemG = VOICE_GENDER[s.gemVoice] || (s.gemGender === 'm' ? 'm' : 'f');
  return `<div class="section-title"><i class="bar"></i>الإعدادات</div>

  ${(AL.N && AL.N.batteryFree && !AL.N.batteryFree()) ? `<div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>عشان المايك ميلقطش</div>
    <p class="small">الموبايلات زي ريلمي وأوبو بتقفل التطبيق في الخلفية، وده اللي بيقطع الكلام في نصه.</p>
    <p class="small">دوس الزرار واسمح للتطبيق يشتغل في الخلفية، وبعدها ارجع للتطبيق.</p>
    <div class="row wrap"><button class="btn primary" data-act="bg:allow">اسمح للتطبيق يشتغل في الخلفية</button></div>
  </div>` : ''}
  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>حسابي</div>
    <div class="row wrap" style="margin-bottom:8px"><button class="btn sm" data-act="nav:paid">الاشتراك والدفع</button><button class="btn sm" data-act="nav:diag">فحص المايك</button><button class="btn sm" data-act="nav:diagLive">فحص اللايف</button></div>
    <div class="photo-row" style="margin-bottom:12px">
      ${AL.S.user.photo ? `<div class="pv"><img src="${esc(AL.S.user.photo)}" alt="صورتك" /></div>` : '<div class="pv" aria-hidden="true">أ</div>'}
      <div class="grow stack" style="gap:8px">
        <span class="small muted">صورتك</span>
        <div class="row wrap" style="gap:8px">
          <button class="btn sm" data-act="photo:edit" aria-label="تعديل الصورة">تعديل الصورة</button>
          <button class="btn sm" data-act="photo:gal" aria-label="اختار صورة من الصور">من الصور</button>
          <button class="btn sm" data-act="photo:cam" aria-label="صوّر صورة جديدة">صوّر صورة</button>
          ${AL.S.user.photo ? '<button class="btn sm danger" data-act="photo:del" aria-label="امسح الصورة">امسح</button>' : ''}
        </div>
      </div>
    </div>
    <p id="acctLine" class="sync-line ${AL.S.acct && AL.S.acct.email ? 'on' : 'pre'}" role="status" aria-live="polite">${esc(acctText())}</p>
    <p class="muted tiny">بالحساب، كتبك وملاحظاتك بترجعلك لو مسحت التطبيق أو غيّرت الموبايل.</p>
    <div class="row wrap" style="margin-top:10px">
      ${AL.S.acct && AL.S.acct.email
        ? '<button class="btn sm danger" data-act="acct:out">تسجيل الخروج من الحساب</button>'
        : '<button class="btn sm" data-act="acct:open">اعمل حساب أو ادخل بحسابك</button>'}
    </div>
    <div class="field" style="margin-top:12px"><label for="setName">اسمك</label>
      <input id="setName" type="text" value="${esc(AL.S.user.name)}" placeholder="اسمك" /></div>
    <div class="row" style="margin-top:10px">
      <button class="btn sm" data-act="set:name">حفظ الاسم</button>
      ${AL.S.acct && AL.S.acct.email ? '' : '<button class="btn sm ghost" data-act="set:out">تسجيل الخروج من الجهاز</button>'}
    </div>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>المزامنة</div>
    <p id="syncLine" class="sync-line ${syncTone()}" role="status" aria-live="polite">${esc(lineText())}</p>
    <p class="muted tiny" id="syncNote">${esc(noteText())}</p>
    ${AL.signedIn ? `<div class="row wrap" style="margin-top:10px">
      <button class="btn sm" data-act="sync:try">جرّب المزامنة دلوقتي</button>
    </div>` : ''}
    <p class="muted tiny">كتبك وملاحظاتك ونتايجك بتتحفظ في حسابك على النت، وترجعلك لو مسحت التطبيق أو غيّرت الموبايل.</p>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>المظهر</div>
    <p class="muted small">الوضع الداكن مريح للعين في الإضاءة القليلة، والفاتح في الشمس.</p>
    <div class="seg" style="margin-top:10px">
      <button class="${dark ? 'on' : ''}" data-act="theme:set:dark" aria-pressed="${dark}">داكن</button>
      <button class="${dark ? '' : 'on'}" data-act="theme:set:light" aria-pressed="${!dark}">فاتح</button>
    </div>
    <div class="section-title" style="margin:12px 0 0"><i class="bar"></i>حجم الخط</div>
    <p class="muted small">الخط افتراضيًا صغير عشان تشوف حاجات أكتر في الشاشة. كبّره من هنا لو حسيته صغير.</p>
    <div class="seg" style="margin-top:8px" role="group" aria-label="حجم الخط">
      <button class="${fs === 'sm' ? 'on' : ''}" data-act="font:set:sm" aria-pressed="${fs === 'sm'}" aria-label="حجم الخط صغير">صغير</button>
      <button class="${fs === 'md' ? 'on' : ''}" data-act="font:set:md" aria-pressed="${fs === 'md'}" aria-label="حجم الخط عادي">عادي</button>
      <button class="${fs === 'lg' ? 'on' : ''}" data-act="font:set:lg" aria-pressed="${fs === 'lg'}" aria-label="حجم الخط كبير">كبير</button>
    </div>
  </div>

  ${AL.signedIn ? '' : `<div class="card stack" role="group" aria-label="الصوت — مقفول لحد ما تسجل دخول">
    <div class="section-title" style="margin:0"><i class="bar"></i>الصوت</div>
    <p class="small">الأصوات بتفتح بعد ما تعمل حساب وتسجل دخول، عشان اختيارك يتحفظ على حسابك ويرجعلك على أي موبايل.</p>
    <button class="btn primary wide big" data-act="set:signin" aria-label="سجل دخول أو اعمل حساب عشان تفتح الأصوات">سجّل دخول أو اعمل حساب</button>
  </div>`}

  <div class="card" ${AL.signedIn ? '' : 'style="display:none"'}>
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>الصوت</div>
    <div class="field"><label for="setRate">سرعة القراءة</label>
      <select id="setRate">
        <option value="0.8" ${s.rate === 0.8 ? 'selected' : ''}>بطيء</option>
        <option value="1" ${s.rate === 1 ? 'selected' : ''}>عادي</option>
        <option value="1.3" ${s.rate === 1.3 ? 'selected' : ''}>سريع</option>
      </select></div>
    ${vs.length ? `<div class="field"><label for="setVoice">صوت الجهاز العربي (${vs.length})</label>
      <select id="setVoice">
        <option value="">صوت الجهاز الافتراضي</option>
        ${vs.map((v) => `<option value="${esc(v.name)}" ${s.voice === v.name ? 'selected' : ''}>${esc(arVoiceLabel(v.name))}</option>`).join('')}
      </select></div>` : ''}
    <div class="row wrap" style="margin-top:10px">
      <button class="btn sm" data-act="set:tts-test">جرّب صوت الجهاز</button>
      <button class="btn sm ghost" data-act="set:tts-settings">ثبّت صوت عربي</button>
      <button class="btn sm ghost" data-act="set:tts-stop" aria-label="وقّف صوت الجهاز">وقّف صوت الجهاز</button>
    </div>
  </div>

  ${(() => {
    const dv = arDeviceVoices();
    const ar = dv;
    /* مفيش صوت عربي متسطب: بنقوله بصراحة وبنوديه على إعدادات النطق في الموبايل */
    if (!ar.length) {
      return `<div class="card">
      <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>أصوات الموبايل العربية</div>
      <p class="small" id="noArVoice" role="status">مفيش صوت عربي متسطب على الموبايل دلوقتي. التطبيق بيقدر يثبّت صوت عربي مجاني من إعدادات النطق، وبعدها ترجع هنا تسمعه وتختاره.</p>
      <div class="row wrap" style="margin-top:8px">
        <button class="btn sm primary" data-act="set:tts-settings" aria-label="افتح إعدادات النطق في الموبايل عشان تثبّت صوت عربي">افتح إعدادات النطق</button>
      </div>
    </div>`;
    }
    return `<div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>أصوات الموبايل العربية (${ar.length})</div>
    <p class="muted small">دي الأصوات العربية اللي على موبايلك. دوس «اسمع» على أي واحد، ولو عاجبك دوس «اختار». شغالين من غير نت ومن غير حد يومي.</p>
    <div class="stack" id="devVoices">
      ${ar.map((v, i) => `<div class="card tight" role="group" aria-label="${esc(devLabel(v, i))}">
        <div class="small">${esc(devLabel(v, i))}${s.devVoice === v.name ? ' ✓' : ''}</div>
        <div class="muted tiny">${esc(String(v.name || ''))}</div>
        <div class="row wrap" style="gap:6px;margin-top:6px">
          <button class="btn sm" data-act="set:vpick:${i}" aria-label="اسمع ${esc(devLabel(v, i))}">اسمع</button>
          ${AL.pendVoice && AL.pendVoice.kind === 'dev' && AL.pendVoice.name === v.name ? `<button class="btn sm primary" data-act="set:vapply:${i}" aria-label="اختار ${esc(devLabel(v, i))}">اختار</button>` : ''}
        </div>
      </div>`).join('')}
    </div>
    ${ar.length < 2 ? `<p class="muted tiny" style="margin-top:8px">عندك صوت عربي واحد بس. تقدر تثبّت غيره من إعدادات النطق وتقارن.</p>` : ''}
    <div class="row wrap" style="margin-top:8px">
      <button class="btn sm" data-act="set:tts-settings">ثبّت صوت عربي كمان</button>
    </div>
  </div>`;
  })()}

  <div class="card" ${AL.signedIn ? '' : 'style="display:none"'}>
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>تغيير الأصوات</div>
    ${glKeys().length ? '' : `<p class="small" role="status" style="background:var(--surface-2);border-radius:12px;padding:10px">مفتاح جوجل مش متسطب على الجهاز ده، فصوت جوجل مش هيشتغل دلوقتي. صوت الجهاز العربي شغال من غير مفتاح ومن غير نت — تقدر تختاره من تحت.</p>`}
    <p class="muted small">صوت جوجل الجميل هو الأساسي: رجالي، وبيتكلم بلهجتك. لو حصته اليومية خلصت أو النت قطع، التطبيق بيحوّل لوحده لصوت جوجل التاني، ولو ده كمان مشي، بيقرأ بصوت الجهاز. كله من غير ما يسألك، والصوت مبيقفش أبداً.</p>
    <p class="muted small" id="voiceQuotaNote">${esc((() => {
      const q = AL.ttsQuota;
      if (!q || !q.until) return 'حصتك المجانية من صوت جوجل ١٠ طلبات في اليوم. لما تخلص، التطبيق بيقرأ بصوت الجهاز لحد ما ترجع.';
      if (Date.now() < q.until) {
        const mins = Math.max(1, Math.round((q.until - Date.now()) / 60000));
        const hrs = Math.round(mins / 60);
        return 'صوت جوجل الجميل خلصت حصته المجانية دلوقتي (١٠ طلبات في اليوم). هيرجع لوحده بعد حوالي ' + (hrs >= 1 ? hrs + ' ساعة' : mins + ' دقيقة') + '، ودلوقتي بيقرأ بصوت الجهاز.';
      }
      return 'صوت جوجل الجميل رجع شغال.';
    })())}</p>
    <div class="row wrap" style="margin:6px 0">
      <button class="btn sm" data-act="voice:status">اسمع حالة الصوت</button>
    </div>
    <div class="field" style="margin-top:10px"><label for="setSource">الصوت الأساسي</label>
      <select id="setSource" aria-label="اختار الصوت الأساسي">
        <option value="gemini" ${(s.voiceSource || 'gemini') === 'gemini' ? 'selected' : ''}>صوت جوجل الجميل — رجالي (الأساسي)</option>
        <option value="translate" ${s.voiceSource === 'translate' ? 'selected' : ''}>صوت جوجل الترجمة — أوضح وأبطأ شوية</option>
        <option value="device" ${s.voiceSource === 'device' ? 'selected' : ''}>صوت الجهاز — من غير نت</option>
      </select></div>
    <div class="field"><label for="setGemVoice">صوت جوجل (${GEM.length} صوت)</label>
      <select id="setGemVoice" aria-label="اختار صوت جوجل" onchange="AL.acts['set:gemvoice'](this)">
        <option value="" ${s.gemVoice ? '' : 'selected'}>الافتراضي بتاع لهجتك — ${esc(String(((GEM.filter(([n]) => n === (DIALECT_VOICE[s.dialect || 'eg'] || 'Charon'))[0] || ['', 'رجالي'])[1] || 'رجالي')).split(' — ')[0])}</option>
        <optgroup label="أصوات رجالية">
          ${VOICES_M.map(([n, d]) => `<option value="${esc(n)}" ${s.gemVoice === n ? 'selected' : ''}>${esc(d)}</option>`).join('')}
        </optgroup>
        <optgroup label="أصوات نسائية">
          ${VOICES_F.map(([n, d]) => `<option value="${esc(n)}" ${s.gemVoice === n ? 'selected' : ''}>${esc(d)}</option>`).join('')}
        </optgroup>
      </select></div>
    <div class="section-title" style="margin:12px 0 0"><i class="bar"></i>مكتبة أصوات جوجل (${GEM.length})</div>
    <p class="muted small">دوس على أي صوت: التطبيق يقول «ده صوت كذا» وبعدها يسمّعك جملة بصوته، والاختيار بيفضل على جهازك.</p>
    <div class="row wrap" id="gemLib">
      ${GEM.map(([n, d]) => `<button class="btn sm ${s.gemVoice === n ? 'primary' : ''}" data-act="set:gempick:${esc(n)}" aria-label="${esc(d)} — دوس تسمع نموذج، وبعدها اضغط اختيار">${esc(String(d).split(' — ')[0])}</button>`).join('')}
    </div>
    ${AL.pendVoice ? `<div class="card tight" style="margin-top:8px" role="status">
      <p class="small" style="margin:0">بتسمع دلوقتي: <b>${esc(AL.pendVoice.label || AL.pendVoice.name)}</b>. لو عاجبك، اضغط اختيار.</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" data-act="set:confirm">اختيار</button>
        <button class="btn sm ghost" data-act="set:cancel">إلغاء</button>
      </div></div>` : ''}
      </select></div>
    <div class="field"><label for="setDialect">اللهجة</label>
      <select id="setDialect" aria-label="اختار اللهجة">
        ${DIALECTS.map(([id, label]) => `<option value="${id}" ${(s.dialect || 'eg') === id ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select></div>
    <div class="field"><label for="setOwn">أصواتي المسجلة</label>
      <select id="setOwn" aria-label="تختار أصواتك المسجلة">
        <option value="0" ${(s.ownVoice ? '' : 'selected')}>أصوات جوجل وصوت الجهاز</option>
        <option value="1" ${(s.ownVoice ? 'selected' : '')}>صوتي أنا (المقاطع اللي سجلتها)</option>
      </select></div>
    <div class="row wrap" style="margin-top:10px">
      <button class="btn sm" data-act="set:gemtest">جرّب الصوت</button>
      <button class="btn sm ghost" data-act="set:gemstop" aria-label="وقّف الصوت">وقّف الصوت</button>
    </div>
  </div>

  <div ${AL.signedIn ? '' : 'style="display:none"'}>${fbvCard()}</div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>أذونات التطبيق</div>
    <p class="muted small">المايك والكاميرا والصور بيطلبوا مرة واحدة وقت إنشاء الحساب. لو رفضت وقتها، تقدر تسمح بيهم من هنا، أو تسيبهم وكل ميزة تطلب إذنها لما تحتاجه.</p>
    <div class="row wrap" style="margin-top:10px">
      <button class="btn sm" data-act="set:perms" aria-label="اسمح بالمايك والكاميرا والصور">اسمح بالأذونات دلوقتي</button>
    </div>
    <p class="muted tiny">لو الإذن مش راضي يتفتح من هنا، افتح إعدادات الموبايل ثم التطبيقات ثم Amgad Library ثم الأذونات.</p>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>الإشعارات</div>
    <p class="muted small">إشعار نتيجة الامتحان بييجي بعد نص ساعة من التسليم.</p>
    <button class="btn sm" data-act="set:notif">جرّب إشعار دلوقتي</button>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>البحث</div>
    <p class="muted small">البحث بيفتح جوه التطبيق: جوجل الأول، ولو مش فاتح بينقل لوحده على بينج ثم دَك دَك جو.</p>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>اختيار اللغة</div>
    <p class="muted small">لغة كلام المساعد وردوده. الشاشات نفسها بالعربي.</p>
    <div class="field"><label for="setLang">اللغة</label>
      <select id="setLang">
        ${LANGS.map(([id, label]) => `<option value="${id}" ${(s.lang || 'ar') === id ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select></div>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>تواصل معنا</div>
    <p class="muted small">لو احتجت أي حاجة، كلّمني على واتساب على طول.</p>
    <button class="btn wide big" data-act="app:contact">كلّمني على واتساب</button>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>حقوق المحتوى</div>
    <p class="muted small">الكتب والملخصات اللي بترفعها أو بتجيبها من المكتبات — المكتبة الشاملة، جامع الكتب (تراث)، نور بوك، كتاب أونلاين — ملك أصحابها. التطبيق بيعرض مقتطفات من اللي انت رفعته، وبيقولك اسم الكتاب اللي جوه مكتبتك، ومش بينشر ولا بيعيد توزيع حاجة. مش بينسخ مكتبة كاملة ولا بيحتفظ بنسخة منها.</p>
  </div>

  <div class="card">
    <div class="section-title" style="margin:0 0 8px"><i class="bar"></i>عن التطبيق</div>
    <p class="muted small">Amgad Library — الإصدار 4.16</p>
    <p class="muted tiny">مبرمج هذا التطبيق أمجد حسين عبد العال عبد الراضي</p>
    <div class="row wrap" style="margin-top:10px">
      <button class="btn sm ghost" data-act="set:help">اسمع شرح التطبيق</button>
      <button class="btn sm ghost" data-act="set:clear">مسح كل بياناتي</button>
    </div>
  </div>

  <div class="card stack" id="errCard">
    <div class="section-title" style="margin:0"><i class="bar"></i>سجل المشاكل</div>
    <p class="small">أي مشكلة بتحصل في التطبيق بتتسجل هنا، ومفيش في السجل أي مفاتيح ولا بيانات شخصية.</p>
    <p class="small" role="status" aria-live="polite">${errLogLines().length ? 'متسجل ' + errLogLines().length + ' مشكلة.' : 'مفيش مشاكل متسجلة.'}</p>
    <pre id="errOut" class="small" style="white-space:pre-wrap;margin:0">${esc(errLogLines().join('\n') || 'مفيش مشاكل متسجلة.')}</pre>
    <div class="row wrap">
      <button class="btn sm" data-act="log:copy" aria-label="انسخ سجل المشاكل">انسخ السجل</button>
      <button class="btn sm" data-act="log:send" aria-label="ابعت سجل المشاكل على واتساب">ابعت السجل على واتساب</button>
      <button class="btn sm ghost" data-act="log:clear" aria-label="امسح سجل المشاكل">امسح السجل</button>
    </div>
  </div>

  <div class="card stack">
    <div class="section-title" style="margin:0"><i class="bar"></i>طلب المساعدة</div>
    <p class="muted small">اكتب اللي حصل بكلامك واضغط ابعت. الفريق هيبص على المشكلة ويبعتلك نسخة متظبطة.</p>
    <textarea id="repNote" rows="3" placeholder="اكتب اللي حصل…" aria-label="اكتب المشكلة بكلامك"></textarea>
    <button class="btn primary wide big" data-act="rep:send">ابعت طلب المساعدة</button>
  </div>

  ${subCardHtml('agentai')}
  ${subCardHtml('instinct')}

  <div class="card">
    <button class="btn wide big" data-act="app:share">مشاركة التطبيق</button>
    <p class="muted tiny">هيتبعت معاه ملف التطبيق نفسه، وتقدر تبعته على واتساب أو أي برنامج تاني.</p>
  </div>`;
};

AL.acts['app:share'] = () => {
  const name = (AL.S.user.name || '').trim();
  const who = name || 'صاحب التطبيق';
  const text = `تطبيق Amgad Library — مكتبتك ومساعدك في المذاكرة: كتبك، ملخصاتك، امتحاناتك، وبحث. شاركه معاك ${who}.`;
  if (AL.N && AL.N.shareApp) { AL.N.shareApp(text); return; }
  if (AL.N && AL.N.shareText) { AL.N.shareText(text); return; }
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  toast('المشاركة على الموبايل بس');
};

AL.acts['set:name'] = () => {
  const v = ($('#setName').value || '').trim();
  AL.S.user.name = v; AL.S.seen.entered = true; AL.S.user.updatedAt = Date.now(); save(); toast('اتحفظ'); render();
};

AL.acts['font:set'] = (v) => {
  const f = (v === 'md' || v === 'lg') ? v : 'sm';
  AL.S.settings.fs = f;
  AL.S.settings.updatedAt = Date.now();
  save();
  if (AL.applyFs) AL.applyFs(f);
  render();
  const msg = f === 'sm' ? 'الخط صغير' : (f === 'md' ? 'الخط عادي' : 'الخط كبير');
  toast(msg);
  speak(msg);
};

AL.acts['theme:set'] = (v) => {
  AL.S.settings.theme = v === 'light' ? 'light' : 'dark';
  AL.S.settings.updatedAt = Date.now();
  save();
  applyTheme(AL.S.settings.theme);
  render();
  const msg = AL.S.settings.theme === 'dark' ? 'الوضع الداكن' : 'الوضع الفاتح';
  toast(msg);
  speak(msg);
};

AL.acts['set:own'] = () => {
  const el = document.getElementById('setOwn');
  const on = !!(el && el.value === '1');
  AL.S.settings.ownVoice = on;
  AL.S.settings.updatedAt = Date.now();
  save();
  toast(on ? 'هستعمل المقاطع اللي سجلتها' : 'رجعت لأصوات جوجل والجهاز');
  speak(on ? 'تمام، هستعمل المقاطع المسجلة' : 'تمام، رجعت لصوت جوجل');
  render();
};
AL.acts['set:gemtest'] = () => { testVoice(); };
/* مكتبة أصوات جوجل: دوسة = يسمّعك نموذج بس. الاختيار بيتم بزر «اختيار» */
export const SAMPLE_LINE = 'اللهم صل على محمد.';

AL.acts['set:gempick'] = async (name) => {
  const v = String(name || '').trim();
  if (!v) return;
  const label = (GEM.filter(([n]) => n === v)[0] || ['', v])[1];
  const short = String(label).split(' — ')[0];
  AL.pendVoice = { kind: 'gem', name: v, label: short };
  render();
  toast('بسمّعك ' + short);
  try {
    const t = await import('/tts.js');
    if (t && t.previewVoice) { t.previewVoice(SAMPLE_LINE, v); return; }
  } catch (e) {}
  speak('ده صوت ' + short + '. ' + SAMPLE_LINE);
};

AL.acts['set:confirm'] = () => {
  const pv = AL.pendVoice;
  if (!pv) { toast('اختار صوت الأول'); return; }
  if (pv.kind === 'gem') {
    AL.S.settings.gemVoice = pv.name;
    AL.S.settings.voiceSource = 'gemini';
    AL.S.settings.updatedAt = Date.now();
    save();
    AL.pendVoice = null;
    toast('اتظبط صوتك: ' + (pv.label || pv.name));
    speak('تمام، الصوت بقى ' + (pv.label || pv.name) + '.');
    render();
    return;
  }
  /* صوت جهاز */
  AL.S.settings.devVoice = pv.name;
  AL.S.settings.voiceSource = 'device';
  AL.S.settings.updatedAt = Date.now();
  save();
  try { if (AL.N && AL.N.setVoice) AL.N.setVoice(pv.name); } catch (e) {}
  AL.pendVoice = null;
  toast('اتظبط صوتك: ' + (pv.label || pv.name));
  speak('تمام، الصوت بقى ' + (pv.label || pv.name) + '.');
  render();
};

AL.acts['set:cancel'] = () => {
  AL.pendVoice = null;
  toast('لغينا الاختيار');
  speak('لغينا، الصوت زي ما هو.');
  render();
};
/* أول ما يختار صوت من القايمة بيسمعه على طول، عشان يختار اللي يعجبه بأذنه */
AL.acts['set:gemvoice'] = (el) => {
  const v = el && el.value ? el.value : '';
  AL.S.settings.gemVoice = v;
  AL.S.settings.voiceSource = 'gemini';
  save();
  const label = (GEM.filter(([n]) => n === v)[0] || ['', 'الافتراضي'])[1];
  toast(label ? ('الصوت: ' + label) : 'الصوت الافتراضي');
  testVoice();
};
AL.acts['set:gemstop'] = () => { if (AL.stopHook) AL.stopHook(); };
function setGemGroup(g) {
  const list = g === 'm' ? VOICES_M : VOICES_F;
  if (!list.length) return;
  AL.S.settings.gemGender = g;
  /* لو الصوت الحالي من نفس المجموعة بنسيبه، وإلا بنختار أحسن صوت في المجموعة
     (Charon للرجالي) مش أول واحد في القايمة */
  if (VOICE_GENDER[AL.S.settings.gemVoice || ''] !== g) {
    const pref = g === 'm' ? 'Charon' : 'Kore';
    const has = list.filter(([n]) => n === pref)[0];
    AL.S.settings.gemVoice = has ? pref : list[0][0];
  }
  AL.S.settings.updatedAt = Date.now();
  save();
  render();
  const sel = document.getElementById('setGemVoice');
  if (sel) { try { sel.focus(); } catch (e) {} }
  const now = list.filter(([n]) => n === AL.S.settings.gemVoice)[0];
  const gname = g === 'm' ? 'أصوات رجالية' : 'أصوات نسائية';
  toast(gname + ' — ' + list.length + ' صوت');
  speak(gname + '، ' + list.length + ' صوت. الصوت الحالي ' + (now ? now[1] : 'صوت الجهاز') + '. اختار من القايمة وهيتغير على طول.');
  try { testVoice(); } catch (e) {}
}
AL.acts['set:gemg-m'] = () => setGemGroup('m');
AL.acts['set:gemg-f'] = () => setGemGroup('f');
AL.acts['set:voice'] = () => {
  const el = $('#setVoice');
  if (!el) return;
  const name = el.value || '';
  AL.S.settings.voice = name;
  AL.S.settings.updatedAt = Date.now();
  save();
  try { if (AL.N && AL.N.setVoice) AL.N.setVoice(name); } catch (e) {}
  toast('الصوت اتغير');
  speak(TEST_LINE);
};
AL.acts['set:vprev'] = (arg) => {
  const dv = deviceVoices();
  const v = dv[Number(arg)];
  if (!v) return;
  try {
    if (AL.N && AL.N.previewVoice) { AL.N.previewVoice(v.name, 'اللهم صل على محمد. ده صوت الجهاز اللي ممكن تختاره.'); return; }
  } catch (e) {}
  toast('الصوت ده مش متاح للتجربة دلوقتي');
};
function arDeviceVoices() {
  /* الترتيب اللي أمجد طلبه: المصري الأول، وبعده المحلي قبل اللي محتاج نت.
     الترتيب للعرض بس — مفيش أي صوت بيتختار لوحده */
  const rank = (v) => {
    const nm = String(v.name || '').toLowerCase();
    const eg = nm.indexOf('ar-eg') >= 0 || nm.indexOf('ar_eg') >= 0;
    return (eg ? 0 : 10) + (v.net ? 1 : 0);
  };
  return deviceVoices().filter((v) => v && v.arabic)
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (rank(a.v) - rank(b.v)) || (a.i - b.i))
    .map((x) => x.v);
}
AL.acts['set:vpick'] = (arg) => {
  const dv = arDeviceVoices();
  const v = dv[Number(arg)];
  if (!v) return;
  AL.pendVoice = { kind: 'dev', name: v.name, label: v.name };
  render();
  toast('بسمّعك ' + v.name);
  try { if (AL.N && AL.N.previewVoice) { AL.N.previewVoice(v.name, SAMPLE_LINE); return; } } catch (e) {}
  speak(SAMPLE_LINE);
};

AL.acts['set:vapply'] = (arg) => {
  const dv = arDeviceVoices();
  const v = dv[Number(arg)];
  if (!v) return;
  AL.S.settings.devVoice = v.name;
  AL.S.settings.updatedAt = Date.now();
  save();
  try { if (AL.N && AL.N.setVoice) AL.N.setVoice(v.name); } catch (e) {}
  toast('اتختار: ' + devLabel(v));
  render();
  speak('تمام، الصوت ده اتختار. هقرا بيه من دلوقتي.');
};
AL.acts['set:out'] = () => {
  if (!confirm('تسجل خروجك؟ كتبك وملاحظاتك هتفضل على الجهاز.')) return;
  AL.S.user.name = ''; AL.S.seen = {}; save(); AL.S.screen = 'home'; render();
};
AL.acts['acct:open'] = () => {
  if (AL.acctHook && AL.acctHook.open) AL.acctHook.open();
  else toast('الحساب مش متاح دلوقتي. التطبيق شغال على جهازك عادي.');
};
AL.acts['acct:out'] = async () => {
  if (!confirm('تسجل خروجك من حسابك؟ بياناتك هتفضل على الجهاز، وهترجعلك لما تدخل تاني بنفس البريد.')) return;
  if (AL.acctHook && AL.acctHook.out) await AL.acctHook.out();
  AL.S.session = null;
  AL.S.seen.acct = false;
  AL.signedIn = false;
  save();
  toast('خرجت من الحساب');
  speak('خرجت من الحساب. تقدر تدخل تاني في أي وقت.');
  render();
};
AL.acts['sync:try'] = async () => {
  const b = document.querySelector('[data-act="sync:try"]');
  if (b) { b.disabled = true; b.textContent = 'بجرب…'; }
  await tryNow();
  paint();
  const b2 = document.querySelector('[data-act="sync:try"]');
  if (b2) { b2.disabled = false; b2.textContent = 'جرّب المزامنة دلوقتي'; }
};
AL.acts['set:tts-test'] = () => speak(TEST_LINE);
AL.acts['set:tts-settings'] = () => { if (AL.N && AL.N.openTtsSettings) AL.N.openTtsSettings(); else toast('ده بيتظبط من إعدادات الجهاز: اللغة ثم تحويل النص إلى كلام.'); };
AL.acts['set:tts-stop'] = () => { stopSpeak(); };
function cleanKey(raw) {
  return String(raw || '')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/[\s\r\n\t]+/g, '')
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
}
AL.acts['set:notif'] = () => {
  if (AL.N && AL.N.notifyNow) { AL.N.notifyNow('Amgad Library', 'الإشعارات شغالة. هبعتلك نتيجة الامتحان هنا.', 'test'); toast('اتبعت الإشعارات'); }
  else if (AL.N && AL.N.notifyLater) { AL.N.notifyLater(1, 'Amgad Library', 'الإشعارات شغالة.', 'test'); toast('هيجيلك إشعار بعد دقيقة'); }
  else toast('الإشعارات على الموبايل بس.');
};
AL.acts['set:help'] = () => speak('التطبيق فيه مكتبتك، والمساعد، وغرفة اللايف، والامتحان، والبحث. من غير نت برضه شغال، ما عدا البحث.');
AL.acts['set:clear'] = async () => {
  const cloudOn = !!(AL.cloud && AL.cloud.on);
  const msg = cloudOn
    ? 'تمسح كل الكتب والملاحظات والنتايج من الجهاز ومن حسابك على النت؟ مش هينفع ترجعهم.'
    : 'تمسح كل الكتب والملاحظات والنتايج من الجهاز؟ مش هينفع ترجعهم.';
  if (!confirm(msg)) return;
  if (cloudOn) await wipeCloud();
  localStorage.removeItem('amgad.v13');
  location.reload();
};

/* ---------- plan (pomodoro) ---------- */
AL.screens.tools = () => {
  const p = AL.S.plan;
  const m = Math.floor(p.left / 60), s = p.left % 60;
  const tasks = (AL.S.tasks = AL.S.tasks || []);
  const left = tasks.filter((t) => !t.done).length;
  return `<div class="section-title"><i class="bar"></i>خطة اليوم</div>
  <div class="card stack" style="text-align:center">
    <div class="muted tiny">${p.mode === 'focus' ? 'وقت التركيز' : 'وقت الراحة'}</div>
    <div class="scorebig" id="pomo">${m}:${String(s).padStart(2, '0')}</div>
    <div class="row">
      <button class="btn primary grow" data-act="plan:toggle">${p.running ? 'إيقاف مؤقت' : 'ابدأ'}</button>
      <button class="btn" data-act="plan:reset">إعادة</button>
    </div>
    <p class="muted tiny">25 دقيقة تركيز، 5 دقايق راحة. الصوت بيقولك لما الوقت يخلص.</p>
  </div>
  <div class="section-title"><i class="bar"></i>مهام النهارده</div>
  <div class="card stack">
    <div class="field"><label for="taskIn">مهمة جديدة</label>
      <input id="taskIn" type="text" placeholder="مثال: أراجع باب الطهارة" aria-label="مهمة جديدة" /></div>
    <button class="btn primary wide" data-act="task:add">ضيف المهمة</button>
  </div>
  <div class="stack">${tasks.length ? tasks.map((t, i) => `
    <div class="card tight">
      <div class="row">
        <button class="btn sm ${t.done ? 'ghost' : 'primary'}" data-act="task:done:${i}" aria-label="${t.done ? 'شيل علامة الخلاص' : 'علّم إنها خلصت'}">${t.done ? 'خلصت ✔' : 'علّم'}</button>
        <span class="small grow" style="margin:0 10px;${t.done ? 'text-decoration:line-through;opacity:.65' : ''}">${esc(t.text)}</span>
        <button class="btn sm ghost" data-act="task:say:${i}" aria-label="اسمع المهمة">🔊</button>
        <button class="btn sm danger" data-act="task:del:${i}" aria-label="احذف المهمة">حذف</button>
      </div>
    </div>`).join('') : '<div class="empty">مفيش مهام النهارده. ضيف اللي عايز تخلصه.</div>'}</div>
  <p class="muted tiny">${tasks.length ? 'باقي ' + left + ' مهمة من ' + tasks.length + '.' : 'المهام بتتحفظ على جهازك.'}</p>
  <div class="section-title"><i class="bar"></i>روابط سريعة</div>
  <div class="quick">
    <button data-act="nav:cards">${ICON.cards}<span>بطاقات</span></button>
    <button data-act="nav:notes">${ICON.book}<span>ملاحظاتي</span></button>
    <button data-act="nav:exam">${ICON.exam}<span>امتحان</span></button>
    <button data-act="nav:home">${ICON.home}<span>مكتبتي</span></button>
  </div>`;
};

AL.acts['task:add'] = () => {
  const v = (($('#taskIn') || {}).value || '').trim();
  if (!v) { toast('اكتب المهمة الأول'); return; }
  AL.S.tasks = AL.S.tasks || [];
  AL.S.tasks.unshift({ id: 't' + Date.now().toString(36), text: v, done: false, at: Date.now() });
  save(); toast('اتضافت'); speak('اتضافت'); render();
};
AL.acts['task:done'] = (i) => {
  const t = (AL.S.tasks || [])[Number(i)];
  if (!t) return;
  t.done = !t.done; save();
  if (t.done) speak('خلصت. برافو عليك.');
  render();
};
AL.acts['task:del'] = (i) => {
  AL.S.tasks = AL.S.tasks || [];
  AL.S.tasks.splice(Number(i), 1); save(); toast('اتحذفت'); render();
};
AL.acts['task:say'] = (i) => {
  const t = (AL.S.tasks || [])[Number(i)];
  if (t) speak((t.done ? 'خلصت: ' : 'لسه: ') + t.text);
};

AL.acts['plan:toggle'] = () => {
  AL.S.plan.running = !AL.S.plan.running;
  if (AL.S.plan.running && AL.S.plan.left <= 0) AL.S.plan.left = 25 * 60;
  save(); render();
};
AL.acts['plan:reset'] = () => { AL.S.plan = { running: false, left: 25 * 60, mode: 'focus' }; save(); render(); };

let lastTick = 0;
const baseTick = AL.tick;
AL.tick = () => {
  if (baseTick) baseTick();
  const p = AL.S.plan;
  if (!p.running) return;
  const now = Math.floor(Date.now() / 1000);
  if (now === lastTick) return;
  lastTick = now;
  p.left -= 1;
  if (p.left <= 0) {
    p.running = false;
    if (p.mode === 'focus') { p.mode = 'rest'; p.left = 5 * 60; speak('خلص وقت التركيز. خد راحة خمس دقايق.'); }
    else { p.mode = 'focus'; p.left = 25 * 60; speak('خلصت الراحة. نرجع نذاكر.'); }
    save();
  }
  const el = $('#pomo');
  if (el) { const m = Math.floor(p.left / 60), s = p.left % 60; el.textContent = `${m}:${String(s).padStart(2, '0')}`; }
};

/* ---------- notes ---------- */
AL.screens.notes = () => `<div class="section-title"><i class="bar"></i>ملاحظاتي</div>
  <div class="card stack">
    <div class="field"><label for="noteIn">ملاحظة جديدة</label>
      <textarea id="noteIn" placeholder="اكتب ملاحظة أو فكرة…"></textarea></div>
    <button class="btn primary wide" data-act="note:add">حفظ الملاحظة</button>
  </div>
  <div class="stack">${AL.S.notes.length ? AL.S.notes.map((n, i) => `
    <div class="card tight">
      <div class="row"><span class="muted tiny grow">${new Date(n.at).toLocaleString('ar-EG-u-nu-latn')}</span>
        <button class="btn sm ghost" data-act="note:say:${i}" aria-label="اسمع">🔊</button>
        <button class="btn sm danger" data-act="note:del:${i}" aria-label="احذف">حذف</button></div>
      <p class="small" style="margin-top:6px;white-space:pre-wrap">${esc(n.text)}</p>
    </div>`).join('') : '<div class="empty">مفيش ملاحظات لسه.</div>'}</div>
  ${AL.S.notes.length ? '<button class="btn wide ghost" data-act="note:export">انسخ كل الملاحظات</button>' : ''}`;

AL.acts['note:add'] = () => {
  const v = ($('#noteIn').value || '').trim();
  if (!v) { toast('اكتب حاجة الأول'); return; }
  AL.S.notes.unshift({ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: v, at: Date.now() });
  save(); toast('اتحفظت'); render();
};
AL.acts['note:del'] = (i) => {
  const n = AL.S.notes[Number(i)];
  if (n && n.id) tombAdd('notes', n.id);
  AL.S.notes.splice(Number(i), 1); save(); render();
};
AL.acts['note:say'] = (i) => { const n = AL.S.notes[Number(i)]; if (n) speak(n.text); };
AL.acts['note:export'] = () => {
  const t = AL.S.notes.map((n) => '• ' + n.text).join('\n');
  if (AL.N && AL.N.copyText) { AL.N.copyText(t); toast('اتنسخوا'); }
  else toast('النسخ على الموبايل بس');
};

/* سرعة القراءة وصوت الجهاز */
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el || !el.id) return;
  if (el.id === 'setRate') {
    AL.S.settings.rate = Number(el.value) || 1;
    AL.S.settings.updatedAt = Date.now();
    save();
    toast('السرعة اتغيرت');
    speak(TEST_LINE);
  }
  if (el.id === 'setVoice') {
    AL.acts['set:voice']();
  }
  if (el.id === 'setGemVoice') {
    AL.S.settings.gemVoice = el.value || '';
    AL.S.settings.updatedAt = Date.now();
    save();
    const now = GEM.filter(([n]) => n === el.value)[0];
    toast(el.value ? 'الصوت بقى ' + (now ? now[1] : el.value) : 'رجعت للصوت الافتراضي بتاع لهجتك');
    speak(el.value ? 'تمام، الصوت بقى ' + (now ? now[1] : '') : 'تمام، رجعت للصوت الافتراضي.');
  }
  if (el.id === 'setSource') {
    AL.S.settings.voiceSource = el.value || 'gemini';
    AL.S.settings.updatedAt = Date.now();
    save();
    const label = el.value === 'translate' ? 'صوت جوجل الترجمة' : (el.value === 'device' ? 'صوت الجهاز' : 'صوت جوجل الجميل');
    toast('الصوت الأساسي بقى ' + label);
    speak('تمام، الصوت الأساسي بقى ' + label);
  }
  if (el.id === 'setOwn') {
    const on = el.value === '1';
    AL.S.settings.ownVoice = on;
    AL.S.settings.updatedAt = Date.now();
    save();
    toast(on ? 'هستعمل المقاطع اللي سجلتها' : 'رجعت لأصوات جوجل والجهاز');
    speak(on ? 'تمام، هستعمل المقاطع المسجلة' : 'تمام، رجعت لصوت جوجل');
    render();
  }
  if (el.id === 'setDialect') {
    AL.S.settings.dialect = el.value || 'eg';
    AL.S.settings.gemVoice = '';
    AL.S.settings.updatedAt = Date.now();
    save();
    const lab = (DIALECTS.filter(([id]) => id === AL.S.settings.dialect)[0] || ['', 'مصري'])[1];
    toast('اللهجة بقت ' + lab);
    speak('تمام، هتكلم ' + lab + ' من دلوقتي.');
    render();
  }
});


/* ---------- تواصل معنا ---------- */
AL.acts['set:perms'] = () => {
  try {
    if (AL.N && AL.N.requestPermission) { AL.N.requestPermission('all'); toast('هطلب منك الأذونات واحدة واحدة'); speak('هطلب منك الأذونات واحدة واحدة.'); }
    else { toast('الأذونات بتتظبط من إعدادات الموبايل'); speak('الأذونات بتتظبط من إعدادات الموبايل.'); }
  } catch (e) { toast('الأذونات بتتظبط من إعدادات الموبايل'); }
};

AL.acts['app:contact'] = () => {
  const text = 'السلام عليكم أمجد، عندي سؤال عن تطبيق Amgad Library.';
  const url = 'https://wa.me/201024847509?text=' + encodeURIComponent(text);
  try { if (AL.N && AL.N.openUrl) { AL.N.openUrl(url); return; } } catch (e) {}
  try { window.open(url, '_blank'); } catch (e) {}
};

