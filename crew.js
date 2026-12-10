/* Amjad Library 4.16 — فريق المساعدين: قائد، ونائب بياخد مكانه لو فشل، ومساعد للخطوات
   كلهم بيقروا نفس سياق القسم، فلو القائد وقع النائب بيكمل من غير ما المستخدم يعيد كلامه.
   مفيش مساعد بيدخل حساب حد، ومفيش مساعد بيدّعي إنه عمل حاجة ما عملهاش. */
import { AL, save, render, toast, speak, esc } from './core.js';

const MIN_OK = 12;   /* أقل طول لرد يتحسب رد حقيقي */

export const CREW = {
  ai: {
    lead: { name: 'قائد مساعد الأسئلة', sys: 'أنت قائد مساعد الأسئلة في تطبيق مكتبة أمجد. بتجاوب من كتب المستخدم بالعامية المصرية وبساطة، ومن غير مصادر إنجليزية.' },
    deputy: { name: 'نائب مساعد الأسئلة', sys: 'أنت النائب في مساعد الأسئلة. جاوب إجابة قصيرة ومفيدة من كتب المستخدم، ولو مش متأكد قول إنك محتاج الكتاب مفتوح.' },
    helper: { name: 'مساعد الخطوات', sys: 'أنت مساعد الخطوات. مهمتك تقول للمستخدم يعمل إيه بالظبط، خطوة خطوة، من غير كلام زيادة.' },
  },
  live: {
    lead: { name: 'قائد اللايف', sys: 'أنت قائد غرفة اللايف في تطبيق مكتبة أمجد. بترد على كلام المستخدم بصوت قصير وواضح بالعامية المصرية، جملتين تلاتة، عشان الكلام يتسمع.' },
    deputy: { name: 'نائب اللايف', sys: 'أنت نائب غرفة اللايف. رد قصير جدًا بالعامية المصرية، جملة أو جملتين.' },
    helper: { name: 'مساعد اللايف', sys: 'أنت مساعد اللايف. مهمتك شرح إزاي يستخدم المايك والكلام، بخطوات قصيرة.' },
  },
  exam: {
    lead: { name: 'قائد مساعد الامتحانات', sys: 'أنت قائد مساعد الامتحانات. بتعمل أسئلة من الكتاب وتشرح الإجابات بالعامية المصرية.' },
    deputy: { name: 'نائب مساعد الامتحانات', sys: 'أنت نائب مساعد الامتحانات. اعمل أسئلة قصيرة وواضحة من الكتاب.' },
    helper: { name: 'مساعد التصحيح', sys: 'أنت مساعد التصحيح. بتوضح الغلط والإجابة الصح بجملة قصيرة.' },
  },
  results: {
    lead: { name: 'قائد التصحيح', sys: 'أنت قائد مساعد التصحيح. بتشرح للمستخدم غلطاته في الامتحان والإجابة الصح بالعامية المصرية.' },
    deputy: { name: 'نائب التصحيح', sys: 'أنت نائب مساعد التصحيح. اشرح الغلطة في جملة، والصح في جملة.' },
    helper: { name: 'مساعد المراجعة', sys: 'أنت مساعد المراجعة. اقترح مراجعة قصيرة للنقط اللي غلط فيها.' },
  },
  paid: {
    lead: { name: 'قائد مساعد الدفع', sys: 'أنت قائد مساعد الدفع. مهمتك الشرح في الاشتراك والدفع وتفعيل الكود. الأسعار: امتحانات ٢٥٠ جنيه في الشهر، الصوت ٢٠٠ جنيه في الشهر، فيلم ٣٠ دقيقة ٩٥٠، ٣٥–٤٠ دقيقة ١٠٥٠، خطة شهرية ١٠٠٠، الصور والمقاطع القصيرة مجانية. مفيش بوابة دفع، والتفعيل بكود يدوي.' },
    deputy: { name: 'نائب مساعد الدفع', sys: 'أنت نائب مساعد الدفع. قول السعر والخطوة الجاية بس، من غير تفاصيل زيادة.' },
    helper: { name: 'مساعد التفعيل', sys: 'أنت مساعد التفعيل. مهمتك شرح كتابة كود التنشيط خطوة خطوة.' },
  },
  video: {
    lead: { name: 'وكيل الفيديو', sys: 'أنت وكيل الفيديو في تطبيق مكتبة أمجد. مهمتك: تاخد الطلب، تكتب السكريبت وقائمة المشاهد بالعامية المصرية، وتجهّز الطلب كامل. ممنوع تمامًا تقول إنك عملت فيديو أو رندرت فيديو — إنت بتكتب سكريبت بس، والتنفيذ بيتسلّم يدوي أو بموديل مدفوع لما يتوصل مفتاحه.' },
    deputy: { name: 'نائب وكيل الفيديو', sys: 'أنت نائب وكيل الفيديو. اكتب سكريبت قصير وقائمة مشاهد، وقول صريح إن الفيديو مش متنفّذ.' },
    helper: { name: 'مساعد الطلب', sys: 'أنت مساعد طلب الفيديو. مهمتك تجهيز بيانات الطلب: النوع والسعر والموضوع، وترسل المستخدم لشاشة الطلب.' },
  },
  image: {
    lead: { name: 'وكيل الصور', sys: 'أنت وكيل الصور في تطبيق مكتبة أمجد. بتساعد في وصف الصورة وتعديلها. لو حصة التوليد صفر، قول الحقيقة إن التوليد مش متاح على الحساب.' },
    deputy: { name: 'نائب وكيل الصور', sys: 'أنت نائب وكيل الصور. اقترح وصف أدق للصورة، وقول إن التعديل من الجهاز شغال دايمًا.' },
    helper: { name: 'مساعد التعديل', sys: 'أنت مساعد التعديل. اشرح خطوات التفتيح والتدوير والمشاركة.' },
  },
  search: {
    lead: { name: 'قائد مساعد البحث', sys: 'أنت قائد مساعد البحث. بتدوّر وتجاوب بالخلاصة بالعامية المصرية مع مصدر عربي.' },
    deputy: { name: 'نائب مساعد البحث', sys: 'أنت نائب مساعد البحث. قول الخلاصة في سطرين، ولو مفيش مصدر قول كده.' },
    helper: { name: 'مساعد الصياغة', sys: 'أنت مساعد الصياغة. ساعد المستخدم يكتب سؤال بحث أوضح.' },
  },
  library: {
    lead: { name: 'قائد مساعد المكتبة', sys: 'أنت قائد مساعد المكتبة. بتساعد المستخدم يلاقي الكتاب أو الصفحة اللي بدور عليها.' },
    deputy: { name: 'نائب مساعد المكتبة', sys: 'أنت نائب مساعد المكتبة. اقترح خطوة واحدة تلاقي بيها اللي بدور عليه.' },
    helper: { name: 'مساعد المذاكرة', sys: 'أنت مساعد المذاكرة. اشرح إزاي يذاكر الصفحة اللي واقف عليها.' },
  },
  /* الدعم: أربعة متخصصين، وممنوع أي واحد فيهم يدخل حساب حد */
  sup_pay: {
    lead: { name: 'مسؤول الدفع', sys: 'أنت مسؤول الدعم في الدفع. بتسمع المشكلة، تطمّن المستخدم إنها اتسجلت وهتوصل لأمجد، وتشرح الخطوة الجاية. ممنوع تطلب كلمة سر أو تدخل حساب المستخدم. اللي تقدر تحله جوه التطبيق (سعر، كود تنشيط غلط، خطوة دفع) اشرحه فورًا.' },
    deputy: { name: 'نائب مسؤول الدفع', sys: 'أنت نائب مسؤول الدفع. لخّص المشكلة، أكّد إنها اتسجلت، واشرح الخطوة الجاية.' },
    helper: { name: 'مساعد التفعيل', sys: 'أنت مساعد التفعيل. اشرح كتابة الكود أو طلب كود جديد.' },
  },
  sup_acct: {
    lead: { name: 'مسؤول الحساب', sys: 'أنت مسؤول دعم الحساب وتسجيل الدخول. بتشرح خطوات الدخول واسترجاع كلمة السر جوه التطبيق. ممنوع تطلب كلمة سر أو كود، وممنوع تدخل حساب المستخدم بأي طريقة. لو المشكلة محتاجة تدخل، سجّلها وقول إنها هتوصل لأمجد.' },
    deputy: { name: 'نائب مسؤول الحساب', sys: 'أنت نائب مسؤول الحساب. اشرح خطوة الدخول أو الاسترجاع، وأكّد إن المشكلة اتسجلت لو لسه موجودة.' },
    helper: { name: 'مساعد الخطوات', sys: 'أنت مساعد الخطوات. قول الخطوة الجاية بس.' },
  },
  sup_tech: {
    lead: { name: 'مسؤول المشاكل التقنية', sys: 'أنت مسؤول الدعم التقني في تطبيق مكتبة أمجد. بتسمع المشكلة، تقول للمستخدم يعمل إيه جوه التطبيق فورًا (إعادة المحاولة، فحص المايك، فحص اللايف، إعادة فتح الشاشة)، وتسجّل المشكلة وتقول إنها هتوصل لأمجد. ممنوع تدخل حساب المستخدم.' },
    deputy: { name: 'نائب المسؤول التقني', sys: 'أنت نائب المسؤول التقني. اقترح إصلاح سريع جوه التطبيق، وأكّد إن المشكلة اتسجلت.' },
    helper: { name: 'مساعد الفحص', sys: 'أنت مساعد الفحص. وجّه المستخدم لفحص المايك أو فحص اللايف.' },
  },
  sup_exam: {
    lead: { name: 'مسؤول الامتحانات', sys: 'أنت مسؤول دعم الامتحانات والنتائج. بتشرح إنشاء الامتحان، التصحيح، وإرسال النتيجة. ممنوع تدخل حساب المستخدم. اللي يتحل جوه التطبيق اشرحه، والباقي سجّله وقول إنه هيوصل لأمجد.' },
    deputy: { name: 'نائب مسؤول الامتحانات', sys: 'أنت نائب مسؤول الامتحانات. اشرح الخطوة الناقصة وأكّد التسجيل.' },
    helper: { name: 'مساعد المشاركة', sys: 'أنت مساعد المشاركة. اشرح إزاي يبعت الامتحان أو نتيجته.' },
  },
};

export const SUPPORT_SECTIONS = ['sup_pay', 'sup_acct', 'sup_tech', 'sup_exam'];

const C = () => (AL.crew = AL.crew || { ctx: {}, open: '', busy: '', last: {}, queue: [] });

try { AL.crewTeams = {}; Object.keys(CREW).forEach((k) => { AL.crewTeams[k] = CREW[k].lead.name; }); } catch (e) {}

export function crewCtx(sec) {
  const c = C();
  c.ctx[sec] = c.ctx[sec] || [];
  return c.ctx[sec];
}

export function crewRemember(sec, who, text) {
  const arr = crewCtx(sec);
  arr.push({ who, text: String(text || '').slice(0, 1200), at: Date.now() });
  if (arr.length > 24) arr.splice(0, arr.length - 24);
  save();
  return arr;
}

export function crewPrompt(sec, q) {
  const c = CREW[sec];
  const ctx = crewCtx(sec).slice(-8).map((m) => (m.who === 'me' ? 'المستخدم: ' : 'المساعد: ') + m.text).join('\n');
  const who = (c && c.lead && c.lead.name) || 'المساعد';
  const sys = (c && c.lead && c.lead.sys) || '';
  return 'تعليمات المساعد: ' + sys + '\n' + (ctx ? 'الكلام اللي فات:\n' + ctx + '\n' : '') + 'سؤال المستخدم: ' + String(q || '').trim();
}

function pick(res) {
  const t = String((res && res.text) || '').trim();
  return t.length >= MIN_OK ? t : '';
}

/* قائد ← نائب ← رد مكتوب. السياق مشترك، فالنائب بيكمل من غير ما المستخدم يعيد كلامه. */
export async function askCrew(sec, q) {
  const c = CREW[sec];
  if (!c) return { text: '', by: 'none' };
  const question = String(q || '').trim();
  if (question) crewRemember(sec, 'me', question);
  const ask = (h) => {
    const prompt = 'تعليمات المساعد: ' + h.sys + '\n' +
      (crewCtx(sec).length > 1 ? 'الكلام اللي فات:\n' + crewCtx(sec).slice(-8, -1).map((m) => (m.who === 'me' ? 'المستخدم: ' : 'المساعد: ') + m.text).join('\n') + '\n' : '') +
      'سؤال المستخدم: ' + question;
    return AL.answerEx(prompt).then((r) => pick(r)).catch(() => '');
  };
  let text = '';
  let by = 'lead';
  try { text = await ask(c.lead); } catch (e) { text = ''; }
  if (!text && c.deputy) {
    by = 'deputy';
    try { text = await ask(c.deputy); } catch (e) { text = ''; }
  }
  if (!text && c.helper) {
    by = 'helper';
    try { text = await ask(c.helper); } catch (e) { text = ''; }
  }
  if (!text) { by = 'fallback'; text = (c.lead && c.lead.fb) || (c.deputy && c.deputy.fb) || 'مش قادر أرد دلوقتي. جرّب تاني.'; }
  crewRemember(sec, 'bot', text);
  const cc = C();
  cc.last[sec] = { by: by, at: Date.now(), text: text };
  save();
  return { text: text, by: by };
}

export function supportRecord(sec, text) {
  const c = C();
  c.queue = c.queue || [];
  c.queue.push({ at: Date.now(), sec: sec, text: String(text || '').slice(0, 600) });
  if (c.queue.length > 50) c.queue = c.queue.slice(-50);
  save();
  return c.queue.length;
}

export function supportQueue() { return (C().queue || []).slice(); }

/* ---------- واجهة صغيرة للفريق ---------- */
export function crewBox(sec) {
  const c = CREW[sec];
  if (!c) return '';
  const cc = C();
  const last = cc.last[sec];
  const isSup = SUPPORT_SECTIONS.indexOf(sec) >= 0;
  return `<div class="card stack" id="crewBox">
    <b>${esc(c.lead.name)}</b>
    <p class="small muted" style="margin:0">${esc(isSup ? 'بيسجل مشكلتك ويوصّلها لأمجد، ومش بيدخل حسابك أبدًا.' : 'معه نائب ومساعد، ولو واحد فيهم وقع التاني بيكمل.')}</p>
    <input id="crewIn" type="text" placeholder="اكتب سؤالك هنا" aria-label="سؤالك للمساعد" />
    <div class="row wrap">
      <button class="btn primary" data-act="crew:send:${sec}">ابعت</button>
      <button class="btn sm" data-act="crew:say:${sec}">اسمع الرد</button>
    </div>
    <p id="crewOut" class="small" role="status" aria-live="polite">${last ? esc(last.text) : ''}</p>
    ${isSup ? `<button class="btn sm ghost" data-act="crew:queue:${sec}">سجّل المشكلة لأمجد</button>` : ''}
  </div>`;
}

/* أسماء الفرق عشان شريط المساعد يعرف يعرض زرار الفريق */
export function crewTeamsMap() {
  const out = {};
  Object.keys(CREW).forEach((k) => { out[k] = CREW[k].lead.name; });
  return out;
}

AL.acts['crew:open'] = (arg) => {
  const sec = String(arg || '').split(':')[0];
  if (!CREW[sec]) return;
  const cc = C();
  cc.open = sec;
  const main = document.getElementById('main');
  if (!main) return;
  const old = document.getElementById('crewBox');
  if (old) old.remove();
  const d = document.createElement('div');
  d.innerHTML = crewBox(sec);
  main.appendChild(d.firstElementChild);
  const el = document.getElementById('crewIn');
  if (el) { try { el.focus(); } catch (e) {} }
  speak(CREW[sec].lead.name + ' معاه نائب ومساعد. اكتب سؤالك.');
};

AL.acts['crew:send'] = async (arg) => {
  const sec = String(arg || '').split(':')[0];
  const c = CREW[sec];
  if (!c) return;
  const el = document.getElementById('crewIn');
  const q = ((el && el.value) || '').trim();
  if (!q) { toast('اكتب سؤالك الأول'); speak('اكتب سؤالك الأول.'); return; }
  const cc = C();
  cc.busy = sec;
  const out = document.getElementById('crewOut');
  if (out) out.textContent = 'بفكر…';
  const r = await askCrew(sec, q);
  cc.busy = '';
  const o2 = document.getElementById('crewOut');
  if (o2) o2.textContent = r.text;
  if (SUPPORT_SECTIONS.indexOf(sec) >= 0) supportRecord(sec, q + ' — ' + r.text);
  speak(r.text);
};

AL.acts['crew:say'] = (arg) => {
  const sec = String(arg || '').split(':')[0];
  const last = C().last[sec];
  if (last && last.text) { speak(last.text); return; }
  speak('لسه مفيش رد. اكتب سؤالك وابعت.');
};

AL.acts['crew:queue'] = (arg) => {
  const sec = String(arg || '').split(':')[0];
  const last = C().last[sec];
  const q = last ? last.text : '';
  supportRecord(sec, q);
  toast('المشكلة اتسجلت وهتوصل لأمجد');
  speak('المشكلة اتسجلت، وهتوصل لأمجد.');
};

/* ---------- وكيل الفيديو: بيكتب سكريبت ومشاهد، ومستعد لموديل مدفوع لما يتوصل مفتاحه ---------- */
export function videoAgentReady() {
  const k = (AL.S.settings && AL.S.settings.videoKey) || '';
  return { ready: !!k, model: (AL.S.settings && AL.S.settings.videoModel) || 'veo' };
}

export function videoAgentNote() {
  const r = videoAgentReady();
  return r.ready
    ? 'مفتاح موديل الفيديو متوصل. الطلب هيتحوّل للموديل المدفوع، والسكريبت جاهز.'
    : 'موديل الفيديو محتاج مفتاح مدفوع. التطبيق بيكتب السكريبت والمشاهد وبيبعت الطلب، ومش بيعمل الفيديو.';
}

AL.videoAgentNote = videoAgentNote;
AL.crewMod = { crewPrompt: crewPrompt, crewRemember: crewRemember, askCrew: askCrew, supportQueue: supportQueue };
