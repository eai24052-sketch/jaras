import { $, $$, el, api, attempt, toast, calm } from './core.js';

const COLOURS = { العربية: '#FFB3A7', الرياضيات: '#9CC4FF', العلوم: '#A5E3B5', الإنجليزية: '#FFD66B', الاجتماعيات: '#E3BFFF', الحاسوب: '#9FE5E6', الفنية: '#FFBFE0', الرياضة: '#D3E07A' };
const bell = $('.bell'), grid = $('.grid');
let school, plan, code, view = 0, focus = null;

function draw(move) {
  const before = new Map(move && !calm ? $$('.lesson', grid).map(n => [n.dataset.key, n.getBoundingClientRect()]) : []);
  const seen = {}, lessons = plan.lessons.filter(l => l.group === view).sort((a, b) => a.day - b.day || a.period - b.period);
  const node = l => {
    const t = school.teachers[l.teacher], key = l.teacher + (seen[l.teacher] = (seen[l.teacher] ?? 0) + 1);
    return el('button', { class: 'lesson' + (focus && focus !== l.teacher ? ' dim' : ''), 'data-key': key, style: { '--c': COLOURS[t.subject] }, onclick: () => { focus = focus === l.teacher ? null : l.teacher; draw(); describe(); } }, t.subject, el('small', {}, t.name));
  };
  grid.replaceChildren(el('span'), ...Array.from({ length: school.periods }, (_, p) => el('span', { class: 'head' }, `الحصة ${p + 1}`)),
    ...school.days.flatMap((name, day) => [el('span', { class: 'day' }, name), ...Array.from({ length: school.periods }, (_, period) => {
      const l = lessons.find(x => x.day === day && x.period === period);
      return el('div', { class: 'cell' }, l && node(l));
    })]));
  if (!move || calm) return;
  $$('.lesson', grid).forEach((n, i) => { // every block travels from where it was, or falls in
    const to = n.getBoundingClientRect(), from = before.get(n.dataset.key);
    const dx = from ? from.left - to.left : (Math.random() - .5) * 700, dy = from ? from.top - to.top : -500 - Math.random() * 300;
    n.animate([{ transform: `translate(${dx}px, ${dy}px) rotate(${(Math.random() - .5) * 50}deg)` }, { transform: `translate(${dx * .2}px, ${dy * .2 - 24}px) rotate(${(Math.random() - .5) * 14}deg)`, offset: .6 }, { transform: 'none' }], { duration: 850, delay: i * 18, easing: 'cubic-bezier(.3, .8, .3, 1)', fill: 'backwards' });
  });
}
function describe() {
  const t = focus && school.teachers[focus], mine = focus && plan.lessons.filter(l => l.teacher === focus);
  $('.state').textContent = t ? `${t.name}: ${mine.length} حصة في الأسبوع خلال ${new Set(mine.map(l => l.day)).size} أيام` : `${plan.lessons.length} حصة لأربعة صفوف، بدون أي تعارض. اضغط على حصة لتتبع مدرسها.`;
}
const ring = () => { bell.classList.remove('ringing'); void bell.offsetWidth; bell.classList.add('ringing'); };

async function build() {
  ring();
  const daysOff = {};
  $$('.offs input:checked').forEach(i => (daysOff[i.name] ??= []).push(+i.value));
  await attempt(async () => {
    const r = await api('/plans', { daysOff });
    plan = r; code = r.code; focus = null;
    history.replaceState(null, '', '/?plan=' + code);
    if (grid.getBoundingClientRect().bottom < 0 || grid.getBoundingClientRect().top > innerHeight * .8) $('.views').scrollIntoView();
    draw(true); describe();
  });
}
bell.addEventListener('click', build);
$('.build').addEventListener('click', build);
$('.copy').addEventListener('click', () => { const link = `${location.origin}/?plan=${code}`; navigator.clipboard.writeText(link).then(() => toast('نُسخ رابط الجدول'), () => toast(link)); });

attempt(async () => {
  code = new URLSearchParams(location.search).get('plan') ?? 'SCHOOL';
  school = await api('/school');
  try { plan = await api('/plans/' + encodeURIComponent(code)); } catch (e) { toast(e.message, true); code = 'SCHOOL'; plan = await api('/plans/SCHOOL'); }
  $('.views').append(...school.classes.map((name, i) => el('button', { role: 'tab', 'aria-selected': String(i === 0), onclick: e => { view = i; $$('.views button').forEach(b => b.setAttribute('aria-selected', String(b === e.target))); draw(true); } }, 'الصف ' + name)));
  $('.people').append(...Object.entries(school.teachers).map(([id, t]) => el('div', { class: 'person', style: { '--c': COLOURS[t.subject] } }, el('b', {}, t.name), `، ${t.subject}`,
    el('div', { class: 'offs' }, school.days.map((d, i) => el('label', {}, el('input', { type: 'checkbox', name: id, value: i, checked: plan.daysOff[id]?.includes(i) }), d))))));
  $('.lead').textContent = `اضغط الجرس، وشاهد ${plan.lessons.length} حصة تجد أماكنها بدون أي تعارض.`;
  ring(); draw(true); describe();
});
