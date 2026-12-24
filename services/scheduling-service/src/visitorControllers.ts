import { and, asc, count, desc, eq, gte, ilike, isNull, lt, or } from 'drizzle-orm';
import { db } from '../../shared/db';
import { visitors } from '../../shared/schema';
import { addDays, HttpError, istInstant, oneOf, optionalDate, paging, phoneNumber, requiredText, route, searchPattern, text, todayIST } from './http';

const VISIT_PURPOSES = ['ADMISSION', 'PARENT', 'INTERVIEW', 'DELIVERY', 'SERVICE', 'OTHER'] as const;

export const listVisitors = route(['ADMIN'], async ({ query }) => {
  const { limit, offset } = paging(query, 20);
  const like = searchPattern(query.q), day = optionalDate(query.day, 'Day');
  const on = (d: string) => and(gte(visitors.arrivedAt, istInstant(d)), lt(visitors.arrivedAt, istInstant(addDays(d, 1))));
  const where = and(query.inside === '1' ? isNull(visitors.leftAt) : undefined, day ? on(day) : undefined, like ? or(ilike(visitors.fullName, like), ilike(visitors.phone, like), ilike(visitors.toMeet, like)) : undefined);
  const [rows, [{ n }], [{ inside }], [{ today }]] = await Promise.all([
    db.select({ id: visitors.id, fullName: visitors.fullName, phone: visitors.phone, purpose: visitors.purpose, toMeet: visitors.toMeet, note: visitors.note, arrivedAt: visitors.arrivedAt, leftAt: visitors.leftAt }).from(visitors).where(where).orderBy(desc(visitors.arrivedAt), asc(visitors.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(visitors).where(where),
    db.select({ inside: count() }).from(visitors).where(isNull(visitors.leftAt)),
    db.select({ today: count() }).from(visitors).where(on(todayIST())),
  ]);
  return { visitors: rows, total: Number(n), inside: Number(inside), today: Number(today) };
});
const fields = (body: any) => ({ fullName: requiredText(body.fullName, 'Name', 120), phone: phoneNumber(body.phone), purpose: oneOf(body.purpose, VISIT_PURPOSES, 'Reason'), toMeet: text(body.toMeet, 'Who they came to meet', { max: 120 }), note: text(body.note, 'Note', { max: 500 }) });
export const createVisitor = route(['ADMIN'], async ({ user, body }) => ({ visitor: (await db.insert(visitors).values({ ...fields(body), recordedBy: user.id }).returning())[0] }));
export const updateVisitor = route(['ADMIN'], async ({ params, body }) => {
  const [visitor] = await db.update(visitors).set(fields(body)).where(eq(visitors.id, params.id)).returning();
  if (!visitor) throw new HttpError(404, 'Visitor not found.');
  return { visitor };
});
export const visitorLeft = route(['ADMIN'], async ({ params }) => {
  const [visitor] = await db.update(visitors).set({ leftAt: new Date() }).where(and(eq(visitors.id, params.id), isNull(visitors.leftAt))).returning();
  if (!visitor) throw new HttpError(409, 'This visitor has already left.');
  return { visitor };
});
export const deleteVisitor = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(visitors).where(eq(visitors.id, params.id)).returning({ id: visitors.id })).length) throw new HttpError(404, 'Visitor not found.');
  return {};
});
