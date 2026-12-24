import { db } from '../../shared/db';
import { batches, classNotes, classes, classEnrollments, batchStudents, timetables, topics } from '../../shared/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl, signRecordingUrls } from '../../shared/storageUrl';
import { filesForBatch } from './almiraControllers';
import { createBulkNotifications } from '../../shared/notificationHelper';

export const generateNoteUploadUrl = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized. Only teachers can upload notes.' };
  }

  const { classId } = params;
  const { fileName } = body;
  
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }

  const uploadData = await generateUploadUrl(fileName);
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }

  return { success: true, ...uploadData };
};

export const createClassNote = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }

  const { classId } = params;
  const { fileName, fileUrl, fileType, topicId } = body;

  if (!fileName || !fileUrl) {
    set.status = 400;
    return { success: false, error: 'fileName and fileUrl are required.' };
  }

  // Validate topicId (if given) belongs to this class's own batch, same
  // cross-batch guard as toggleClassTopicCovered in topicsControllers.ts.
  let validTopicId: string | null = null;
  if (topicId) {
    const classRow = await db.select({ batchId: classes.batchId }).from(classes).where(eq(classes.id, classId)).limit(1);
    const topicRow = await db.select({ batchId: topics.batchId }).from(topics).where(eq(topics.id, topicId)).limit(1);
    if (topicRow[0] && classRow[0] && topicRow[0].batchId === classRow[0].batchId) {
      validTopicId = topicId;
    }
  }

  // Insert note
  const [note] = await db.insert(classNotes).values({
    classId,
    teacherId: user.id,
    fileName,
    fileUrl,
    fileType,
    topicId: validTopicId,
  }).returning();

  // Send notifications
  try {
    const classRecord = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    const className = classRecord[0]?.title || 'your class';

    // Get students in this class
    const enrollments = await db.select().from(classEnrollments).where(eq(classEnrollments.classId, classId));
    let studentIds = enrollments.map(e => e.studentId);

    const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId));
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const be = await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, tRecords[0].batchId));
      studentIds = [...studentIds, ...be.map(e => e.id)];
    }
    
    // Remove duplicates
    studentIds = [...new Set(studentIds)];
    
    if (studentIds.length > 0) {
      await createBulkNotifications(studentIds, {
        category: 'SYSTEM',
        type: 'NEW_CLASS_NOTE',
        title: 'New Class Material Available',
        message: `Your teacher uploaded a new note "${fileName}" for ${className}.`,
        metadata: { classId, noteId: note.id, action: 'OPEN_NOTES' }
      });
    }
  } catch (error) {
    console.error('Error sending note notifications', error);
  }

  return { success: true, note };
};

export const getClassNotes = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }

  const { classId } = params;

  const notes = await db.select().from(classNotes).where(eq(classNotes.classId, classId));

  // Never return the raw fileUrl column (a private-bucket object path/marker,
  // or - for rows created before the storage migration - a raw Supabase
  // Storage URL) to the client. Sign a short-lived direct-to-S3 URL per note
  // instead, same as recordings/homework/avatars - see storageUrl.ts. This
  // used to proxy bytes through viewClassNote below; that route is left in
  // place (harmless if unused) purely as a fallback for any client build
  // still requesting the old viewPath shape, but nothing here generates that
  // shape anymore.
  const withUrlField = notes.map(({ fileUrl, ...n }) => ({ ...n, url: fileUrl }));
  const processedNotes = await signRecordingUrls(withUrlField);

  return { success: true, notes: processedNotes };
};

export const viewClassNote = async ({ headers, query, params, set }: any) => {
  // Try taking token from query param first, then fallback to auth header
  const rawToken = query.token || headers['authorization'];
  if (!rawToken) {
    set.status = 401;
    return 'Unauthorized - Missing Token';
  }
  
  // Format to standard Bearer token string if they just provided the raw token string
  const tokenString = rawToken.startsWith('Bearer ') ? rawToken : `Bearer ${rawToken}`;
  const user = await verifyToken(tokenString);
  if (!user) {
    set.status = 401;
    return 'Unauthorized - Invalid Token';
  }

  const { classId, noteId } = params;
  const noteRecords = await db.select().from(classNotes).where(and(eq(classNotes.id, noteId), eq(classNotes.classId, classId))).limit(1);
  
  if (noteRecords.length === 0) {
    set.status = 404;
    return 'Note Not Found';
  }

  const note = noteRecords[0];
  const signedUrl = await signRecordingUrl(note.fileUrl);
  
  if (!signedUrl) {
    set.status = 500;
    return 'Failed to generate access URL for the note';
  }

  const fileResponse = await fetch(signedUrl);
  
  if (!fileResponse.ok) {
    set.status = fileResponse.status;
    return 'Failed to fetch the file from storage';
  }

  const responseHeaders = new Headers();
  responseHeaders.set('Content-Type', fileResponse.headers.get('content-type') || 'application/octet-stream');
  if (fileResponse.headers.has('content-length')) {
    responseHeaders.set('Content-Length', fileResponse.headers.get('content-length')!);
  }
  // Use inline to display in browser, with the original filename
  responseHeaders.set('Content-Disposition', `inline; filename="${note.fileName}"`);

  return new Response(fileResponse.body, {
    status: 200,
    headers: responseHeaders,
  });
};

export const deleteClassNote = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }

  const { noteId } = params;
  
  await db.delete(classNotes).where(and(eq(classNotes.id, noteId), eq(classNotes.teacherId, user.id)));

  return { success: true };
};

// ── Resources page (student/teacher/admin): batch-wide notes grouped by
// topic/chapter - locked scope 2026-09-25, see CLAUDE.md "Still OPEN" item.
// Resources stays its own flat-file-upload area (not merged into the
// separate Course->Module->Episode "Courses" system) but groups by the
// batch's existing topics list instead of a flat per-class list. Notes with
// no topicId land in a synthetic "Uncategorized" group (id: null).
export const getBatchResources = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }
  const { batchId } = params;

  if (user.roles.includes('STUDENT')) {
    const membership = await db.select().from(batchStudents)
      .where(and(eq(batchStudents.batchId, batchId), eq(batchStudents.studentId, user.id))).limit(1);
    if (membership.length === 0) {
      set.status = 403;
      return { success: false, error: 'You are not enrolled in this batch.' };
    }
  }

  const [topicRows, classIdRows] = await Promise.all([
    db.select().from(topics).where(eq(topics.batchId, batchId)),
    db.select({ id: classes.id }).from(classes).where(eq(classes.batchId, batchId)),
  ]);
  const classIds = classIdRows.map((c) => c.id);
  const noteRows = classIds.length === 0 ? [] : await db.select().from(classNotes).where(inArray(classNotes.classId, classIds));

  const withUrlField = noteRows.map(({ fileUrl, ...n }) => ({ ...n, url: fileUrl }));
  const signedNotes = await signRecordingUrls(withUrlField);

  const groups = topicRows
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((t) => ({
      topicId: t.id,
      title: t.title,
      notes: signedNotes.filter((n: any) => n.topicId === t.id),
    }));
  const uncategorized = signedNotes.filter((n: any) => !n.topicId);
  if (uncategorized.length > 0 || groups.length === 0) {
    groups.push({ topicId: null as any, title: 'Uncategorized', notes: uncategorized });
  }

  // Other teachers can open this page's list too, but not files shared with a batch that is not theirs.
  const mayOpen = user.roles.includes('STUDENT') || user.roles.includes('ADMIN')
    || (await db.select({ id: batches.id }).from(batches).where(and(eq(batches.id, batchId), eq(batches.teacherId, user.id)))).length > 0;
  const shared = mayOpen ? await filesForBatch(batchId) : [];
  if (shared.length > 0) groups.unshift({ topicId: 'shared' as any, title: 'Shared files', notes: shared as any });
  return { success: true, groups };
};
