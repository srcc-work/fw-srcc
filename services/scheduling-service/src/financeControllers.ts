import { and, asc, count, desc, eq, gte, ilike, isNotNull, isNull, lt, lte, or, sql, sum } from 'drizzle-orm';
import { db } from '../../shared/db';
import { expenses, feeInstallments, payslips, receipts, staffMembers, studentRegistrations, teacherPayments, users } from '../../shared/schema';
import { addDays, daysBetween, emailAddress, HttpError, istDate, istInstant, isoDate, oneOf, optionalDate, paging, phoneNumber, requiredText, route, rupees, searchPattern, text, todayIST } from './http';

export const EXPENSE_CATEGORIES = ['RENT', 'SALARIES', 'UTILITIES', 'STATIONERY', 'BOOKS', 'MARKETING', 'SOFTWARE', 'REPAIRS', 'TRAVEL', 'EVENTS', 'TAXES', 'OTHER'] as const;
const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'CHEQUE', 'BANK_TRANSFER'] as const;

const period = (query: any) => {
  const from = isoDate(query.from, 'From'), to = isoDate(query.to, 'To');
  if (to < from) throw new HttpError(400, 'The end of the period cannot be before its start.');
  if (daysBetween(from, to) > 800) throw new HttpError(400, 'Choose a period of two years or less.');
  return { from, to };
};

export const listExpenses = route(['ADMIN'], async ({ query }) => {
  const { limit, offset } = paging(query);
  const { from, to } = period(query);
  const like = searchPattern(query.q);
  const where = and(gte(expenses.spentOn, from), lte(expenses.spentOn, to),
    query.category ? eq(expenses.category, oneOf(query.category, EXPENSE_CATEGORIES, 'Category')) : undefined,
    like ? or(ilike(expenses.description, like), ilike(expenses.paidTo, like), ilike(expenses.reference, like)) : undefined);
  const [rows, [totals]] = await Promise.all([
    db.select({
      id: expenses.id, spentOn: expenses.spentOn, category: expenses.category, description: expenses.description, amount: expenses.amount,
      paymentMode: expenses.paymentMode, paidTo: expenses.paidTo, reference: expenses.reference, recordedByName: users.fullName,
    }).from(expenses).leftJoin(users, eq(users.id, expenses.recordedBy)).where(where).orderBy(desc(expenses.spentOn), desc(expenses.createdAt), asc(expenses.id)).limit(limit).offset(offset),
    db.select({ n: count(), amount: sum(expenses.amount) }).from(expenses).where(where),
  ]);
  return { expenses: rows, total: Number(totals.n), totalAmount: Number(totals.amount ?? 0) };
});

function expenseFields(body: any) {
  const spentOn = isoDate(body.spentOn, 'Date');
  if (spentOn > todayIST()) throw new HttpError(400, 'The date cannot be in the future.');
  return {
    spentOn, category: oneOf(body.category, EXPENSE_CATEGORIES, 'Category'), description: requiredText(body.description, 'What it was for', 200),
    amount: rupees(body.amount, 'Amount', { min: 1 }), paymentMode: oneOf(body.paymentMode, PAYMENT_MODES, 'Paid by'),
    paidTo: text(body.paidTo, 'Paid to', { max: 120 }), reference: text(body.reference, 'Reference', { max: 80 }),
  };
}

export const createExpense = route(['ADMIN'], async ({ body, user }) => ({
  expense: (await db.insert(expenses).values({ ...expenseFields(body), recordedBy: user.id }).returning())[0],
}));
export const updateExpense = route(['ADMIN'], async ({ params, body }) => {
  const [expense] = await db.update(expenses).set(expenseFields(body)).where(eq(expenses.id, params.id)).returning();
  if (!expense) throw new HttpError(404, 'Expense not found.');
  return { expense };
});
export const deleteExpense = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(expenses).where(eq(expenses.id, params.id)).returning({ id: expenses.id })).length) throw new HttpError(404, 'Expense not found.');
  return {};
});

/** Money in and out by month, from the records each Finance page already keeps (cash basis: the day it was paid). */
export const getIncomeStatement = route(['ADMIN'], async ({ query }) => {
  const { from, to } = period(query);
  const start = istInstant(from), end = istInstant(addDays(to, 1));
  const [fees, room, registration, salaries, teacherPay, spent] = await Promise.all([
    db.select({ at: feeInstallments.paidAt, amount: feeInstallments.amount }).from(feeInstallments).where(and(eq(feeInstallments.status, 'PAID'), gte(feeInstallments.paidAt, start), lt(feeInstallments.paidAt, end))),
    db.select({ at: receipts.issuedAt, amount: receipts.amount }).from(receipts).where(and(eq(receipts.kind, 'STUDY_ROOM'), gte(receipts.issuedAt, start), lt(receipts.issuedAt, end))),
    db.select({ at: studentRegistrations.regFeePaidAt, amount: studentRegistrations.registrationFeeAmount }).from(studentRegistrations).where(and(gte(studentRegistrations.regFeePaidAt, start), lt(studentRegistrations.regFeePaidAt, end))),
    db.select({ at: payslips.paidAt, amount: payslips.netAmount }).from(payslips).where(and(eq(payslips.status, 'PAID'), gte(payslips.paidAt, start), lt(payslips.paidAt, end))),
    db.select({ at: teacherPayments.paidAt, amount: sql<number>`coalesce(${teacherPayments.approvedAmount}, ${teacherPayments.requestedAmount})`.mapWith(Number) }).from(teacherPayments).where(and(eq(teacherPayments.status, 'paid'), gte(teacherPayments.paidAt, start), lt(teacherPayments.paidAt, end))),
    db.select({ category: expenses.category, day: expenses.spentOn, amount: expenses.amount }).from(expenses).where(and(gte(expenses.spentOn, from), lte(expenses.spentOn, to))),
  ]);
  const add = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);
  const dated = (rows: { at: Date | null; amount: number }[]) => rows.map((r) => ({ month: istDate(r.at!).slice(0, 7), amount: r.amount }));
  const moneyIn = [fees, room, registration].flatMap(dated);
  const moneyOut = [...[salaries, teacherPay].flatMap(dated), ...spent.map((e) => ({ month: e.day.slice(0, 7), amount: e.amount }))];
  const months: { month: string; income: number; expenses: number }[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7);) {
    months.push({ month: m, income: add(moneyIn.filter((r) => r.month === m)), expenses: add(moneyOut.filter((r) => r.month === m)) });
    const [y, n] = m.split('-').map(Number);
    m = new Date(Date.UTC(y, n, 1)).toISOString().slice(0, 7);
  }
  const income = [{ key: 'FEES', amount: add(fees) }, { key: 'STUDY_ROOM', amount: add(room) }, { key: 'REGISTRATION', amount: add(registration) }];
  const costs = [
    { key: 'TEACHER_PAY', amount: add(salaries) + add(teacherPay) },
    ...EXPENSE_CATEGORIES.map((key) => ({ key: key as string, amount: add(spent.filter((e) => e.category === key)) })),
  ].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);
  const totalIncome = add(income), totalCosts = add(costs);
  return { income, costs, months, totalIncome, totalCosts, surplus: totalIncome - totalCosts };
});

// --- Office staff: records only, no login --------------------------------------------
export const listStaff = route(['ADMIN'], async ({ query }) => {
  const { limit, offset } = paging(query);
  const like = searchPattern(query.q);
  const search = like ? or(ilike(staffMembers.fullName, like), ilike(staffMembers.jobTitle, like), ilike(staffMembers.department, like), ilike(staffMembers.phone, like)) : undefined;
  const where = and(search, query.status === 'LEFT' ? isNotNull(staffMembers.leftOn) : query.status === 'WORKING' ? isNull(staffMembers.leftOn) : undefined);
  const [rows, [{ n }], [{ working, salaries }]] = await Promise.all([
    db.select().from(staffMembers).where(where).orderBy(asc(staffMembers.fullName), asc(staffMembers.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(staffMembers).where(where),
    db.select({ working: count(), salaries: sum(staffMembers.monthlySalary) }).from(staffMembers).where(isNull(staffMembers.leftOn)),
  ]);
  return { staff: rows, total: Number(n), working: Number(working), monthlySalaries: Number(salaries ?? 0) };
});

function staffFields(body: any) {
  const joinedOn = optionalDate(body.joinedOn, 'Joining date'), leftOn = optionalDate(body.leftOn, 'Leaving date');
  if (joinedOn && leftOn && leftOn < joinedOn) throw new HttpError(400, 'The leaving date cannot be before the joining date.');
  return {
    fullName: requiredText(body.fullName, 'Name', 120), jobTitle: requiredText(body.jobTitle, 'Job title', 80), department: text(body.department, 'Department', { max: 80 }),
    phone: phoneNumber(body.phone), email: emailAddress(body.email), joinedOn, leftOn, notes: text(body.notes, 'Notes', { max: 1000 }),
    monthlySalary: body.monthlySalary == null || body.monthlySalary === '' ? null : rupees(body.monthlySalary, 'Monthly salary'),
  };
}
export const createStaff = route(['ADMIN'], async ({ body }) => ({ member: (await db.insert(staffMembers).values(staffFields(body)).returning())[0] }));
export const updateStaff = route(['ADMIN'], async ({ params, body }) => {
  const [member] = await db.update(staffMembers).set(staffFields(body)).where(eq(staffMembers.id, params.id)).returning();
  if (!member) throw new HttpError(404, 'Staff member not found.');
  return { member };
});
export const deleteStaff = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(staffMembers).where(eq(staffMembers.id, params.id)).returning({ id: staffMembers.id })).length) throw new HttpError(404, 'Staff member not found.');
  return {};
});
