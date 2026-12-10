/* Amjad Library 4.16 — أدوات: صورة من وصف، تعديل صورة، سكريبت فيديو
   كل حاجة هنا بتقول الحقيقة: لو جوجل رفضت، بنقول سبب الرفض بالعربي
   بدل ما نسيب الشاشة ساكتة أو نوهم إن فيه صورة اتولدت. */
import { AL, save, render, toast, speak, esc } from './core.js';
import { gemKeyEff } from './ai.js';

const IMG_MODEL = 'gemini-2.5-flash-image';
const TXT_MODEL = 'gemini-3.5-flash-lite';

export const IMG_QUOTA_MSG = 'جوجل رفضت توليد الصورة: الحد المجاني لتوليد الصور على حسابك صفر. يعني التوليد مش متاح دلوقتي، ومش هينفع غير لما يتحوّل الحساب لخطة مدفوعة. مش هقولك الصورة جاهزة وهي مش موجودة.';

const T = () => (AL.tools = AL.tools || { busy: '', img: '', note: '', script: '', edit: { src: '', out: '', bright: 0, rot: 0 } });

function gemCall(model, body, ms) {
  const key = gemKeyEff();
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key);
  const payload = JSON.stringify(body);
  if (AL.N && AL.N.gemPost) {
    return new Promise((resolve, reject) => {
      const id = 'tl' + Math.random().toString(36).slice(2);
      AL.gemWait = AL.gemWait || {};
      const timer = setTimeout(() => { delete AL.gemWait[id]; reject(new Error('timeout')); }, ms || 90000);
      AL.gemWait[id] = (status, text) => { clearTimeout(timer); if (status === 200) resolve(text); else reject(new Error('http' + status)); };
      try { AL.N.gemPost(url, '', payload, id); } catch (e) { clearTimeout(timer); delete AL.gemWait[id]; reject(e); }
    });
  }
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload })
    .then((r) => r.text().then((t) => { if (!r.ok) throw new Error('http' + r.status); return t; }));
}

function partsOf(raw) {
  try {
    const j = JSON.parse(raw);
    const c = (j.candidates || [])[0] || {};
    return (c.content && c.content.parts) || [];
  } catch (e) { return []; }
}

function imageOf(raw) {
  const parts = partsOf(raw);
  for (const p of parts) {
    const d = p.inlineData || p.inline_data || null;
    if (d && d.data) return 'data:' + (d.mimeType || d.mime_type || 'image/png') + ';base64,' + d.data;
  }
  return '';
}

function textOf(raw) {
  return partsOf(raw).map((p) => p.text || '').join(' ').trim();
}

function whyFail(e) {
  const m = String((e && e.message) || '');
  if (/http429/.test(m)) return IMG_QUOTA_MSG;
  if (/http403/.test(m)) return 'جوجل رفضت الطلب: الحساب مش مسموح له بالتوليد. لو عايزها، لازم تتفعّل في حساب جوجل بتاعك.';
  if (/http400|http404/.test(m)) return 'جوجل مش بتدعم توليد الصور على الحساب ده. مش هقدر أعملك صورة من الوصف.';
  if (/timeout/.test(m)) return 'الطلب خد وقت أطول من المسموح. جرّب تاني بعد شوية.';
  return 'مش عارف أوصل لجوجل دلوقتي. اتأكد من النت وجرّب تاني.';
}

/* ---------- الشاشة ---------- */
AL.screens.studio = () => {
  const t = T();
  const busy = t.busy === 'img' ? '<p class="small" role="status" aria-live="polite">بجهّز الصورة… استنى شوية.</p>' : '';
  const note = t.note ? `<p class="small" role="status" aria-live="polite">${esc(t.note)}</p>` : '';
  const img = t.img
    ? `<img id="toolImg" src="${t.img}" alt="الصورة اللي اتولدت" style="width:100%;border-radius:14px;margin-top:8px" />
       <div class="row wrap" style="margin-top:8px"><button class="btn sm primary" data-act="tools:imgshare">شارك الصورة</button></div>`
    : '';
  const ed = t.edit;
  const edOut = ed.out
    ? `<img src="${ed.out}" alt="الصورة بعد التعديل" style="width:100%;border-radius:14px;margin-top:8px" />
       <div class="row wrap" style="margin-top:8px"><button class="btn sm primary" data-act="tools:editshare">شارك الصورة المعدّلة</button></div>`
    : '';
  const script = t.script
    ? `<div class="card stack" style="margin-top:8px">
        <div class="section-title" style="margin:0"><i class="bar"></i>سكريبت ومشاهد</div>
        <p class="small muted" style="margin:0">ده سكريبت مكتوب، مش فيديو متولّد. تقدر تسجّله بنفسك أو تبعته لحد يسجّله.</p>
        <pre id="toolScript" class="small" style="white-space:pre-wrap;margin:0">${esc(t.script)}</pre>
        <div class="row wrap"><button class="btn sm primary" data-act="tools:videoshare">شارك السكريبت</button>
        <button class="btn sm" data-act="tools:videosay">اسمع السكريبت</button></div>
      </div>`
    : '';
  return `<div class="section-title"><i class="bar"></i>أدوات</div>
  <div class="card stack">
    <b>صورة من وصف</b>
    <p class="small muted" style="margin:0">اكتب اللي عايزه في الصورة، وأنا أحاول أعملها من حسابك في جوجل.</p>
    <input id="toolImgP" type="text" placeholder="مثال: قطة صغيرة قاعدة على مكتب" aria-label="وصف الصورة" />
    <div class="row wrap"><button class="btn primary" data-act="tools:imggen">اعمل الصورة</button>
    <button class="btn sm" data-act="tools:imgsay">اسمع النتيجة</button></div>
    ${busy}${note}${img}
  </div>
  <div class="card stack">
    <b>عدّل صورة</b>
    <p class="small muted" style="margin:0">اختار صورة من جهازك، وأنا أفتّحها أو أغمّقها أو ألفّها، وبعدين تشاركها.</p>
    <input id="toolEditFile" type="file" accept="image/*" aria-hidden="true" tabindex="-1" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;left:-9999px" />
    <button class="btn" data-act="tools:pick" aria-label="اختار صورة من جهازك تعدّلها">اختار صورة من جهازك</button>
    <div class="row wrap">
      <button class="btn sm" data-act="tools:bright">أفتح</button>
      <button class="btn sm" data-act="tools:dark">أغمق</button>
      <button class="btn sm" data-act="tools:rotate">لفّها</button>
      <button class="btn sm" data-act="tools:editreset">ارجّعها زي ما كانت</button>
    </div>
    <p class="small" id="toolEditState" role="status" aria-live="polite">${ed.src ? 'الصورة اتظبطت. التعديلات تحت.' : 'لسه مفيش صورة.'}</p>
    ${edOut}
  </div>
  <div class="card stack">
    <b>فيديو</b>
    <p class="small muted" style="margin:0">جوجل مش بتسمح بتوليد فيديو على الخطة المجانية، فبدل ما أدّعي إني بعمل فيديو، بكتبلك سكريبت ومشاهد جاهزة للتصوير.</p>
    <input id="toolVidP" type="text" placeholder="موضوع الفيديو" aria-label="موضوع الفيديو" />
    <div class="row wrap"><button class="btn primary" data-act="tools:video">اعمل السكريبت</button>
      <button class="btn sm" data-act="crew:open:video">كلم وكيل الفيديو</button></div>
    <p class="muted tiny" style="margin:0" id="vidAgentNote">${esc((AL.videoAgentNote && AL.videoAgentNote()) || 'موديل الفيديو محتاج مفتاح مدفوع. التطبيق بيكتب السكريبت والمشاهد، ومش بيعمل الفيديو.')}</p>
    ${t.busy === 'vid' ? '<p class="small" role="status" aria-live="polite">بكتب السكريبت…</p>' : ''}
    ${script}
  </div>
  <div class="card stack">
    <b>اطلب فيديو</b>
    <p class="small muted" style="margin:0">الأسعار: فيلم ٣٠ دقيقة ٩٥٠ جنيه، وفيلم ٣٥–٤٠ دقيقة ١٠٥٠ جنيه، وفيلم ساعتين ١٦٠٠ جنيه، وخطة شهرية فيديو دقيقة كل يوم ١٠٠٠ جنيه. مقاطع ٥–١٥ ثانية مجانية.</p>
    <div class="field"><label for="vidKind">نوع الطلب</label>
      <select id="vidKind" aria-label="نوع الطلب">
        <option value="30">فيلم ٣٠ دقيقة — ٩٥٠ جنيه</option>
        <option value="40">فيلم ٣٥–٤٠ دقيقة — ١٠٥٠ جنيه</option>
        <option value="120">فيلم ساعتين — ١٦٠٠ جنيه</option>
        <option value="month">خطة شهرية: فيديو دقيقة كل يوم — ١٠٠٠ جنيه</option>
        <option value="clip">مقطع قصير ٥–١٥ ثانية — مجاني</option>
      </select></div>
    <div class="field"><label for="vidTopic">موضوع الفيديو</label>
      <input id="vidTopic" type="text" placeholder="مثال: شرح مبسط لأركان الإسلام" aria-label="موضوع الفيديو" /></div>
    <div class="row wrap"><button class="btn primary" data-act="tools:vidorder">ابعت الطلب على واتساب</button></div>
    <p class="muted tiny" style="margin:0">الطلب بيوصل لأمجد كامل: النوع والسعر والموضوع. التطبيق مش بيعمل الفيديو، ومش بياخد فلوس لوحده.</p>
  </div>`;
};

AL.after.studio = () => {
  const f = document.getElementById('toolEditFile');
  if (!f || f.__bound) return;
  f.__bound = true;
  f.addEventListener('change', () => {
    const file = f.files && f.files[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const t = T();
        t.edit.src = String(rd.result);
        t.edit.out = '';
        t.edit.bright = 0;
        t.edit.rot = 0;
        t.edit.w = im.width;
        t.edit.h = im.height;
        drawEdit();
        toast('الصورة اتفتحت');
        speak('الصورة اتفتحت. اختار أفتح أو أغمق أو لفّها.');
      };
      im.onerror = () => { toast('مش عارف أفتح الصورة دي'); speak('مش عارف أفتح الصورة دي.'); };
      im.src = String(rd.result);
    };
    rd.onerror = () => toast('مش عارف أقرا الملف');
    rd.readAsDataURL(file);
  });
};

function drawEdit() {
  const t = T();
  const e = t.edit;
  if (!e.src) return;
  const im = new Image();
  im.onload = () => {
    const rot = ((e.rot % 360) + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const w = swap ? im.height : im.width;
    const h = swap ? im.width : im.height;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.translate(w / 2, h / 2);
    cx.rotate((rot * Math.PI) / 180);
    cx.filter = 'brightness(' + Math.max(0.3, Math.min(2, 1 + e.bright / 100)) + ')';
    cx.drawImage(im, -im.width / 2, -im.height / 2);
    try { e.out = cv.toDataURL('image/png'); } catch (err) { e.out = ''; }
    render();
    const st = document.getElementById('toolEditState');
    if (st) st.textContent = 'الصورة اتظبطت. التعديلات تحت.';
  };
  im.onerror = () => { toast('مش عارف أعدّل الصورة'); };
  im.src = e.src;
}

/* ---------- أفعال ---------- */
AL.acts['tools:imggen'] = async () => {
  const t = T();
  const el = document.getElementById('toolImgP');
  const p = ((el && el.value) || '').trim();
  if (!p) { toast('اكتب وصف الصورة الأول'); speak('اكتب وصف الصورة الأول.'); return; }
  t.busy = 'img'; t.note = ''; t.img = ''; render();
  try {
    const raw = await gemCall(IMG_MODEL, {
      contents: [{ role: 'user', parts: [{ text: 'اعمل صورة: ' + p }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }, 90000);
    const data = imageOf(raw);
    if (data) {
      t.img = data;
      t.note = 'الصورة جاهزة تحت. تقدر تشاركها.';
      t.busy = ''; render();
      speak('الصورة جاهزة.');
      return;
    }
    const txt = textOf(raw);
    t.note = txt ? ('جوجل ردت بكلام بس، مفيش صورة اتولدت: ' + txt.slice(0, 160)) : 'جوجل مارجعتش صورة. جرّب تاني.';
  } catch (e) {
    t.note = whyFail(e);
  }
  t.busy = ''; render();
  speak(t.note);
};

AL.acts['tools:imgsay'] = () => {
  const t = T();
  if (t.note) { speak(t.note); return; }
  if (t.img) { speak('الصورة جاهزة تحت. تقدر تشاركها.'); return; }
  speak('لسه مفيش صورة. اكتب وصف الأول واضغط اعمل الصورة.');
};

AL.acts['tools:imgshare'] = () => {
  const t = T();
  if (!t.img) { toast('مفيش صورة تشاركها'); return; }
  try {
    if (AL.N && AL.N.shareImageBase64) { AL.N.shareImageBase64(t.img, 'amgad-image.png'); return; }
  } catch (e) {}
  toast('المشاركة مش متاحة هنا');
};

AL.acts['tools:pick'] = () => {
  const f = document.getElementById('toolEditFile');
  if (!f) { toast('مش لاقي زرار الصورة'); return; }
  try { f.click(); } catch (e) { toast('مش عارف أفتح صور الجهاز'); }
};

AL.acts['tools:bright'] = () => { const e = T().edit; if (!e.src) { toast('اختار صورة الأول'); speak('اختار صورة الأول.'); return; } e.bright = Math.min(60, e.bright + 20); drawEdit(); };
AL.acts['tools:dark'] = () => { const e = T().edit; if (!e.src) { toast('اختار صورة الأول'); speak('اختار صورة الأول.'); return; } e.bright = Math.max(-60, e.bright - 20); drawEdit(); };
AL.acts['tools:rotate'] = () => { const e = T().edit; if (!e.src) { toast('اختار صورة الأول'); speak('اختار صورة الأول.'); return; } e.rot = (e.rot + 90) % 360; drawEdit(); };
AL.acts['tools:editreset'] = () => { const e = T().edit; if (!e.src) { toast('مفيش صورة'); return; } e.bright = 0; e.rot = 0; drawEdit(); toast('رجّعتها زي ما كانت'); };
AL.acts['tools:editshare'] = () => {
  const e = T().edit;
  if (!e.out) { toast('مفيش صورة معدّلة'); return; }
  try { if (AL.N && AL.N.shareImageBase64) { AL.N.shareImageBase64(e.out, 'amgad-edit.png'); return; } } catch (err) {}
  toast('المشاركة مش متاحة هنا');
};

AL.acts['tools:video'] = async () => {
  const t = T();
  const el = document.getElementById('toolVidP');
  const p = ((el && el.value) || '').trim();
  if (!p) { toast('اكتب موضوع الفيديو الأول'); speak('اكتب موضوع الفيديو الأول.'); return; }
  t.busy = 'vid'; render();
  const prompt = 'اكتب سكريبت فيديو قصير جدًا بالعامية المصرية عن: ' + p + '\n' +
    'قسّمه ٤ مشاهد. كل مشهد: رقم المشهد، اللي بيظهر في الصورة، والكلام اللي يتقال بالظبط. ' +
    'اكتب بالعربي بس من غير أي كلمة إنجليزية، وفي الآخر جملة واحدة عن المدة المتوقعة.';
  try {
    const raw = await gemCall(TXT_MODEL, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6, maxOutputTokens: 700 },
    }, 60000);
    const txt = textOf(raw);
    t.script = txt || 'مش عارف أكتب السكريبت دلوقتي. جرّب تاني.';
  } catch (e) {
    t.script = /timeout/.test(String(e && e.message)) ? 'الطلب خد وقت أطول من المسموح. جرّب تاني.' : 'مش عارف أوصل لجوجل دلوقتي. اتأكد من النت وجرّب تاني.';
  }
  t.busy = ''; render();
  speak(t.script.slice(0, 200));
};

AL.acts['tools:videoshare'] = () => {
  const t = T();
  if (!t.script) { toast('مفيش سكريبت'); return; }
  const txt = 'سكريبت فيديو (مش فيديو متولّد):\n\n' + t.script;
  try { if (AL.N && AL.N.shareText) { AL.N.shareText(txt); return; } } catch (e) {}
  try { if (navigator.share) { navigator.share({ text: txt }).catch(() => {}); return; } } catch (e) {}
  toast('مش عارف أشارك');
};

AL.acts['tools:videosay'] = () => { const t = T(); if (t.script) speak(t.script); };

export const VID_PRICES = {
  '30': { label: 'فيلم ٣٠ دقيقة', price: '٩٥٠ جنيه' },
  '40': { label: 'فيلم ٣٥–٤٠ دقيقة', price: '١٠٥٠ جنيه' },
  '120': { label: 'فيلم ساعتين', price: '١٦٠٠ جنيه' },
  month: { label: 'خطة شهرية: فيديو دقيقة كل يوم', price: '١٠٠٠ جنيه في الشهر' },
  clip: { label: 'مقطع قصير ٥–١٥ ثانية', price: 'مجاني' },
};

export function vidOrderText(kind, topic) {
  const k = VID_PRICES[kind] || VID_PRICES['30'];
  const th = String(topic || '').trim() || '(لسه مش محدد)';
  return 'طلب فيديو من تطبيق مكتبة أمجد\n' +
    'النوع: ' + k.label + '\n' +
    'السعر: ' + k.price + '\n' +
    'الموضوع: ' + th + '\n' +
    'ملاحظة: التطبيق بيكتب السكريبت، والتنفيذ بيتسلّم يدوي.';
}

AL.acts['tools:vidorder'] = () => {
  const k = (document.getElementById('vidKind') || {}).value || '30';
  const topic = ((document.getElementById('vidTopic') || {}).value || '').trim();
  if (!topic) { toast('اكتب موضوع الفيديو الأول'); speak('اكتب موضوع الفيديو الأول.'); return; }
  const txt = vidOrderText(k, topic);
  try {
    if (AL.N && AL.N.openUrl) {
      const num = (AL.payNumber || '01024847509').replace(/[^0-9]/g, '');
      const intl = '20' + num.replace(/^0+/, '');
      AL.N.openUrl('https://wa.me/' + intl + '?text=' + encodeURIComponent(txt));
      toast('الطلب اتفتح على واتساب');
      speak('الطلب اتفتح على واتساب. ابعت الرسالة وهيوصل لأمجد.');
      return;
    }
  } catch (e) {}
  try { if (AL.N && AL.N.copyText) { AL.N.copyText(txt); toast('الطلب اتنسخ. ابعته على واتساب.'); speak('الطلب اتنسخ.'); return; } } catch (e) {}
  toast('مش قادر أفتح واتساب');
};
