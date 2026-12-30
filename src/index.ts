import { z } from 'zod';
import { audit, body, createApp, fail, insertRows, limit, newCode, type Board } from './core.ts';
import { CLASSES, DAYS, PERIODS, TEACHERS, solve, substitutes, type DaysOff, type Lesson } from './domain.ts';

const app = createApp({
  tables: ['plans', 'absences'],
  seed: ({ DB }) => [
    insertRows(DB, 'plans', ['code', 'owner', 'days_off', 'lessons', 'created_at'], [['SCHOOL', '', '{}', JSON.stringify(solve({}, 1)), Date.now()]]),
    insertRows(DB, 'absences', ['teacher', 'day'], [['eng', 1]])],
});

app.get('/school', c => c.json({ days: DAYS, periods: PERIODS, classes: CLASSES, teachers: TEACHERS }));

app.get('/plans/:code', async c => {
  const row = await c.env.DB.prepare('SELECT days_off, lessons FROM plans WHERE code = ?').bind(c.req.param('code').toUpperCase()).first<{ days_off: string; lessons: string }>();
  if (!row) return fail(404, 'هذا الجدول غير موجود، ربما انتهت مدته');
  return c.json({ daysOff: JSON.parse(row.days_off) as DaysOff, lessons: JSON.parse(row.lessons) as Lesson[] });
});

app.post('/plans', async c => {
  await limit(c, 'plans', 30, 600);
  const { daysOff } = await body(c, z.object({ daysOff: z.partialRecord(z.enum(Object.keys(TEACHERS) as [string, ...string[]]), z.array(z.number().int().min(0).max(DAYS.length - 1)).max(DAYS.length)) }));
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const lessons = solve(daysOff as DaysOff, seed, 1500);
  if (!lessons) return fail(409, 'لا يوجد جدول يحقق كل هذه الإجازات. قلّل أيام إجازة المدرس صاحب الحصص الأكثر.');
  const code = newCode();
  await c.env.DB.prepare('INSERT INTO plans (code, owner, days_off, lessons, created_at) VALUES (?, ?, ?, ?, ?)').bind(code, c.get('owner'), JSON.stringify(daysOff), JSON.stringify(lessons), Date.now()).run();
  await audit(c, 'توليد جدول', code, 'public');
  return c.json({ code, daysOff, lessons }, 201);
});

app.get('/staff/board', async c => {
  const [plan, absences] = await Promise.all([
    c.env.DB.prepare(`SELECT lessons FROM plans WHERE code = 'SCHOOL'`).first<{ lessons: string }>(),
    c.env.DB.prepare('SELECT teacher, day FROM absences ORDER BY day LIMIT 50').all<{ teacher: string; day: number }>()]);
  const lessons = JSON.parse(plan!.lessons) as Lesson[];
  const taken = new Set<string>();
  const uncovered = absences.results.flatMap(({ teacher, day }) => {
    const absent = new Set(absences.results.filter(a => a.day === day).map(a => a.teacher));
    return lessons.filter(l => l.teacher === teacher && l.day === day).sort((a, b) => a.period - b.period).map(l => {
      const cover = substitutes(lessons, absent, day, l.period, TEACHERS[teacher]!.subject).find(t => !taken.has(`${t}|${day}|${l.period}`));
      if (cover) taken.add(`${cover}|${day}|${l.period}`);
      return { ...l, cover };
    });
  });
  return c.json<Board>({
    stats: [{ label: 'مدرس غائب هذا الأسبوع', value: absences.results.length }, { label: 'حصة تحتاج بديلاً', value: uncovered.length }, { label: 'حصة في الأسبوع', value: lessons.length }],
    forms: [{ title: 'تسجيل غياب', path: '/staff/absences', submit: 'سجّل الغياب', fields: [
      { name: 'teacher', label: 'المدرس', options: Object.entries(TEACHERS).map(([id, t]) => [id, `${t.name}، ${t.subject}`]) }, { name: 'day', label: 'اليوم', options: DAYS.map((d, i) => [String(i), d]) }] }],
    columns: ['اليوم', 'الحصة', 'الصف', 'الغائب', 'البديل المقترح'],
    rows: [
      ...absences.results.map(a => ({ cells: [DAYS[a.day]!, 'اليوم كله', '', TEACHERS[a.teacher]!.name, ''], tone: 'bad' as const, actions: [{ label: 'ألغِ الغياب', path: '/staff/absences/remove', body: a }] })),
      ...uncovered.map(l => ({ cells: [DAYS[l.day]!, l.period + 1, CLASSES[l.group]!, TEACHERS[l.teacher]!.name, l.cover ? `${TEACHERS[l.cover]!.name} (${TEACHERS[l.cover]!.subject})` : 'لا يوجد مدرس متفرغ'], tone: l.cover ? 'good' as const : 'bad' as const }))],
  });
});
const absence = z.object({ teacher: z.enum(Object.keys(TEACHERS) as [string, ...string[]]), day: z.coerce.number().int().min(0).max(DAYS.length - 1) });
app.post('/staff/absences', async c => {
  const { teacher, day } = await body(c, absence);
  await c.env.DB.prepare('INSERT OR IGNORE INTO absences (teacher, day) VALUES (?, ?)').bind(teacher, day).run();
  await audit(c, 'تسجيل غياب', `${teacher}-${day}`);
  return c.json({ ok: true }, 201);
});
app.post('/staff/absences/remove', async c => {
  const { teacher, day } = await body(c, absence);
  await c.env.DB.prepare('DELETE FROM absences WHERE teacher = ? AND day = ?').bind(teacher, day).run();
  await audit(c, 'إلغاء غياب', `${teacher}-${day}`);
  return c.json({ ok: true });
});

export default app;
