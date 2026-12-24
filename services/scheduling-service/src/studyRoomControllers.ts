import { db } from '../../shared/db';
import { admins, receipts, students, studyBookings, studySeats, studySlots, users } from '../../shared/schema';
import { and, asc, desc, eq, gt, gte, lt, lte, or, sql } from 'drizzle-orm';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { phone } from './admission';
import { PAYMENT_MODES, receiptNumber } from './feeCredits';
import { addDays, dateRange, hhmm, HttpError, isoDate, oneOf, requiredText, route, rupees, text, todayIST } from './http';

// Reading-room seats rented by slot and date range. Separate from the book library.

export const getStudyRoomAdmin = route(['ADMIN'], async () => {
  const [seats, slots, bookings] = await Promise.all([
    db.select().from(studySeats).orderBy(sql`length(${studySeats.seatNumber})`, asc(studySeats.seatNumber)),
    db.select().from(studySlots).orderBy(asc(studySlots.startTime)),
    db.select({ b: studyBookings, seatNumber: studySeats.seatNumber, slotName: studySlots.name, startTime: studySlots.startTime, endTime: studySlots.endTime, receipt: receipts }).from(studyBookings)
      .innerJoin(studySeats, eq(studySeats.id, studyBookings.seatId)).innerJoin(studySlots, eq(studySlots.id, studyBookings.slotId))
      .leftJoin(receipts, and(eq(receipts.refId, studyBookings.id), eq(receipts.kind, 'STUDY_ROOM'))).orderBy(desc(studyBookings.createdAt)).limit(1000),
  ]);
  return {
    today: todayIST(), seats, slots,
    bookings: bookings.map(({ b, receipt, ...r }) => ({ ...b, ...r, receipt: receipt ? { ...receipt, number: receiptNumber(receipt.seq) } : null })),
  };
});

/** Adds one seat, or a numbered run such as prefix "A", 1 to 20. */
export const createSeats = route(['ADMIN'], async ({ body }) => {
  const zone = text(body.zone, 'Zone', { max: 50 });
  let numbers: string[];
  if (body.from != null && body.to != null) {
    const prefix = text(body.prefix, 'Prefix', { max: 10 }) ?? '';
    const from = Number(body.from), to = Number(body.to);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to - from > 299) throw new HttpError(400, 'Enter a valid seat range of up to 300 seats.');
    numbers = Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
  } else numbers = [requiredText(body.seatNumber, 'Seat number', 20)];
  const seats = await db.insert(studySeats).values(numbers.map((seatNumber) => ({ seatNumber, zone }))).onConflictDoNothing().returning();
  if (seats.length === 0) throw new HttpError(409, 'Those seat numbers already exist.');
  return { created: seats.length, skipped: numbers.length - seats.length };
});

export const updateSeat = route(['ADMIN'], async ({ params, body }) => {
  const [seat] = await db.update(studySeats).set({ seatNumber: requiredText(body.seatNumber, 'Seat number', 20), zone: text(body.zone, 'Zone', { max: 50 }), isActive: body.isActive !== false }).where(eq(studySeats.id, params.id)).returning();
  if (!seat) throw new HttpError(404, 'Seat not found.');
  return { seat };
});

export const deleteSeat = route(['ADMIN'], async ({ params }) => {
  await db.delete(studySeats).where(eq(studySeats.id, params.id));
  return {};
});

export const saveSlot = route(['ADMIN'], async ({ params, body }) => {
  const values = { name: requiredText(body.name, 'Name', 50), startTime: hhmm(body.startTime, 'Start time'), endTime: hhmm(body.endTime, 'End time'), monthlyFee: rupees(body.monthlyFee, 'Monthly fee'), isActive: body.isActive !== false };
  if (values.endTime <= values.startTime) throw new HttpError(400, 'End time must be after the start time.');
  if (!params.id) return { slot: (await db.insert(studySlots).values(values).returning())[0] };
  const [current] = await db.select().from(studySlots).where(eq(studySlots.id, params.id)).limit(1);
  if (!current) throw new HttpError(404, 'Slot not found.');
  // Widening a slot could make two existing bookings overlap on the same seat.
  if (current.startTime !== values.startTime || current.endTime !== values.endTime) {
    const [live] = await db.select({ id: studyBookings.id }).from(studyBookings).where(and(eq(studyBookings.slotId, current.id), eq(studyBookings.status, 'ACTIVE'), gte(studyBookings.endDate, todayIST()))).limit(1);
    if (live) throw new HttpError(409, 'This slot has current bookings, so its times cannot change. Add a new slot instead.');
  }
  return { slot: (await db.update(studySlots).set(values).where(eq(studySlots.id, params.id)).returning())[0] };
});

export const deleteSlot = route(['ADMIN'], async ({ params }) => {
  await db.delete(studySlots).where(eq(studySlots.id, params.id));
  return {};
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Range = { startDate: string; endDate: string };

/** Bookings that hold a seat on any of these days, at a time overlapping the slot. */
const holding = (slot: { startTime: string; endTime: string }, range: Range) => and(eq(studyBookings.status, 'ACTIVE'), lte(studyBookings.startDate, range.endDate), gte(studyBookings.endDate, range.startDate),
  lt(studySlots.startTime, slot.endTime), gt(studySlots.endTime, slot.startTime));

/** Locking the seat row serialises bookings for that seat, so two desks cannot both pass the overlap check. */
async function claimSeat(tx: Tx, seatId: string, slotId: string, range: Range) {
  const [seat] = await tx.select().from(studySeats).where(eq(studySeats.id, seatId)).for('update');
  const [slot] = await tx.select().from(studySlots).where(eq(studySlots.id, slotId));
  if (!seat?.isActive || !slot?.isActive) throw new HttpError(400, 'Choose an available seat and slot.');
  const [taken] = await tx.select({ name: studyBookings.memberName, slot: studySlots.name, until: studyBookings.endDate }).from(studyBookings).innerJoin(studySlots, eq(studySlots.id, studyBookings.slotId))
    .where(and(eq(studyBookings.seatId, seat.id), holding(slot, range))).limit(1);
  if (taken) throw new HttpError(409, `Seat ${seat.seatNumber} is booked by ${taken.name} (${taken.slot}) until ${taken.until}.`);
  return { seat, slot };
}

export const createBooking = route(['ADMIN'], async ({ user, body }) => {
  const range = dateRange(body);
  const feeAmount = rupees(body.feeAmount, 'Fee');
  let memberName = text(body.memberName, 'Name', { max: 100 });
  let memberPhone = phone(body.memberPhone, 'Phone');
  if (body.studentId) {
    const [s] = await db.select({ name: users.fullName, phone: students.phone }).from(students).innerJoin(users, eq(users.id, students.id)).where(eq(students.id, body.studentId)).limit(1);
    if (!s) throw new HttpError(404, 'Student not found.');
    memberName = s.name;
    memberPhone ??= s.phone;
  }
  if (!memberName) throw new HttpError(400, 'Choose a student or enter a name.');

  const booking = await db.transaction(async (tx) => {
    const { seat, slot } = await claimSeat(tx, body.seatId, body.slotId, range);
    const [row] = await tx.insert(studyBookings).values({ seatId: seat.id, slotId: slot.id, studentId: body.studentId || null, memberName: memberName!, memberPhone, ...range, feeAmount, createdBy: user.id, paidAt: feeAmount === 0 ? new Date() : null }).returning();
    return row;
  });
  return { booking };
});

const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

export const payBooking = route(['ADMIN'], async ({ user, params, body }) => {
  const paymentMode = oneOf(body.paymentMode, PAYMENT_MODES, 'Payment mode');
  const reference = text(body.reference, 'Reference', { max: 100, required: paymentMode !== 'CASH' });
  const receipt = await db.transaction(async (tx) => {
    const [b] = await tx.update(studyBookings).set({ paidAt: new Date() }).where(and(eq(studyBookings.id, params.id), eq(studyBookings.status, 'ACTIVE'), sql`${studyBookings.paidAt} is null`)).returning();
    if (!b) throw new HttpError(409, 'This booking is already paid or was cancelled.');
    const [seat] = await tx.select().from(studySeats).where(eq(studySeats.id, b.seatId));
    const [slot] = await tx.select().from(studySlots).where(eq(studySlots.id, b.slotId));
    const [r] = await tx.insert(receipts).values({
      kind: 'STUDY_ROOM', refId: b.id, studentId: b.studentId, payerName: b.memberName, amount: b.feeAmount, paymentMode, reference, issuedBy: user.id,
      description: `Study room seat ${seat.seatNumber}, ${slot.name} (${slot.startTime} to ${slot.endTime}), ${longDate(b.startDate)} to ${longDate(b.endDate)}`,
    }).returning();
    return r;
  });
  return { receipt: { ...receipt, number: receiptNumber(receipt.seq) } };
});

export const cancelBooking = route(['ADMIN'], async ({ params }) => {
  const [b] = await db.update(studyBookings).set({ status: 'CANCELLED' }).where(and(eq(studyBookings.id, params.id), eq(studyBookings.status, 'ACTIVE'))).returning();
  if (!b) throw new HttpError(409, 'This booking is already cancelled.');
  return { booking: b };
});

export const getMyStudyBookings = route(['STUDENT'], async ({ user }) => ({
  bookings: await db.select({
    id: studyBookings.id, startDate: studyBookings.startDate, endDate: studyBookings.endDate, feeAmount: studyBookings.feeAmount, paidAt: studyBookings.paidAt, status: studyBookings.status,
    seatNumber: studySeats.seatNumber, zone: studySeats.zone, slotName: studySlots.name, startTime: studySlots.startTime, endTime: studySlots.endTime,
  }).from(studyBookings).innerJoin(studySeats, eq(studySeats.id, studyBookings.seatId)).innerJoin(studySlots, eq(studySlots.id, studyBookings.slotId))
    .where(eq(studyBookings.studentId, user.id)).orderBy(desc(studyBookings.startDate)),
}));

// ── Students asking for a seat ──────────────────────────────────────────────
// A request is a booking row with status REQUESTED. It holds no seat until the office approves it.

/** Last day of an n-month booking: 5 Jan + 1 month ends 4 Feb. Same rule as the office form. */
function endAfterMonths(start: string, months: number) {
  const [y, m, d] = start.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return addDays(new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10), -1);
}

function requestedRange(from: any): Range & { months: number } {
  const startDate = isoDate(from.startDate, 'Start date');
  const months = Number(from.months);
  if (!Number.isInteger(months) || months < 1 || months > 12) throw new HttpError(400, 'Choose from 1 to 12 months.');
  if (startDate < todayIST()) throw new HttpError(400, 'The start date has passed.');
  if (startDate > addDays(todayIST(), 90)) throw new HttpError(400, 'Choose a start date in the next 90 days.');
  return { startDate, endDate: endAfterMonths(startDate, months), months };
}

/** Time slots, and the seats free for one slot and period. Never says who holds a seat. */
export const getStudySeatOptions = route(['STUDENT'], async ({ query }) => {
  const slots = await db.select({ id: studySlots.id, name: studySlots.name, startTime: studySlots.startTime, endTime: studySlots.endTime, monthlyFee: studySlots.monthlyFee }).from(studySlots).where(eq(studySlots.isActive, true)).orderBy(asc(studySlots.startTime));
  const slot = slots.find((s) => s.id === query.slotId);
  if (!slot) return { slots, seats: [] };
  const range = requestedRange(query);
  const [seats, taken] = await Promise.all([
    db.select({ id: studySeats.id, seatNumber: studySeats.seatNumber, zone: studySeats.zone }).from(studySeats).where(eq(studySeats.isActive, true)).orderBy(sql`length(${studySeats.seatNumber})`, asc(studySeats.seatNumber)),
    db.select({ seatId: studyBookings.seatId }).from(studyBookings).innerJoin(studySlots, eq(studySlots.id, studyBookings.slotId)).where(holding(slot, range)),
  ]);
  const held = new Set(taken.map((t) => t.seatId));
  return { slots, seats: seats.filter((s) => !held.has(s.id)), endDate: range.endDate, feeAmount: slot.monthlyFee * range.months };
});

export const requestStudySeat = route(['STUDENT'], async ({ user, body }) => {
  const { months, ...range } = requestedRange(body);
  const seatId = requiredText(body.seatId, 'Seat'), slotId = requiredText(body.slotId, 'Time slot');
  const done = await db.transaction(async (tx) => {
    // The student's own row is locked so a double tap cannot send two requests.
    const [me] = await tx.select({ phone: students.phone }).from(students).where(eq(students.id, user.id)).for('update');
    if (!me) throw new HttpError(403, 'Only students can ask for a seat.');
    const [seat] = await tx.select().from(studySeats).where(eq(studySeats.id, seatId));
    const [slot] = await tx.select().from(studySlots).where(eq(studySlots.id, slotId));
    if (!seat?.isActive || !slot?.isActive) throw new HttpError(400, 'Choose an available seat and time slot.');
    const [waiting] = await tx.select({ id: studyBookings.id }).from(studyBookings).where(and(eq(studyBookings.studentId, user.id), eq(studyBookings.status, 'REQUESTED'))).limit(1);
    if (waiting) throw new HttpError(409, 'You already have a request waiting for the office.');
    const clashes = await tx.select({ seatId: studyBookings.seatId, studentId: studyBookings.studentId }).from(studyBookings).innerJoin(studySlots, eq(studySlots.id, studyBookings.slotId))
      .where(and(holding(slot, range), or(eq(studyBookings.seatId, seat.id), eq(studyBookings.studentId, user.id))));
    if (clashes.some((c) => c.studentId === user.id)) throw new HttpError(409, 'You already have a seat at this time.');
    if (clashes.length) throw new HttpError(409, 'That seat has just been taken. Choose another one.');
    const [row] = await tx.insert(studyBookings).values({ seatId: seat.id, slotId: slot.id, studentId: user.id, memberName: user.fullName, memberPhone: me.phone, ...range, feeAmount: slot.monthlyFee * months, status: 'REQUESTED', createdBy: user.id }).returning();
    return { row, seat, slot };
  });
  const adminIds = (await db.select({ id: admins.id }).from(admins)).map((a) => a.id);
  await createBulkNotifications(adminIds, { category: 'SYSTEM', type: 'STUDY_SEAT_REQUEST', title: 'Study seat request', message: `${user.fullName} asked for seat ${done.seat.seatNumber}, ${done.slot.name}, from ${longDate(range.startDate)}.`, metadata: { url: '/study-room?tab=requests' } });
  return { booking: { id: done.row.id } };
});

export const withdrawStudyRequest = route(['STUDENT'], async ({ user, params }) => {
  const gone = await db.delete(studyBookings).where(and(eq(studyBookings.id, params.id), eq(studyBookings.studentId, user.id), eq(studyBookings.status, 'REQUESTED'))).returning({ id: studyBookings.id });
  if (!gone.length) throw new HttpError(409, 'The office has already answered this request.');
  return {};
});

/** Approves a request, on the seat asked for or another one the office picks. */
export const approveStudyRequest = route(['ADMIN'], async ({ params, body }) => {
  const feeAmount = rupees(body.feeAmount, 'Fee');
  const { booking, seat, slot } = await db.transaction(async (tx) => {
    const [r] = await tx.select().from(studyBookings).where(and(eq(studyBookings.id, params.id), eq(studyBookings.status, 'REQUESTED'))).for('update');
    if (!r) throw new HttpError(409, 'This request was already answered or withdrawn.');
    if (r.endDate < todayIST()) throw new HttpError(409, 'The dates asked for have passed. Decline it, or make a new booking.');
    const { seat, slot } = await claimSeat(tx, body.seatId || r.seatId, r.slotId, r);
    const [booking] = await tx.update(studyBookings).set({ status: 'ACTIVE', seatId: seat.id, feeAmount, paidAt: feeAmount === 0 ? new Date() : null }).where(eq(studyBookings.id, r.id)).returning();
    return { booking, seat, slot };
  });
  if (booking.studentId) await createNotification({
    userId: booking.studentId, category: 'SYSTEM', type: 'STUDY_SEAT_APPROVED', title: 'Study seat booked',
    message: `Seat ${seat.seatNumber}, ${slot.name}, is yours from ${longDate(booking.startDate)} to ${longDate(booking.endDate)}.${feeAmount ? ` Please pay ₹${feeAmount.toLocaleString('en-IN')} at the office.` : ''}`,
    metadata: { url: '/library' }, email: true,
  });
  return { booking };
});

export const declineStudyRequest = route(['ADMIN'], async ({ params, body }) => {
  const reason = requiredText(body.reason, 'Reason', 300);
  const [r] = await db.update(studyBookings).set({ status: 'DECLINED' }).where(and(eq(studyBookings.id, params.id), eq(studyBookings.status, 'REQUESTED'))).returning();
  if (!r) throw new HttpError(409, 'This request was already answered or withdrawn.');
  if (r.studentId) await createNotification({ userId: r.studentId, category: 'SYSTEM', type: 'STUDY_SEAT_DECLINED', title: 'Study seat not booked', message: `The office could not book your study seat. ${reason}`, metadata: { url: '/library' }, email: true });
  return {};
});
