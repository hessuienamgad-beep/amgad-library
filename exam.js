/* Amgad Library 4.16 — exam, flashcards, search */
import { AL, $, esc, uid, save, render, go, toast, speak, dictate, ICON } from './core.js';
import { sentences, keywords, normalize, currentBook, book, pages, readTextSmart, pdfText, isPdf } from './books.js';
import { webSearchChain } from './search.js';
import { newsAll, viaWorker } from './ai.js';
import { left, bump } from './paid.js';

const WAIT_MIN = 30;

function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export function genExam(text, want = 20) {
  const all = sentences(text).map((x) => String(x || '').trim()).filter((x) => x.length >= 35);
  const norm = all.map((x) => normalize(x));
  const kws = keywords(text, 500).filter((w) => w.length >= 3);
  const mcq = [], tf = [], essay = [];
  const usedQ = new Set();

  /* ---------- اختياري: كل جملة فيها كلمة مفتاحية = سؤال محتمل ---------- */
  const pairs = [];
  all.forEach((s, i) => {
    if (s.length > 340) return;
    kws.forEach((k) => { if (k.length >= 4 && norm[i].includes(k)) pairs.push({ s, i, k }); });
  });
  shuffle(pairs);
  for (const p of pairs) {
    if (mcq.length >= want) break;
    const others = kws.filter((x) => x !== p.k && !norm[p.i].includes(x));
    if (others.length < 3) continue;
    const blank = p.s.replace(p.k, '…………');
    if (blank === p.s) continue;
    const q = 'أكمل: ' + blank;
    if (usedQ.has(q)) continue;
    const opts = shuffle([p.k].concat(shuffle(others).slice(0, 3)));
    mcq.push({ q, opts, a: opts.indexOf(p.k) });
    usedQ.add(q);
  }

  /* ---------- صح أو خطأ: نصفها زي ما هي ونصفها بكلمة أو رقم متغيّر ---------- */
  const order = shuffle(all.map((_, i) => i));
  for (const i of order) {
    if (tf.length >= want) break;
    const s = all[i];
    const inside = kws.filter((k) => k.length >= 4 && norm[i].includes(k));
    const makeFalse = tf.length % 2 === 1;
    let q = s, a = true;
    if (makeFalse) {
      const others = kws.filter((x) => !norm[i].includes(x));
      const num = s.match(/[0-9٠-٩]+/);
      if (inside.length && others.length) {
        const k = inside[0];
        const rep = others[Math.floor(Math.random() * Math.min(others.length, 60))];
        q = s.replace(k, rep);
        a = q === s;
      } else if (num) {
        const n = String(Number(num[0].replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) + 1 + Math.floor(Math.random() * 9));
        q = s.replace(num[0], n);
        a = q === s;
      } else { continue; }
      if (q === s) continue;
    }
    const key = q.slice(0, 90);
    if (usedQ.has(key)) continue;
    usedQ.add(key);
    tf.push({ q, a });
  }

  /* لو لسه ناقص: نكمّل من نفس الجمل بتبديل كلمة */
  if (tf.length < want) {
    for (const i of shuffle(all.map((_, i2) => i2))) {
      if (tf.length >= want) break;
      const s2 = all[i];
      const inside = kws.filter((k) => k.length >= 4 && norm[i].includes(k));
      const others = kws.filter((x) => !norm[i].includes(x));
      if (!inside.length || !others.length) continue;
      const rep = others[Math.floor(Math.random() * Math.min(others.length, 60))];
      const q2 = s2.replace(inside[0], rep);
      if (q2 === s2) continue;
      tf.push({ q: q2, a: false });
    }
  }

  /* ---------- مقالي: من نفس الجمل، بجذع مختلف كل مرة ---------- */
  const pool = shuffle(all.slice()).concat(shuffle(all.slice()));
  for (const s of pool) {
    if (essay.length >= want) break;
    let stem = s.slice(0, 150);
    if (usedQ.has('E' + stem)) stem = s.slice(30, 190);
    if (usedQ.has('E' + stem)) continue;
    usedQ.add('E' + stem);
    essay.push({ q: 'اشرح بالتفصيل: ' + stem, model: s });
  }

  if (!mcq.length && !tf.length && !essay.length && all.length) {
    essay.push({ q: 'اشرح بالتفصيل: ' + all[0].slice(0, 150), model: all[0] });
  }
  return { mcq, tf, essay };
}

const EXAM_MIN = 60;

function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `باقي ${m}:${String(s).padStart(2, '0')}`;
}

AL.screens.exam = () => {
  const ex = AL.exam;
  const running = ex.qs && ex.qs.length && !ex.submitted;
  const res = AL.S.results[0];
  const bk = currentBook();
  const uf = AL.examFile || null;
  if (ex.grading) return `<div class="section-title"><i class="bar"></i>الامتحان</div>
    <div class="card stack" style="text-align:center">
      <div style="font-size:44px">📝</div>
      <h2>بصحح امتحانك…</h2>
      <p class="muted small">الاختياري والصح والخطأ اتصححوا على طول. المقالي بياخد دقيقة أو دقيقتين، وبقرا إجاباتك واحدة واحدة.</p>
    </div>`;
  if (running) return examForm();
  return `<div class="section-title"><i class="bar"></i>الامتحان</div>
  <div class="card stack">
    <label class="btn primary wide big" style="position:relative;overflow:hidden">
      <input id="examFile" type="file" accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/*" style="position:absolute;inset:0;opacity:0" aria-label="ارفع الكتاب" />
      ارفع الكتاب
    </label>
    <p class="muted small" id="examFileState">${uf && uf.name ? 'الملف جاهز: ' + esc(uf.name) : 'اختار ملف من الموبايل: المستندات، الملفات، التنزيلات، أو Drive.'}</p>
  </div>
  ${uf && uf.text ? `<div class="card stack">
    <button class="btn primary wide big" data-act="exam:start">ابدأ الامتحان</button>
    <p class="muted tiny">${uf.qs && uf.qs.length ? 'الملف فيه ' + uf.qs.length + ' سؤال جاهز' : 'هعمل الامتحان من الملف: ' + esc(uf.name)}</p>
  </div>` : ''}
  <div class="card stack">
    <p class="muted small">أو من الكتاب اللي مفتوح في المكتبة: <b>${bk ? esc(bk.name) : 'مفيش كتاب مفتوح'}</b></p>
    <button class="btn wide big" data-act="exam:gen">امتحان من الكتاب المفتوح</button>
  </div>
  ${res && res.revealed ? resultCard(res) : ''}
  ${AL.S.results.length > 1 ? `<div class="section-title"><i class="bar"></i>نتايجي القديمة</div>` + AL.S.results.slice(1, 8).map(oldRow).join('') : ''}`;
};

function oldRow(r) {
  return `<div class="card tight row"><div class="grow"><b>${esc(r.book)}</b><div class="muted tiny">${new Date(r.at).toLocaleString('ar-EG-u-nu-latn')}</div></div>
    <span class="badge">${r.score} من ${r.total}</span></div>`;
}

function resultCard(r) {
  const pct = Math.round((r.score / Math.max(1, r.total)) * 100);
  return `<div class="card stack">
    <div class="row"><b class="grow">نتيجة امتحان ${esc(r.book)}</b><span class="badge">${new Date(r.at).toLocaleString('ar-EG-u-nu-latn')}</span></div>
    <div class="scorebig">${r.score} / ${r.total}</div>
    <div class="progress"><i style="width:${pct}%"></i></div>
    <p class="muted small">الاختياري: ${r.mcq} من ${r.mcqTotal}، الصح والخطأ: ${r.tf} من ${r.tfTotal}، المقالي: ${r.essay} من ${r.essayTotal}</p>
    <p class="muted small">${r.essayNote}</p>
    ${r.sent ? `<p class="muted tiny">${r.sent.confirmed ? 'الورقة اتسلّمت للكنترول' : 'الورقة اتجهزت وجاهزة للتسليم'}، ${new Date(r.sent.at).toLocaleString('ar-EG-u-nu-latn')}</p>` : ''}
    <div class="row wrap">
      <button class="btn sm" data-act="exam:review">راجع الإجابات</button>
      <button class="btn sm soft" data-act="exam:sayres">اسمع النتيجة</button>
      <button class="btn sm primary" data-act="exam:send" aria-label="ابعت ورقة إجابتك">ابعت ورقة إجابتك</button>
    </div>
  </div>`;
}

function examForm() {
  const ex = AL.exam;
  const total = ex.qs.length;
  const done = ex.qs.filter((q) => {
    const a = ex.answers[q.id];
    return a !== undefined && a !== null && String(a).trim() !== '';
  }).length;
  const left = Math.max(0, Math.round(((ex.endsAt || 0) - Date.now()) / 1000));
  return `
  <div class="card tight"><div class="row"><span class="muted small grow" id="examDone">جاوبت ${done} من ${total}</span>
    <span class="badge wait" id="examTimer">${fmt(left)}</span>
    <button class="btn sm" data-act="exam:time" aria-label="اسأل عن الوقت الباقي">الوقت</button>
    <button class="btn sm" data-act="exam:listen" aria-label="استمع إلى الامتحان — يقرا الأسئلة والاختيارات بصوت عالي">استمع إلى الامتحان</button>
    <button class="btn sm ghost" data-act="exam:reset">إلغاء</button></div>
    <div class="progress" id="examBar" style="margin-top:8px"><i style="width:${Math.round((done / Math.max(1, total)) * 100)}%"></i></div></div>
  <div class="stack">${ex.qs.map(qHtml).join('')}</div>
  <button class="btn primary wide big" data-act="exam:submit">سلّم الامتحان</button>`;
}

function qHtml(q, i) {
  const ans = AL.exam.answers[q.id];
  if (q.kind === 'mcq') {
    return `<div class="q"><div class="num">سؤال ${i + 1} — اختياري</div><div class="stem">${esc(q.q)}</div>
      ${q.opts.map((o, j) => `<label class="opt ${ans === j ? 'sel' : ''}">
        <input type="radio" name="${q.id}" data-q="${q.id}" value="${j}" ${ans === j ? 'checked' : ''} />
        <span>${esc(o)}</span></label>`).join('')}</div>`;
  }
  if (q.kind === 'tf') {
    return `<div class="q"><div class="num">سؤال ${i + 1} — صح أم خطأ</div><div class="stem">${esc(q.q)}</div>
      <label class="opt ${ans === 1 ? 'sel' : ''}"><input type="radio" name="${q.id}" data-q="${q.id}" value="1" ${ans === 1 ? 'checked' : ''}/><span>صح</span></label>
      <label class="opt ${ans === 0 ? 'sel' : ''}"><input type="radio" name="${q.id}" data-q="${q.id}" value="0" ${ans === 0 ? 'checked' : ''}/><span>خطأ</span></label></div>`;
  }
  return `<div class="q"><div class="num">سؤال ${i + 1} — مقالي</div><div class="stem">${esc(q.q)}</div>
    <label class="small muted" for="ans-${q.id}">إجابة</label>
    <textarea class="essay" id="ans-${q.id}" aria-label="إجابة السؤال ${i + 1}" data-qt="${q.id}" placeholder="اكتب إجابتك هنا">${esc(ans || '')}</textarea>
    <button class="btn sm ghost" data-act="exam:dict:${q.id}" aria-label="اكتب إجابتك بالصوت">🎤 اتكلم بدل ما تكتب</button></div>`;
}

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.id === 'examFile') { onExamFile(el); return; }
  if (el.dataset && el.dataset.q) {
    AL.exam.answers[el.dataset.q] = Number(el.value);
    AL.exam.updatedAt = Date.now();
    AL.S.examDraft = AL.exam;
    const q = (AL.exam.qs || []).find((x) => x.id === el.dataset.q);
    let said = '';
    if (q && q.kind === 'mcq') said = (q.opts || [])[Number(el.value)] || '';
    else if (q && q.kind === 'tf') said = Number(el.value) === 1 ? 'صح' : 'خطأ';
    save();
    /* مش بنعيد رسم الصفحة كل إجابة: إعادة الرسم بترجّع التركيز والسكرول لأول الشاشة،
       وده في امتحان ٦٠ سؤال بيرمي قارئ الشاشة لأول الصفحة بعد كل سؤال */
    try {
      const box = el.closest ? el.closest('.q') : null;
      if (box) {
        const opts = box.querySelectorAll('label.opt');
        for (let i = 0; i < opts.length; i++) opts[i].classList.toggle('sel', opts[i].contains(el));
      }
      markDone();
    } catch (e) {}
    if (said) speak('اخترت: ' + said);
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.qt) {
    AL.exam.answers[el.dataset.qt] = el.value;
    AL.exam.updatedAt = Date.now();
    AL.S.examDraft = AL.exam;
    save();
    try { markDone(); } catch (x) {}
  }
});

/* عدّاد «جاوبت كام» بيتحدّث في مكانه من غير إعادة رسم */
function markDone() {
  const ex = AL.exam;
  const dn = document.getElementById('examDone');
  if (!ex || !ex.qs || !dn) return;
  const total = ex.qs.length;
  const done = ex.qs.filter((q) => {
    const a = ex.answers[q.id];
    return a !== undefined && a !== null && String(a).trim() !== '';
  }).length;
  dn.textContent = 'جاوبت ' + done + ' من ' + total;
  const bar = document.querySelector('#examBar i');
  if (bar) bar.style.width = Math.round((done / Math.max(1, total)) * 100) + '%';
}


/* ---------- ملف الامتحان: كتاب أو أسئلة جاهزة ---------- */
function looksLikeQuestions(t) {
  const s = String(t || '');
  const qMarks = (s.match(/[؟?]/g) || []).length;
  const numLines = (s.match(/^\s*(?:س(?:ؤال)?\s*\d+\s*[:\-\.]?|\d+\s*[\)\.\-:])\s*/gm) || []).length;
  const optLines = (s.match(/^\s*(?:[أ-يa-dA-D]\s*[\)\.\-]|[\u0623-\u064a]\s*[\)])\s+\S/gm) || []).length;
  const askWords = (s.match(/(اختر|صح أو خطأ|صح ام خطأ|علل|اذكر|وضح|اشرح|ما هو|ما هي|عرّف|عرف|عدد|قارن)/g) || []).length;
  return (numLines >= 3 && (qMarks >= 2 || optLines >= 3 || askWords >= 3)) || (qMarks >= 6 && askWords >= 3);
}

function parseQuestions(t) {
  const lines = String(t || '').replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean);
  const qs = [];
  let cur = null;
  const pushCur = () => {
    if (!cur) return;
    const stem = cur.stem.trim();
    if (stem.length < 8) { cur = null; return; }
    if (cur.opts.length >= 2) {
      let a = -1;
      if (cur.key) {
        const MARK = { 'أ': 0, 'ا': 0, 'إ': 0, 'آ': 0, 'a': 0, '1': 0, 'ب': 1, 'b': 1, '2': 1, 'ج': 2, 'c': 2, '3': 2, 'د': 3, 'd': 3, '4': 3 };
        const compact = String(cur.key).replace(/[^أ-يa-dA-D0-9]/g, '');
        if (compact.length === 1 && Object.prototype.hasOwnProperty.call(MARK, compact)) {
          const idx = MARK[compact];
          if (idx < cur.opts.length) a = idx;
        }
        if (a < 0) {
          const k = normalize(cur.key);
          if (k.length >= 3) {
            cur.opts.forEach((o, i) => {
              const on = normalize(o);
              if (!on) return;
              if (k === on) a = i;
              else if (on.length >= 3 && k.includes(on)) a = i;
              else if (on.length >= 3 && on.includes(k)) a = i;
            });
          }
        }
      }
      const isTF = cur.opts.length === 2 && cur.opts.every((o) => /^(صح|خطأ|صح ام خطا|true|false)$/i.test(normalize(o)) || /صح|خطأ/.test(o));
      if (isTF && a >= 0) qs.push({ id: uid(), kind: 'tf', q: stem, a: /^صح/.test(cur.opts[a]) ? 1 : 0 });
      else if (a >= 0) qs.push({ id: uid(), kind: 'mcq', q: stem, opts: cur.opts.slice(0, 6), a });
      else qs.push({ id: uid(), kind: 'essay', q: stem, model: cur.opts.join(' / ') });
    } else {
      qs.push({ id: uid(), kind: 'essay', q: stem, model: cur.key || '' });
    }
    cur = null;
  };
  const qStart = /^\s*(?:س(?:ؤال)?\s*\d+\s*[:\-\.]?|\d+\s*[\)\.\-]|[•\-*])\s*(.*)$/;
  const optRe = /^\s*(?:[أ-يa-dA-D]\s*[\)\.\-]|\d+\s*[\)\.\-])\s*(.+)$/;
  const keyRe = /^\s*(?:الإجابة|الجواب|الإجابة الصحيحة|الجواب الصحيح|answer)\s*[:\-–]?\s*(.*)$/i;
  for (const line of lines) {
    const km = line.match(keyRe);
    if (km && cur) { cur.key = km[1].trim(); continue; }
    const om = line.match(optRe);
    if (om && cur && !/[؟?]\s*$/.test(om[1])) { cur.opts.push(om[1].trim()); continue; }
    const qm = line.match(qStart);
    if (qm && qm[1] && qm[1].length > 6) { pushCur(); cur = { stem: qm[1], opts: [], key: '' }; continue; }
    if (/[؟?]\s*$/.test(line) && line.length > 12) { pushCur(); cur = { stem: line, opts: [], key: '' }; continue; }
    if (cur && !cur.opts.length && !/[؟?]\s*$/.test(line)) { cur.stem += ' ' + line; continue; }
  }
  pushCur();
  return qs;
}

function startExam(qs, bookId, label, sections) {
  const now = Date.now();
  try { speak('بدأ الوقت. عندك ساعة كاملة، ولو محتاج تعرف الباقي دوس على زرار الوقت.'); } catch (e) {}
  AL.exam = { qs, answers: {}, bookId: bookId || '', submitted: false, startedAt: now, endsAt: now + EXAM_MIN * 60000, grading: false, updatedAt: now, label: label || '', sections: sections || [] };
  AL.S.examDraft = AL.exam;
  save();
}

async function onExamFile(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  const st = document.getElementById('examFileState');
  const say = (m) => { if (st) st.textContent = m; toast(m); };
  say('بقرأ الملف…');
  speak('بقرأ الملف.');
  try {
    let text = '';
    if (await isPdf(f)) {
      text = await pdfText(f, (n, total) => { if (st) st.textContent = 'بستخرج النص… صفحة ' + n + ' من ' + total; });
    } else {
      text = await readTextSmart(f);
    }
    text = String(text || '').replace(/\u0000/g, '').trim();
    if (text.length < 60) {
      say('الملف مفيهوش نص كفاية. جرّب ملف فيه نص، أو الصق الأسئلة.');
      speak('الملف مفيهوش نص كفاية.');
      return;
    }
    const nm = (f.name || 'ملف').replace(/\.[a-z0-9]+$/i, '');
    const qs = looksLikeQuestions(text) ? parseQuestions(text) : [];
    AL.examFile = { name: nm, text: text, qs: qs.length ? qs : null, at: Date.now() };
    const line = qs.length ? ('الملف جاهز، فيه ' + qs.length + ' سؤال. اضغط ابدأ الامتحان.') : 'الملف جاهز. اضغط ابدأ الامتحان.';
    say(qs.length ? ('الملف جاهز، فيه ' + qs.length + ' سؤال.') : 'الملف جاهز.');
    toast(line);
    speak(line);
    render();
  } catch (e) {
    if (e && String(e.message) === 'binary') {
      say('الملف ده مش PDF ولا نص. جرّب PDF أو ملف نصي.');
      speak('الملف ده مش بي دي إف ولا نص.');
    } else {
      say('مقدرتش أقرأ الملف ده. جرّب PDF فيه نص أو ملف نصي.');
      speak('مقدرتش أقرأ الملف ده.');
    }
  }
}

AL.acts['exam:start'] = () => {
  const uf = AL.examFile;
  if (!uf || !uf.text) { toast('ارفع الكتاب الأول'); speak('ارفع الكتاب الأول.'); return; }
  const qs = (uf.qs || []).slice();
  if (!qs.length) {
    const g = genExam(uf.text, 20);
    g.mcq.forEach((q) => qs.push({ id: uid(), kind: 'mcq', q: q.q, opts: q.opts, a: q.a }));
    g.tf.forEach((q) => qs.push({ id: uid(), kind: 'tf', q: q.q, a: q.a }));
    g.essay.forEach((q) => qs.push({ id: uid(), kind: 'essay', q: q.q, model: q.model }));
  }
  if (!qs.length) { toast('مقدرتش أطلع أسئلة من الملف ده'); speak('مقدرتش أطلع أسئلة من الملف ده.'); return; }
  const label = (uf.qs && uf.qs.length ? 'أسئلة الملف: ' : 'من الملف: ') + uf.name;
  startExam(qs, currentBook() ? currentBook().id : '', label);
  const line = 'الامتحان فيه ' + qs.length + ' سؤال.';
  toast(line);
  speak(line);
  render();
};

/* ---------- فريق الذكاء الاصطناعي: بيبني الامتحان ويصححه ---------- */
const EXAM_SECTIONS = [
  { kind: 'mcq', n: 20, title: 'القسم الأول: اختيار من متعدد', ask: '٢٠ سؤال اختيار من متعدد، كل سؤال أربع اختيارات وواحد صح' },
  { kind: 'tf', n: 20, title: 'القسم التاني: صح أم خطأ', ask: '٢٠ سؤال صح أو خطأ' },
  { kind: 'essay', n: 20, title: 'القسم التالت: مقالي قصير', ask: '٢٠ سؤال مقالي قصير، وكل سؤال ليه إجابة نموذجية في سطرين' },
];

function examPrompt(kind, ask, text, subject, level) {
  const schema = kind === 'mcq'
    ? '[{"q":"نص السؤال","opts":["أ","ب","ج","د"],"a":0,"why":"سبب الإجابة في سطر","diff":"سهل|متوسط|صعب"}]'
    : kind === 'tf'
      ? '[{"q":"نص السؤال","a":true,"why":"سبب الإجابة في سطر","diff":"سهل|متوسط|صعب"}]'
      : '[{"q":"نص السؤال","model":"الإجابة النموذجية","diff":"سهل|متوسط|صعب"}]';
  return `انت مصحح وواضع امتحانات محترف في مادة ${subject || 'الكتاب'} لمستوى ${level || 'طالب جامعي'}.
اكتب ${ask} من النص اللي تحت، بنفس مستوى المادة، ومن غير أي كلام خارج الأسئلة.
رجّع JSON بس، من غير أي شرح ولا علامات كود، بالشكل ده بالظبط:
${schema}
النص:
${String(text || '').slice(0, 12000)}`;
}

function jsonOut(raw) {
  const t = String(raw || '');
  const i = t.indexOf('[');
  const j = t.lastIndexOf(']');
  if (i < 0 || j <= i) return null;
  try { const v = JSON.parse(t.slice(i, j + 1)); return Array.isArray(v) ? v : null; } catch (e) { return null; }
}

async function aiExam(text, subject, level, onStep) {
  const qs = [];
  const sections = [];
  for (const sec of EXAM_SECTIONS) {
    if (onStep) onStep(sec.title);
    let arr = null;
    try { arr = jsonOut(await viaAI(examPrompt(sec.kind, sec.ask, text, subject, level))); } catch (e) { arr = null; }
    if (!arr || !arr.length) continue;
    const marks = sec.kind === 'essay' ? 2 : 1;
    sections.push({ title: sec.title, kind: sec.kind, n: arr.length, marks: arr.length * marks });
    arr.slice(0, sec.n).forEach((q) => {
      if (!q || !q.q) return;
      if (sec.kind === 'mcq') {
        if (!Array.isArray(q.opts) || q.opts.length < 2) return;
        qs.push({ id: uid(), kind: 'mcq', q: q.q, opts: q.opts.slice(0, 4), a: Math.max(0, Math.min(3, Number(q.a) || 0)), why: q.why || '', diff: q.diff || '', sec: sec.title, marks });
      } else if (sec.kind === 'tf') {
        qs.push({ id: uid(), kind: 'tf', q: q.q, a: q.a ? 1 : 0, why: q.why || '', diff: q.diff || '', sec: sec.title, marks });
      } else {
        qs.push({ id: uid(), kind: 'essay', q: q.q, model: q.model || '', why: q.why || '', diff: q.diff || '', sec: sec.title, marks });
      }
    });
  }
  return { qs, sections };
}

AL.acts['exam:gen'] = async () => {
  const b = currentBook();
  if (!b) { toast('افتح كتاب من مكتبتك الأول'); speak('افتح كتاب من مكتبتك الأول، أو ارفع كتاب هنا.'); return; }
  if (left('exam') <= 0) {
    toast('خلصت امتحانات النهاردة. تقدر تفتح اشتراك من الإعدادات.');
    speak('خلصت امتحانات النهاردة المجانية. من الإعدادات تقدر تفتح اشتراك.');
    go('paid');
    return;
  }
  const btn = document.querySelector('[data-act="exam:gen"]');
  if (btn) { btn.disabled = true; btn.textContent = 'فريق الذكاء الاصطناعي بيجهز الامتحان…'; }
  toast('فريق الذكاء الاصطناعي بيجهز الامتحان…');
  speak('بجهز الامتحان من الكتاب. خد عشر ثواني كده.');
  /* كلام مستمر وهو مستني: مفيش سكوت، والعدّاد بيقول الحقيقة لو خد وقت أطول */
  try { clearInterval(AL._genTalk); } catch (e) {}
  let waited = 0;
  AL._genTalk = setInterval(() => {
    waited += 3;
    try {
      if (!AL.examBusyGen) return;
      if (waited === 3) speak('باقي حوالي سبع ثواني.');
      else if (waited === 6) speak('باقي حوالي أربع ثواني.');
      else if (waited === 9) speak('باقي لحظات والأسئلة تبقى جاهزة.');
      else if (waited === 12) speak('الامتحان محتاج وقت أكتر شوية، لسه بجهزه. استحملني.');
      else if (waited % 6 === 0) speak('لسه بجهز. باقي شوية.');
    } catch (e) {}
  }, 3000);
  AL.examBusyGen = true;
  const stopGenTalk = () => { AL.examBusyGen = false; try { clearInterval(AL._genTalk); } catch (e) {} };
  let built = { qs: [], sections: [] };
  try {
    built = await aiExam(b.text, b.subject || b.name, b.level || '', (t) => { if (btn) btn.textContent = t; });
  } catch (e) { built = { qs: [], sections: [] }; }
  stopGenTalk();
  let qs = built.qs;
  let sections = built.sections;
  /* لو الفريق مقدرش (نت أو حصة)، بنبني امتحان من الكتاب نفسه — التبويب بيفضل شغال */
  if (qs.length < 10) {
    const g = genExam(b.text, 20);
    qs = [];
    sections = [];
    const mk = (list, kind, title, marks) => {
      if (!list.length) return;
      sections.push({ title, kind, n: list.length, marks: list.length * marks });
      list.forEach((q) => qs.push(Object.assign({ id: uid(), kind, sec: title, marks, why: '', diff: '' }, q)));
    };
    mk(g.mcq.map((q) => ({ q: q.q, opts: q.opts, a: q.a })), 'mcq', EXAM_SECTIONS[0].title, 1);
    mk(g.tf.map((q) => ({ q: q.q, a: q.a ? 1 : 0 })), 'tf', EXAM_SECTIONS[1].title, 1);
    mk(g.essay.map((q) => ({ q: q.q, model: q.model })), 'essay', EXAM_SECTIONS[2].title, 2);
  }
  if (!qs.length) { stopGenTalk(); toast('الكتاب صغير على امتحان. ارفع نص أكبر.'); speak('الكتاب صغير على امتحان. ارفع نص أكبر.'); if (btn) { btn.disabled = false; } render(); return; }
  bump('exam');
  startExam(qs, b.id, 'من الكتاب: ' + b.name, sections);
  const msg = `امتحانك جاهز: ${qs.length} سؤال في ${sections.length} أقسام. عندك ساعة.`;
  toast(msg);
  speak(msg);
  render();
};

function localEssay(model, ans) {
  const a = normalize(String(ans || ''));
  if (a.length < 8) return { mark: 0, note: 'مفيش إجابة.' };
  const kws = keywords(String(model || ''), 30).filter((k) => k.length >= 4);
  if (!kws.length) return { mark: 0.5, note: 'اتقيمت على طول الإجابة.' };
  let hit = 0;
  for (const k of kws) if (a.includes(k)) hit++;
  const ratio = hit / kws.length;
  const mark = ratio >= 0.5 ? 1 : ratio >= 0.25 ? 0.5 : 0;
  return { mark, note: `جبت ${hit} من ${kws.length} من الكلمات المفتاحية.` };
}

async function viaAI(prompt) {
  const key = (AL.S.settings.gemKey || AL.S.settings.key || '').trim();
  const cfgKey = (AL.cloud && AL.cloud.cfgKey) || '';
  const tries = [];
  /* السيرفر بتاعنا الأول: مفتاح جوجل جوه السيرفر، ومفيش حصة فايربيس توقف الامتحان */
  const wu = viaWorker('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=');
  if (wu.indexOf('generativelanguage') < 0) tries.push(wu);
  if (cfgKey) tries.push(`https://firebasevertexai.googleapis.com/v1beta/projects/amgad66-43ba8/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(cfgKey)}`);
  if (key) tries.push(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`);
  for (const url of tries) {
    try {
      const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2000 } });
      const raw = await new Promise((resolve, reject) => {
        if (AL.N && AL.N.gemPost) {
          const id = 'e' + Math.random().toString(36).slice(2);
          const timer = setTimeout(() => { AL.onGem = null; reject(new Error('timeout')); }, 60000);
          AL.onGem = (rid, status, text) => {
            if (rid !== id) return;
            clearTimeout(timer);
            AL.onGem = null;
            if (status === 200) resolve(text); else reject(new Error('http' + status));
          };
          AL.N.gemPost(url, '', body, id);
          return;
        }
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
          .then((r) => r.text().then((x) => (r.ok ? resolve(x) : reject(new Error('http' + r.status)))))
          .catch(reject);
      });
      const j = JSON.parse(raw);
      const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      const txt = parts.map((p) => p.text || '').join('').trim();
      if (txt) return txt;
    } catch (e) {}
  }
  throw new Error('ai');
}

async function gradeEssaysAI(items) {
  const list = items.map((x, i) => `${i + 1}) السؤال: ${x.q.q}\nالإجابة النموذجية: ${x.q.model}\nإجابة الطالب: ${String(x.ans || '').slice(0, 700)}`).join('\n\n');
  const prompt = `أنت مصحح امتحانات جامعية. لكل سؤال مقالي عندك الإجابة النموذجية وإجابة الطالب.
ادّي لكل سؤال درجة واحدة من: 1 (صحيحة وكاملة) أو 0.5 (ناقصة) أو 0 (غلط أو فاضية)، وتعليق قصير جداً بالعربي المصري.
اكتب النتيجة في سطور بالشكل ده بالظبط، سطر لكل سؤال، من غير أي كلام تاني:
رقم|درجة|تعليق

${list}`;
  const r = await viaAI(prompt);
  const out = items.map(() => null);
  for (const line of String(r).split('\n')) {
    const m = line.match(/(\d+)\s*\|\s*(0(?:\.5)?|1(?:\.0)?)\s*\|\s*(.*)/);
    if (!m) continue;
    const i = Number(m[1]) - 1;
    if (i >= 0 && i < out.length) out[i] = { mark: Number(m[2]), note: m[3].trim() };
  }
  if (out.filter(Boolean).length < Math.ceil(items.length / 2)) throw new Error('parse');
  return out.map((x, i) => x || localEssay(items[i].q.model, items[i].ans));
}

AL.acts['exam:submit'] = (force) => {
  const ex = AL.exam;
  if (!ex.qs.length) return;
  /* لو مستلم قبل كده مفيش تسليم تاني — العدّاد كان بينده كل ثانية بعد انتهاء الوقت */
  if (ex.submitted || ex.grading) return;
  const unanswered = ex.qs.filter((q) => {
    const a = ex.answers[q.id];
    return a === undefined || a === null || String(a).trim() === '';
  }).length;
  /* التسليم بالوقت بيسلّم من غير سؤال: مينفعش نفتحله نافذة تأكيد كل ثانية وهو مش موجود */
  if (!force && unanswered > 0 && !confirm(`فيه ${unanswered} سؤال من غير إجابة. تبعت كده؟`)) return;
  ex.submitted = true;
  ex.grading = true;
  ex.submittedAt = Date.now();
  AL.S.examDraft = ex;
  save();
  render();
  gradeExam(ex);
};

async function gradeExam(ex) {
  const b = book(ex.bookId) || currentBook();
  const mcqTotal = ex.qs.filter((q) => q.kind === 'mcq').length;
  const tfTotal = ex.qs.filter((q) => q.kind === 'tf').length;
  const essays = ex.qs.filter((q) => q.kind === 'essay');
  let mcq = 0, tf = 0;
  for (const q of ex.qs) {
    const a = ex.answers[q.id];
    if (q.kind === 'mcq' && Number(a) === q.a) mcq++;
    if (q.kind === 'tf' && Number(a) === (q.a ? 1 : 0)) tf++;
  }
  let marks = [];
  try {
    marks = await gradeEssaysAI(essays.map((q) => ({ q, ans: ex.answers[q.id] })));
  } catch (e) {
    marks = essays.map((q) => localEssay(q.model, ex.answers[q.id]));
  }
  const essay = Math.round(marks.reduce((s, m) => s + (m.mark || 0), 0) * 10) / 10;
  const essayTotal = essays.length;
  const total = Math.max(1, mcqTotal + tfTotal + essayTotal);
  const notes = marks.filter((m) => m.note).slice(0, 3).map((m) => m.note).join('، ');
  const result = {
    id: uid(), book: b ? b.name : 'كتاب', at: Date.now(),
    score: Math.round((mcq + tf + essay) * 10) / 10, mcq, mcqTotal, tf, tfTotal,
    essay, essayTotal, total,
    essayNote: notes ? 'تصحيح المقالي: ' + notes : 'المقالي اتصحح آلي.',
    tookMs: Math.max(0, (ex.submittedAt || Date.now()) - (ex.startedAt || Date.now())),
    paper: ex.qs.map((q) => ({ q: q.q, a: q.kind === 'essay' ? (ex.answers[q.id] || '') : (q.kind === 'mcq' ? (q.opts || [])[Number(ex.answers[q.id])] || '' : (Number(ex.answers[q.id]) === 1 ? 'صح' : 'خطأ')) })),
    revealed: true, answers: ex.answers, qs: ex.qs, marks,
  };
  AL.S.results.unshift(result);
  if (AL.S.results.length > 20) AL.S.results.length = 20;
  const msgReady = `نتيجتك جاهزة: ${result.score} من ${result.total}.`;
  speak(msgReady + ' افتح النتيجة تشوف التفاصيل.');
  try { if (AL.N && AL.N.notifyNow) AL.N.notifyNow('نتيجتك جاهزة', msgReady, 'exam'); } catch (e) {}
  AL.exam = { qs: [], answers: {}, bookId: '', submitted: false, grading: false };
  AL.S.examDraft = AL.exam;
  save();
  toast(`نتيجتك ${result.score} من ${result.total}`);
  speak(`خلصت. نتيجتك ${result.score} من ${result.total}.`);
  go('exam');
}

AL.acts['exam:sayres'] = () => {
  const r = AL.S.results[0];
  if (!r) return;
  speak(`نتيجتك ${r.score} من ${r.total} في امتحان ${r.book}.`);
};

AL.acts['exam:review'] = () => {
  const r = AL.S.results[0];
  if (!r || !r.qs) { toast('الإجابات مش محفوظة.'); return; }
  const html = r.qs.map((q, i) => {
    const a = r.answers[q.id];
    if (q.kind === 'essay') {
      return `<div class="q"><div class="num">سؤال ${i + 1} — مقالي</div><div class="stem">${esc(q.q)}</div>
        <p class="muted tiny">إجابتك: ${esc(a || '—')}</p><p class="tiny"><b>الإجابة النموذجية:</b> ${esc(q.model)}</p>${(() => { const m = (r.marks || [])[r.qs.filter((x) => x.kind === 'essay').indexOf(q)] || null; return m && m.note ? `<p class="muted tiny"><b>تصحيح الفريق:</b> ${esc(m.note)}</p>` : ''; })()}</div>`;
    }
    const correct = q.kind === 'mcq' ? Number(a) === q.a : Number(a) === (q.a ? 1 : 0);
    const right = q.kind === 'mcq' ? q.opts[q.a] : (q.a ? 'صح' : 'خطأ');
    return `<div class="q"><div class="num">سؤال ${i + 1} — ${correct ? 'صح' : 'غلط'}</div><div class="stem">${esc(q.q)}</div>
      <p class="muted tiny">الصح: ${esc(right)}${q.marks ? ' — درجة السؤال: ' + q.marks : ''}</p>${q.why ? `<p class="muted tiny"><b>ليه:</b> ${esc(q.why)}</p>` : ''}</div>`;
  }).join('');
  const m = $('#main');
  m.insertAdjacentHTML('beforeend', `<div class="card stack" id="reviewBox">${html}<button class="btn wide" data-act="exam:closereview">إغلاق المراجعة</button></div>`);
};
AL.acts['exam:closereview'] = () => { const b = $('#reviewBox'); if (b) b.remove(); };

/* العدّاد: ساعة واحدة، ولو خلص الوقت بيسلّم لوحده */
const SAY_AT = [1800, 600, 300, 60];

AL.tick = () => {
  const el = $('#examTimer');
  const ex = AL.exam;
  if (!el || !ex || !ex.endsAt || ex.submitted) return;
  const left = Math.max(0, Math.round((ex.endsAt - Date.now()) / 1000));
  if (left <= 0) {
    if (!ex.saidEnd) { ex.saidEnd = true; speak('انتهى الوقت. بنسلّم الورقة دلوقتي.'); }
    toast('خلص الوقت. بنسلّم امتحانك.');
    AL.acts['exam:submit'](true);
    return;
  }
  el.textContent = fmt(left);
  ex.said = ex.said || {};
  for (const mark of SAY_AT) {
    if (left <= mark && !ex.said[mark]) {
      ex.said[mark] = 1;
      if (mark === 60) speak('فاضل دقيقة واحدة بس. راجع ورقتك بسرعة.');
      else if (mark === 300) speak('فاضل خمس دقايق. خلي بالك من الوقت.');
      else if (mark === 600) speak('فاضل عشر دقايق.');
      else speak('فاضل نص ساعة.');
      break;
    }
  }
};

/* قراءة الامتحان بالصوت: السؤال واختياراته، واحد ورا التاني، بجملة واحدة لكل سؤال */
AL.acts['exam:listen'] = () => {
  const ex = AL.exam;
  if (!ex || !ex.qs || !ex.qs.length) { speak('مفيش امتحان مفتوح دلوقتي.'); return; }
  const parts = ex.qs.map((q, i) => {
    let t = 'سؤال ' + (i + 1) + '. ' + String(q.q || '');
    if (q.kind === 'mcq' && q.opts && q.opts.length) t += '. الاختيارات: ' + q.opts.join('، ');
    else if (q.kind === 'tf') t += '. صح أم خطأ؟';
    return t;
  });
  const txt = 'الامتحان فيه ' + ex.qs.length + ' سؤال. ' + parts.join(' ');
  AL.lastExamRead = txt;
  speak(txt);
};

AL.acts['exam:time'] = () => {
  const ex = AL.exam;
  if (!ex || !ex.endsAt || ex.submitted) { speak('مفيش امتحان شغال دلوقتي.'); return; }
  const left = Math.max(0, Math.round((ex.endsAt - Date.now()) / 1000));
  const m = Math.floor(left / 60);
  speak(m >= 1 ? `باقي ${m} دقيقة${m === 1 ? ' واحدة' : ''} على آخر الامتحان.` : 'فاضل أقل من دقيقة. سلّم.');
  toast(fmt(left));
};

/* ---------- flashcards ---------- */
AL.screens.cards = () => {
  const b = currentBook();
  const it = AL.cards.items[AL.cards.i];
  /* البطاقات بتاعة الكتاب اللي اتعملت منه، مش أي كتاب مفتوح */
  const stale = !!(AL.cards.items.length && AL.cards.bookId && b && AL.cards.bookId !== b.id);
  return `<div class="section-title"><i class="bar"></i>بطاقات المراجعة</div>
  ${!AL.cards.items.length ? `<div class="card stack">
      <p class="muted small">بطاقات من الكتاب اللي مفتوح: <b>${b ? esc(b.name) : 'مفيش كتاب'}</b></p>
      <div class="row wrap">
        <button class="btn sm" data-act="cards:gen:8">8 بطاقات</button>
        <button class="btn sm" data-act="cards:gen:12">12 بطاقة</button>
        <button class="btn sm" data-act="cards:gen:16">16 بطاقة</button>
      </div></div>`
    : `<div class="card stack" style="text-align:center">
      <div class="muted tiny">بطاقة ${AL.cards.i + 1} من ${AL.cards.items.length}</div>
      <div class="reader-text" id="cardText" tabindex="-1" aria-live="polite" style="min-height:180px;display:grid;place-items:center;font-size:19px">${esc(AL.cards.open ? it.b : it.a)}</div>
      <div class="row">
        <button class="btn sm" data-act="cards:prev">السابقة</button>
        <button class="btn primary sm grow" data-act="cards:flip">${AL.cards.open ? 'شوف السؤال' : 'اقلب البطاقة'}</button>
        <button class="btn sm" data-act="cards:next">التالية</button>
      </div>
      <button class="btn ghost sm" data-act="cards:say">🔊 اقرأ البطاقة</button>
      ${stale ? '<p class="muted tiny">البطاقات دي من كتاب تاني. اضغط على عدد البطاقات تحت وتعملها من الكتاب المفتوح.</p>' : ''}
    </div>
    <div class="card stack">
      <p class="muted tiny">عايز بطاقات من الكتاب المفتوح؟</p>
      <div class="row wrap">
        <button class="btn sm" data-act="cards:gen:8">8 بطاقات</button>
        <button class="btn sm" data-act="cards:gen:12">12 بطاقة</button>
        <button class="btn sm" data-act="cards:gen:16">16 بطاقة</button>
      </div>
    </div>`}`;
};

AL.acts['cards:gen'] = (n) => {
  const b = currentBook();
  if (!b) { toast('افتح كتاب الأول'); return; }
  const ss = sentences(b.text);
  const kws = keywords(b.text, 80);
  const items = [];
  for (const s of ss) {
    if (items.length >= Number(n)) break;
    const nrm = normalize(s);
    const k = kws.find((w) => nrm.includes(w));
    if (k && s.length > 60) items.push({ a: 'إيه معنى/دور: ' + k + '؟', b: s });
  }
  if (!items.length) { toast('الكتاب مفيهوش جمل كفاية للبطاقات.'); return; }
  AL.cards = { bookId: b.id, items, i: 0, open: false, updatedAt: Date.now() };
  AL.S.cards = AL.cards;
  save();
  render();
};
/* بعد القلب أو التنقل بنرجّع التركيز على البطاقة ونقراها، عشان قارئ الشاشة
   ميلاقيش نفسه رجع لأول الصفحة كل بطاقة */
function cardFocus() {
  try { const el = document.getElementById('cardText'); if (el) { el.focus({ preventScroll: true }); } } catch (e) {}
  const it = AL.cards.items[AL.cards.i];
  if (it) { try { speak(AL.cards.open ? it.b : it.a); } catch (e) {} }
}
AL.acts['cards:flip'] = () => { AL.cards.open = !AL.cards.open; save(); render(); cardFocus(); };
AL.acts['cards:next'] = () => { AL.cards.i = (AL.cards.i + 1) % AL.cards.items.length; AL.cards.open = false; save(); render(); cardFocus(); };
AL.acts['cards:prev'] = () => { AL.cards.i = (AL.cards.i - 1 + AL.cards.items.length) % AL.cards.items.length; AL.cards.open = false; save(); render(); cardFocus(); };
AL.acts['cards:say'] = () => { const it = AL.cards.items[AL.cards.i]; if (it) speak(AL.cards.open ? it.b : it.a); };

/* ---------- search ---------- */
const ENGINES = [
  ['جوجل', 'https://www.google.com/search?q='],
  ['بينج', 'https://www.bing.com/search?q='],
  ['دَك دَك جو', 'https://duckduckgo.com/?q='],
  ['ياندكس', 'https://yandex.com/search/?text='],
];

AL.screens.search = () => `<div class="section-title"><i class="bar"></i>البحث</div>
  <div class="card stack">
    <div class="searchbar"><input id="webQ" type="search" placeholder="اكتب اللي بتدور عليه" aria-label="بحث" value="${esc(AL.S.seen.webq || '')}" /></div>
    <button class="btn primary wide" data-act="search:go">ابحث</button>
    <p class="muted tiny">البحث بيفتح جوه التطبيق، ولو جوجل مش فاتح أو واقف بينقل لوحده على بينج وبعده دَك دَك جو.</p>
  </div>
  <div class="section-title"><i class="bar"></i>ابحث في المصادر مباشرة</div>
  <div class="stack">${ENGINES.map(([n, u], i) => `<button class="btn wide" data-act="search:engine:${i}">${n}</button>`).join('')}</div>
  <div class="section-title"><i class="bar"></i>ابحث في النت دلوقتي</div>
  <div class="card stack">
    <button class="btn primary wide" data-act="search:web">ابحث في النت</button>
    <div id="webOut"><p class="muted tiny">بيدور في جوجل، وبينج، ودَك دَك جو، وموجيك، وستارتبيج، وويكيبيديا بالترتيب، وأول واحد بيرد هو اللي بيتكتب مصدره فوق النتايج.</p></div>
  </div>
  <div class="section-title"><i class="bar"></i>الأخبار</div>
  <div class="card stack">
    <button class="btn wide" data-act="news:go">جيب الأخبار</button>
    <div id="newsOut"><p class="muted tiny">أخبار من جوجل، وبينج، والجزيرة، وبي بي سي عربي، وسكاي نيوز عربية، واليوم السابع، ومصراوي. الخبر المتكرر بيظهر مرة واحدة بس، واسم الجريدة مكتوب جنبه.</p></div>
  </div>
  <div class="section-title"><i class="bar"></i>جوه كتبك</div>
  <div class="card stack" id="libHits"><p class="muted tiny">اكتب كلمة فوق واضغط ابحث، وهجيب لك الجُمل اللي فيها من كتبك.</p></div>`;

AL.acts['search:go'] = async () => {
  const q = (($('#webQ') && $('#webQ').value) || '').trim();
  if (!q) { toast('اكتب كلمة الأول'); return; }
  AL.S.seen.webq = q; save();
  const hits = searchBooks(q);
  const box = $('#libHits');
  if (hits.length) {
    if (box) {
      box.innerHTML = `<b>من كتبك (${hits.length})</b>` + hits.slice(0, 6).map((h) => `<div><div class="muted tiny">${esc(h.book)}</div><div class="small">${esc(h.s)}</div></div>`).join('');
    }
    if (AL.N && AL.N.searchInApp) AL.N.searchInApp(q);
    else window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank');
    return;
  }
  /* مفيش في كتبه: نفس سلسلة المصادر الستة بتاعت شاشة البحث، وبنقول مين رد */
  if (box) box.innerHTML = '<p class="muted tiny">هجيبلك الإجابة من النت…</p>';
  speak('هجيبلك الإجابة من النت.');
  let r = { hits: [], source: '' };
  try { r = await webSearchChain(q, 5); } catch (e) {}
  if (box) {
    if (r && r.hits && r.hits.length) {
      box.innerHTML = `<b>من النت</b><div class="badge">المصدر: ${esc(r.source)}</div>` +
        r.hits.map((h) => `<div class="card tight"><b>${esc(h.title)}</b>${h.snippet ? `<div class="muted small">${esc(h.snippet)}</div>` : ''}</div>`).join('');
      speak('لقيت ' + r.hits.length + ' نتيجة من ' + r.source + '.');
      return;
    }
    box.innerHTML = '<p class="muted small">مفيش مصدر رد دلوقتي. هفتح البحث في المتصفح.</p>';
  }
  speak('مفيش مصدر رد دلوقتي. هفتح البحث.');
  if (AL.N && AL.N.searchInApp) AL.N.searchInApp(q);
  else window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank');
};
AL.acts['search:web'] = async () => {
  const q = (($('#webQ') && $('#webQ').value) || '').trim();
  if (!q) { toast('اكتب كلمة الأول'); speak('اكتب كلمة الأول.'); return; }
  AL.S.seen.webq = q; save();
  const box = $('#webOut');
  if (box) box.innerHTML = '<p class="muted tiny">بيجيب الإجابة…</p>';
  let r = { hits: [], source: '', tried: [] };
  try { r = await webSearchChain(q, 5); } catch (e) {}
  if (!box) return;
  if (r.hits && r.hits.length) {
    box.innerHTML = `<div class="badge">المصدر: ${esc(r.source)}</div>` +
      r.hits.map((h) => `<div class="card tight"><b>${esc(h.title)}</b>${h.snippet ? `<div class="muted small">${esc(h.snippet)}</div>` : ''}</div>`).join('');
    speak('لقيت ' + r.hits.length + ' نتيجة من ' + r.source + '.');
    return;
  }
  box.innerHTML = '<p class="muted small">مفيش مصدر رد دلوقتي. هفتح البحث في المتصفح.</p>';
  speak('مفيش مصدر رد دلوقتي. هفتح البحث.');
  if (AL.N && AL.N.searchInApp) AL.N.searchInApp(q);
};

AL.acts['news:go'] = async () => {
  const q = (($('#webQ') && $('#webQ').value) || '').trim();
  const box = $('#newsOut');
  if (box) box.innerHTML = '<p class="muted tiny">بجيب الأخبار…</p>';
  speak('بجيب الأخبار.');
  let list = [];
  try { list = await newsAll(q, 6); } catch (e) {}
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<p class="muted small">مفيش أخبار وصلت دلوقتي.</p>';
    speak('مفيش أخبار وصلت دلوقتي.');
    return;
  }
  box.innerHTML = list.map((it) => `<div class="card tight"><b>${esc(it.title)}</b><div class="muted tiny">${esc(it.outlet || 'خبر')}</div></div>`).join('');
  speak(list.length + ' خبر. أول خبر: ' + list[0].title);
};

AL.acts['search:engine'] = (i) => {
  const q = (($('#webQ') && $('#webQ').value) || AL.S.seen.webq || '').trim();
  if (!q) { toast('اكتب كلمة الأول'); return; }
  const url = ENGINES[Number(i)][1] + encodeURIComponent(q);
  if (AL.N && AL.N.openUrl) AL.N.openUrl(url); else window.open(url, '_blank');
};

export function searchBooks(q) {
  const nq = normalize(q);
  if (!nq) return [];
  const out = [];
  for (const b of AL.S.books) {
    for (const s of sentences(b.text)) {
      if (normalize(s).includes(nq)) out.push({ book: b.name, s });
      if (out.length > 40) return out;
    }
  }
  return out;
}

/* ---------- إلغاء الامتحان ---------- */
AL.acts['exam:reset'] = () => {
  const now = Date.now();
  if (!AL._cancelArm || now - AL._cancelArm > 6000) {
    AL._cancelArm = now;
    toast('اضغط «إلغاء» تاني عشان ألغي الامتحان');
    speak('اضغط إلغاء تاني عشان ألغي الامتحان.');
    return;
  }
  AL._cancelArm = 0;
  AL.exam = { qs: [], answers: {}, submitted: true };
  AL.S.examDraft = null;
  save();
  toast('اتلغى الامتحان');
  speak('اتلغى الامتحان.');
  render();
};

/* ---------- اكتب إجابتك بالصوت ---------- */
AL.acts['exam:dict'] = (qid) => {
  const ta = document.getElementById('ans-' + qid);
  if (!ta) { toast('افتح السؤال الأول'); return; }
  AL.onSpeech = (t) => {
    if (!t) return;
    ta.value = (ta.value ? ta.value.trim() + ' ' : '') + t;
    AL.exam.answers[qid] = ta.value;
    save();
    toast('اتكتبت إجابتك');
  };
  AL.onSpeechError = (m) => toast(m || 'مش سامعك، جرّب تاني');
  if (AL.N && AL.N.startListening) { AL.N.startListening(); toast('اتكلم دلوقتي'); speak('اتكلم دلوقتي.'); }
  else { toast('الكلام بيتكتب على الموبايل بس'); speak('الكلام بيتكتب على الموبايل بس.'); }
};

/* ---------- جهّز الورقة وبعتها ---------- */
AL.acts['exam:send'] = () => {
  const r = (AL.S.results || [])[0];
  /* بعد التسليم AL.exam بيتفضّى والورقة بتتحفظ في النتيجة، فبناخدها من النتيجة
     بدل ما الزرار يقول «مفيش ورقة جاهزة» بعد ما الامتحان يخلص */
  const live = AL.exam && AL.exam.qs && AL.exam.qs.length;
  const ex = live ? AL.exam : (r && r.qs && r.qs.length ? { qs: r.qs, answers: r.answers || {}, label: r.book || '' } : {});
  if (!ex.qs || !ex.qs.length) { toast('مفيش ورقة جاهزة'); speak('مفيش ورقة جاهزة.'); return; }
  const AB = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
  const lines = ['امتحان: ' + (ex.label || 'امتحان')];
  ex.qs.forEach((q, i) => {
    lines.push('');
    lines.push((i + 1) + ') ' + q.q);
    if (q.kind === 'mcq') q.opts.forEach((o, j) => lines.push('   ' + (AB[j] || String(j + 1)) + ') ' + o));
    const a = ex.answers[q.id];
    if (q.kind === 'essay') lines.push('إجابتي: ' + (a || ''));
    else if (a !== undefined && a !== null && String(a).trim() !== '') {
      lines.push('إجابتي: ' + (q.kind === 'tf' ? (Number(a) === 1 ? 'صح' : 'خطأ') : (q.opts[Number(a)] || '')));
    }
  });
  const txt = lines.join('\n');
  let shared = false;
  try {
    if (AL.N && AL.N.shareText) { AL.N.shareText(txt); shared = true; }
    else if (AL.N && AL.N.copyText) { AL.N.copyText(txt); shared = true; }
  } catch (e) {}
  if (r) { r.sent = { at: Date.now(), confirmed: false }; save(); }
  toast(shared ? 'الورقة اتجهزت. اختار تطبيق تبعتها بيه.' : 'الورقة اتجهزت وجاهزة.');
  speak(shared ? 'الورقة اتجهزت. اختار تطبيق تبعتها بيه.' : 'الورقة اتجهزت.');
  render();
};
