/** Places weekly lessons so that no teacher, student or room is in two places at once. */
export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Day = (typeof DAYS)[number];
export interface Lesson { batchId: string; subject: string; teacherId: string; students: string[]; mode: 'ONLINE' | 'OFFLINE'; perWeek: number }
export interface Period { from: string; to: string }
export interface Placed { batchId: string; subject: string; teacherId: string; mode: 'ONLINE' | 'OFFLINE'; day: Day; from: string; to: string; room: string | null }
export interface Busy { day: Day; from: string; to: string; teacherId: string; students: string[]; room: string | null; label: string }
export interface Room { name: string; capacity: number }

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const overlaps = (a: Period, b: Period) => mins(a.from) < mins(b.to) && mins(b.from) < mins(a.to);

export function solveTimetable({ lessons, days, periods, rooms, busy, maxPerTeacherDay, budgetMs = 1500 }: { lessons: Lesson[]; days: Day[]; periods: Period[]; rooms: Room[]; busy: Busy[]; maxPerTeacherDay: number; budgetMs?: number }) {
  const slots = days.flatMap((day) => periods.map((p) => ({ day, ...p }))), byRoom = [...rooms].sort((a, b) => a.capacity - b.capacity);
  const clash = slots.map((s) => slots.map((o) => s.day === o.day && overlaps(s, o)));
  const sets = lessons.map((l) => new Set(l.students));
  const shares = lessons.map((a, i) => lessons.map((b, j) => i === j || a.batchId === b.batchId || a.teacherId === b.teacherId || b.students.some((s) => sets[i].has(s))));
  const fixed = slots.map((s) => busy.filter((b) => b.day === s.day && overlaps(b, s)));
  const free = lessons.map((l, i) => slots.map((_, k) => !fixed[k].some((b) => b.teacherId === l.teacherId || b.students.some((s) => sets[i].has(s)))));
  const units = lessons.flatMap((l, i) => Array.from({ length: l.perWeek }, () => i));
  let best: { placed: { unit: number; slot: number; room: string | null }[]; missing: number[] } | null = null;
  const stopAt = Date.now() + budgetMs;

  for (let run = 0; run === 0 || (best!.missing.length > 0 && Date.now() < stopAt); run++) {
    const placed: { unit: number; slot: number; room: string | null }[] = [], missing: number[] = [], left = [...units];
    const options = (u: number) => slots.flatMap((s, k) => {
      if (!free[u][k]) return [];
      const at = placed.filter((p) => clash[k][p.slot]);
      if (at.some((p) => shares[u][p.unit])) return [];
      const sameDay = placed.filter((p) => slots[p.slot].day === s.day);
      if (sameDay.filter((p) => lessons[p.unit].teacherId === lessons[u].teacherId).length >= maxPerTeacherDay) return [];
      let room: string | null = null;
      if (lessons[u].mode === 'OFFLINE') {
        const used = new Set([...at.map((p) => p.room), ...fixed[k].map((b) => b.room)]);
        const r = byRoom.find((x) => x.capacity >= lessons[u].students.length && !used.has(x.name));
        if (!r) return [];
        room = r.name;
      }
      // Spread a subject over the week, then keep each batch's day light.
      const cost = 10 * sameDay.filter((p) => p.unit === u).length + sameDay.filter((p) => lessons[p.unit].batchId === lessons[u].batchId).length;
      return [{ slot: k, room, cost: cost + Math.random() * (run === 0 ? 0.1 : 3) }];
    });
    while (left.length > 0) {
      // Hardest lesson first: the one with the fewest places left to go.
      const choices = [...new Set(left)].map((u) => ({ u, o: options(u) })).map((c) => ({ ...c, slack: c.o.length - left.filter((x) => x === c.u).length + Math.random() * (run === 0 ? 0 : 2) })).sort((a, b) => a.slack - b.slack);
      const { u, o } = choices[0]; left.splice(left.indexOf(u), 1);
      if (o.length === 0) missing.push(u);
      else { const pick = o.reduce((a, b) => (b.cost < a.cost ? b : a)); placed.push({ unit: u, slot: pick.slot, room: pick.room }); }
    }
    if (!best || missing.length < best.missing.length) best = { placed, missing };
  }
  const count = new Map<number, number>();
  for (const u of best!.missing) count.set(u, (count.get(u) ?? 0) + 1);
  return {
    entries: best!.placed.map((p): Placed => { const l = lessons[p.unit], s = slots[p.slot]; return { batchId: l.batchId, subject: l.subject, teacherId: l.teacherId, mode: l.mode, day: s.day, from: s.from, to: s.to, room: p.room }; }),
    unplaced: [...count].map(([u, n]) => ({
      batchId: lessons[u].batchId, subject: lessons[u].subject, count: n,
      reason: lessons[u].mode === 'OFFLINE' && !rooms.some((r) => r.capacity >= lessons[u].students.length) ? `No room has ${lessons[u].students.length} seats.`
        : !free[u].some(Boolean) ? 'The teacher or students already have classes at all of these times.' : 'Not enough free times for the teacher, students and rooms together.',
    })),
  };
}

/** Every clash between two entries, in words. Used to re-check before saving. */
export function findClashes(items: (Busy & { batchId?: string })[], against: Busy[]): string[] {
  const out = new Set<string>();
  items.forEach((a, i) => [...items.slice(i + 1), ...against].forEach((b) => {
    if (a.day !== b.day || !overlaps(a, b)) return;
    const when = `${a.day} ${a.from}`;
    if (a.teacherId === b.teacherId) out.add(`${a.label} and ${b.label} have the same teacher on ${when}.`);
    else if (a.room && a.room === b.room) out.add(`${a.label} and ${b.label} are both in ${a.room} on ${when}.`);
    else { const set = new Set(b.students); if (a.students.some((s) => set.has(s))) out.add(`${a.label} and ${b.label} share students on ${when}.`); }
  }));
  return [...out];
}
