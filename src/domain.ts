export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
export const PERIODS = 6;
export const CLASSES = ['الأول أ', 'الأول ب', 'الثاني أ', 'الثاني ب'];
export const TEACHERS: Record<string, { name: string; subject: string; hours: number; classes: number[] }> = {
  ara1: { name: 'أ. سعاد', subject: 'العربية', hours: 5, classes: [0, 1] }, ara2: { name: 'أ. كريم', subject: 'العربية', hours: 5, classes: [2, 3] },
  mat1: { name: 'أ. ليث', subject: 'الرياضيات', hours: 5, classes: [0, 2] }, mat2: { name: 'أ. هدى', subject: 'الرياضيات', hours: 5, classes: [1, 3] },
  sci: { name: 'أ. زينب', subject: 'العلوم', hours: 4, classes: [0, 1, 2, 3] }, eng: { name: 'أ. عمر', subject: 'الإنجليزية', hours: 4, classes: [0, 1, 2, 3] },
  soc: { name: 'أ. رنا', subject: 'الاجتماعيات', hours: 3, classes: [0, 1, 2, 3] }, comp: { name: 'أ. مصطفى', subject: 'الحاسوب', hours: 2, classes: [0, 1, 2, 3] },
  art: { name: 'أ. دينا', subject: 'الفنية', hours: 2, classes: [0, 1, 2, 3] }, pe: { name: 'أ. فراس', subject: 'الرياضة', hours: 2, classes: [0, 1, 2, 3] },
};
export type Lesson = { teacher: string; group: number; day: number; period: number };
export type DaysOff = Record<string, number[]>;

function generator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Places the busiest teachers first. When a lesson has no free slot, it takes one and sends the
 * lessons in its way back to the pile (min-conflicts repair). Same seed, same timetable.
 */
export function solve(daysOff: DaysOff = {}, seed = 1, limit = 6000): Lesson[] | null {
  const random = generator(seed);
  const free = (t: string) => DAYS.length - new Set(daysOff[t] ?? []).size;
  const load = (t: string) => (TEACHERS[t]!.hours * TEACHERS[t]!.classes.length) / Math.max(0.1, free(t));
  const pile = Object.entries(TEACHERS).flatMap(([teacher, t]) => t.classes.flatMap(group => Array.from({ length: t.hours }, () => ({ teacher, group }))))
    .sort((a, b) => load(a.teacher) - load(b.teacher));
  // A teacher with more lessons than open periods can never fit
  if (Object.keys(TEACHERS).some(t => load(t) > PERIODS)) return null;
  const placed: Lesson[] = [];
  const recent = new Map<string, number>();
  for (let step = 0; pile.length; step++) {
    if (step > limit) return null;
    const { teacher, group } = pile.pop()!;
    let best: { day: number; period: number; clash: Lesson[] } | null = null, bestCost = Infinity;
    for (let day = 0; day < DAYS.length; day++) {
      if (daysOff[teacher]?.includes(day)) continue;
      const sameDay = placed.filter(l => l.day === day && l.teacher === teacher && l.group === group).length;
      for (let period = 0; period < PERIODS; period++) {
        const clash = placed.filter(l => l.day === day && l.period === period && (l.teacher === teacher || l.group === group));
        const cost = clash.length * 10 + sameDay * 4 + (recent.get(`${teacher}${group}${day}${period}`) ?? 0) * 3 + random();
        if (cost < bestCost) { bestCost = cost; best = { day, period, clash }; }
      }
    }
    if (!best) return null;
    for (const lesson of best.clash) {
      placed.splice(placed.indexOf(lesson), 1);
      pile.push({ teacher: lesson.teacher, group: lesson.group });
    }
    const key = `${teacher}${group}${best.day}${best.period}`;
    recent.set(key, (recent.get(key) ?? 0) + 1);
    placed.push({ teacher, group, day: best.day, period: best.period });
  }
  return placed;
}

export function conflicts(lessons: Lesson[], daysOff: DaysOff = {}) {
  const seen = new Set<string>();
  let count = 0;
  for (const l of lessons) {
    if (daysOff[l.teacher]?.includes(l.day)) count++;
    for (const key of [`t${l.teacher}|${l.day}|${l.period}`, `g${l.group}|${l.day}|${l.period}`]) seen.has(key) ? count++ : seen.add(key);
  }
  return count;
}

/** Teachers free in that period: same subject first, then whoever has the lightest day */
export function substitutes(lessons: Lesson[], absent: Set<string>, day: number, period: number, subject: string) {
  const today = lessons.filter(l => l.day === day);
  return Object.keys(TEACHERS).filter(t => !absent.has(t) && !today.some(l => l.period === period && l.teacher === t))
    .sort((a, b) => Number(TEACHERS[b]!.subject === subject) - Number(TEACHERS[a]!.subject === subject) || today.filter(l => l.teacher === a).length - today.filter(l => l.teacher === b).length);
}
