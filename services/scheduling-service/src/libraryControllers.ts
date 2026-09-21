import { db } from '../../shared/db';
import { libraryBooks, bookIssues, bookRequests, admins, users } from '../../shared/schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { signRecordingUrl, generateUploadUrl } from '../../shared/storageUrl';
import { createNotification } from '../../shared/notificationHelper';

async function notifyAdmins(type: string, title: string, message: string, metadata: Record<string, any>) {
  try {
    const adminRows = await db.select({ id: admins.id }).from(admins);
    for (const a of adminRows) {
      await createNotification({ userId: a.id, category: 'SYSTEM', type, title, message, metadata });
    }
  } catch (err) {
    console.error(`Error notifying admins (${type}):`, err);
  }
}

const DUE_DAYS = 14;
const FINE_PER_DAY = 5; // ₹5/day overdue, flat rule - simple, editable later if admin wants it configurable

// ── Public (any authenticated user): catalog ─────────────────────────────────

export const getLibraryCatalog = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized.' };
  }
  const books = await db.select().from(libraryBooks).orderBy(libraryBooks.title);
  const out = await Promise.all(books.map(async (b) => ({ ...b, coverImageUrl: await signRecordingUrl(b.coverImagePath) })));
  return { success: true, books: out };
};

// ── Student: own issued/returned history ─────────────────────────────────────

export const getStudentBookIssues = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: bookIssues.id,
    bookId: bookIssues.bookId,
    bookTitle: libraryBooks.title,
    bookAuthor: libraryBooks.author,
    issuedAt: bookIssues.issuedAt,
    dueAt: bookIssues.dueAt,
    returnedAt: bookIssues.returnedAt,
    status: bookIssues.status,
    fineAmount: bookIssues.fineAmount,
  })
    .from(bookIssues)
    .innerJoin(libraryBooks, eq(bookIssues.bookId, libraryBooks.id))
    .where(eq(bookIssues.studentId, user.id))
    .orderBy(desc(bookIssues.issuedAt));
  return { success: true, issues: rows };
};

// ── Student: request a book be issued (record-keeping only - admin still ────
// hands the physical copy over at the desk, this just queues the ask) ───────

export const requestBookIssue = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { bookId } = body;
  if (!bookId) {
    set.status = 400;
    return { success: false, error: 'bookId is required.' };
  }
  const bookRows = await db.select().from(libraryBooks).where(eq(libraryBooks.id, bookId)).limit(1);
  if (bookRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Book not found.' };
  }
  const already = await db.select({ id: bookRequests.id }).from(bookRequests)
    .where(and(eq(bookRequests.bookId, bookId), eq(bookRequests.studentId, user.id), eq(bookRequests.status, 'PENDING')))
    .limit(1);
  if (already.length > 0) {
    set.status = 400;
    return { success: false, error: 'You already have a pending request for this book.' };
  }
  const [row] = await db.insert(bookRequests).values({ bookId, studentId: user.id }).returning();

  await notifyAdmins('BOOK_REQUEST', 'New book request', `A student requested "${bookRows[0].title}" from the library.`, { bookRequestId: row.id });

  return { success: true, request: row };
};

export const getStudentBookRequests = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: bookRequests.id,
    bookId: bookRequests.bookId,
    bookTitle: libraryBooks.title,
    requestedAt: bookRequests.requestedAt,
    status: bookRequests.status,
  })
    .from(bookRequests)
    .innerJoin(libraryBooks, eq(bookRequests.bookId, libraryBooks.id))
    .where(eq(bookRequests.studentId, user.id))
    .orderBy(desc(bookRequests.requestedAt));
  return { success: true, requests: rows };
};

// ── Admin: inventory CRUD ─────────────────────────────────────────────────────

export const generateLibraryCoverUploadUrl = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { fileName } = body;
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }
  const uploadData = await generateUploadUrl(fileName, 'library-covers');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL.' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

export const createLibraryBookAdmin = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { title, author, isbn, category, totalCopies, coverImagePath } = body;
  if (!title) {
    set.status = 400;
    return { success: false, error: 'title is required.' };
  }
  const copies = Number(totalCopies) || 1;
  const [row] = await db.insert(libraryBooks).values({
    title, author: author || null, isbn: isbn || null, category: category || null,
    totalCopies: copies, availableCopies: copies, coverImagePath: coverImagePath || null,
  }).returning();
  return { success: true, book: row };
};

export const updateLibraryBookAdmin = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { title, author, isbn, category, totalCopies, coverImagePath } = body;
  const existing = await db.select().from(libraryBooks).where(eq(libraryBooks.id, params.bookId)).limit(1);
  if (existing.length === 0) {
    set.status = 404;
    return { success: false, error: 'Book not found.' };
  }
  const updates: Record<string, any> = {};
  if (title !== undefined) updates.title = title;
  if (author !== undefined) updates.author = author;
  if (isbn !== undefined) updates.isbn = isbn;
  if (category !== undefined) updates.category = category;
  if (coverImagePath !== undefined) updates.coverImagePath = coverImagePath;
  if (totalCopies !== undefined) {
    const delta = Number(totalCopies) - existing[0].totalCopies;
    updates.totalCopies = Number(totalCopies);
    updates.availableCopies = Math.max(0, existing[0].availableCopies + delta);
  }
  const [row] = await db.update(libraryBooks).set(updates).where(eq(libraryBooks.id, params.bookId)).returning();
  return { success: true, book: row };
};

export const deleteLibraryBookAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  await db.delete(libraryBooks).where(eq(libraryBooks.id, params.bookId));
  return { success: true };
};

// ── Admin: circulation desk (issue/return) ───────────────────────────────────

export const getAdminCirculation = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select({
    id: bookIssues.id,
    bookId: bookIssues.bookId,
    bookTitle: libraryBooks.title,
    studentId: bookIssues.studentId,
    studentName: users.fullName,
    issuedAt: bookIssues.issuedAt,
    dueAt: bookIssues.dueAt,
    returnedAt: bookIssues.returnedAt,
    status: bookIssues.status,
    fineAmount: bookIssues.fineAmount,
  })
    .from(bookIssues)
    .innerJoin(libraryBooks, eq(bookIssues.bookId, libraryBooks.id))
    .innerJoin(users, eq(bookIssues.studentId, users.id))
    .orderBy(desc(bookIssues.issuedAt));

  // Lazily flip ISSUED -> OVERDUE for anything past due, so the desk view is
  // always accurate without a separate cron.
  const now = new Date();
  const overdueIds = rows.filter((r) => r.status === 'ISSUED' && new Date(r.dueAt) < now).map((r) => r.id);
  if (overdueIds.length > 0) {
    for (const id of overdueIds) {
      await db.update(bookIssues).set({ status: 'OVERDUE' }).where(eq(bookIssues.id, id));
    }
  }

  return { success: true, issues: rows.map((r) => overdueIds.includes(r.id) ? { ...r, status: 'OVERDUE' } : r) };
};

// Shared by the direct desk-issue endpoint and request-approval - both end
// with the same "create the issue row, decrement copies, notify" sequence.
async function doIssueBook(bookId: string, studentId: string, issuedBy: string): Promise<{ ok: true; issue: any } | { ok: false; status: number; error: string }> {
  const bookRows = await db.select().from(libraryBooks).where(eq(libraryBooks.id, bookId)).limit(1);
  if (bookRows.length === 0) {
    return { ok: false, status: 404, error: 'Book not found.' };
  }
  if (bookRows[0].availableCopies < 1) {
    return { ok: false, status: 400, error: 'No copies available.' };
  }
  const dueAt = new Date(Date.now() + DUE_DAYS * 24 * 60 * 60 * 1000);
  const [row] = await db.insert(bookIssues).values({ bookId, studentId, issuedBy, dueAt }).returning();
  await db.update(libraryBooks).set({ availableCopies: bookRows[0].availableCopies - 1 }).where(eq(libraryBooks.id, bookId));

  try {
    await createNotification({
      userId: studentId,
      category: 'SYSTEM',
      type: 'BOOK_ISSUED',
      title: 'Book issued',
      message: `"${bookRows[0].title}" issued to you, due back ${dueAt.toLocaleDateString()}.`,
      metadata: { bookIssueId: row.id },
    });
  } catch (err) {
    console.error('Error sending book-issued notification:', err);
  }

  return { ok: true, issue: row };
}

export const issueBookAdmin = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { bookId, studentId } = body;
  if (!bookId || !studentId) {
    set.status = 400;
    return { success: false, error: 'bookId and studentId are required.' };
  }
  const result = await doIssueBook(bookId, studentId, user.id);
  if (!result.ok) {
    set.status = result.status;
    return { success: false, error: result.error };
  }
  return { success: true, issue: result.issue };
};

// ── Admin: book requests (student-initiated queue) ───────────────────────────

export const getAdminBookRequests = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select({
    id: bookRequests.id,
    bookId: bookRequests.bookId,
    bookTitle: libraryBooks.title,
    studentId: bookRequests.studentId,
    studentName: users.fullName,
    requestedAt: bookRequests.requestedAt,
    status: bookRequests.status,
  })
    .from(bookRequests)
    .innerJoin(libraryBooks, eq(bookRequests.bookId, libraryBooks.id))
    .innerJoin(users, eq(bookRequests.studentId, users.id))
    .orderBy(desc(bookRequests.requestedAt));
  return { success: true, requests: rows };
};

export const approveBookRequestAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select().from(bookRequests).where(eq(bookRequests.id, params.requestId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Request not found.' };
  }
  const request = rows[0];
  if (request.status !== 'PENDING') {
    set.status = 400;
    return { success: false, error: 'Request has already been resolved.' };
  }
  const result = await doIssueBook(request.bookId, request.studentId, user.id);
  if (!result.ok) {
    set.status = result.status;
    return { success: false, error: result.error };
  }
  const [updated] = await db.update(bookRequests)
    .set({ status: 'APPROVED', resolvedBy: user.id, resolvedAt: new Date(), issueId: result.issue.id })
    .where(eq(bookRequests.id, params.requestId)).returning();
  return { success: true, request: updated, issue: result.issue };
};

export const rejectBookRequestAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select().from(bookRequests).where(eq(bookRequests.id, params.requestId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Request not found.' };
  }
  const request = rows[0];
  if (request.status !== 'PENDING') {
    set.status = 400;
    return { success: false, error: 'Request has already been resolved.' };
  }
  const [updated] = await db.update(bookRequests)
    .set({ status: 'REJECTED', resolvedBy: user.id, resolvedAt: new Date() })
    .where(eq(bookRequests.id, params.requestId)).returning();

  const bookRows = await db.select({ title: libraryBooks.title }).from(libraryBooks).where(eq(libraryBooks.id, request.bookId)).limit(1);
  try {
    await createNotification({
      userId: request.studentId,
      category: 'SYSTEM',
      type: 'BOOK_REQUEST_REJECTED',
      title: 'Book request declined',
      message: `Your request for "${bookRows[0]?.title || 'a book'}" was declined.`,
      metadata: { bookRequestId: request.id },
    });
  } catch (err) {
    console.error('Error sending book-request-rejected notification:', err);
  }

  return { success: true, request: updated };
};

export const returnBookAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select().from(bookIssues).where(eq(bookIssues.id, params.issueId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Issue record not found.' };
  }
  const issue = rows[0];
  if (issue.returnedAt) {
    return { success: true, issue };
  }
  const now = new Date();
  const overdueDays = Math.max(0, Math.ceil((now.getTime() - new Date(issue.dueAt).getTime()) / (24 * 60 * 60 * 1000)));
  const fine = overdueDays * FINE_PER_DAY;

  const [updated] = await db.update(bookIssues)
    .set({ returnedAt: now, status: 'RETURNED', fineAmount: fine })
    .where(eq(bookIssues.id, params.issueId)).returning();

  const bookRows = await db.select().from(libraryBooks).where(eq(libraryBooks.id, issue.bookId)).limit(1);
  if (bookRows.length > 0) {
    await db.update(libraryBooks).set({ availableCopies: bookRows[0].availableCopies + 1 }).where(eq(libraryBooks.id, issue.bookId));
  }

  return { success: true, issue: updated };
};
