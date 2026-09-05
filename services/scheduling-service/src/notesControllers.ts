import { db } from '../../shared/db';
import { classNotes, classes, classEnrollments, parentStudentLink, batchStudents, timetables } from '../../shared/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl, signRecordingUrls } from '../../shared/storageUrl';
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
  const { fileName, fileUrl, fileType } = body;

  if (!fileName || !fileUrl) {
    set.status = 400;
    return { success: false, error: 'fileName and fileUrl are required.' };
  }

  // Insert note
  const [note] = await db.insert(classNotes).values({
    classId,
    teacherId: user.id,
    fileName,
    fileUrl,
    fileType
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
      
      // Also notify parents
      const parents = await db.select().from(parentStudentLink).where(inArray(parentStudentLink.studentId, studentIds));
      const parentsToNotify = parents.map(p => p.parentId);
      
      if (parentsToNotify.length > 0) {
        await createBulkNotifications(parentsToNotify, {
          category: 'SYSTEM',
          type: 'NEW_CLASS_NOTE_PARENT',
          title: 'New Class Material Available',
          message: `A new note "${fileName}" was uploaded for your child's class ${className}.`,
          metadata: { classId, noteId: note.id, action: 'OPEN_NOTES' }
        });
      }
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
  // or — for rows created before the storage migration — a raw Supabase
  // Storage URL) to the client. Sign a short-lived direct-to-S3 URL per note
  // instead, same as recordings/homework/avatars — see storageUrl.ts. This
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
