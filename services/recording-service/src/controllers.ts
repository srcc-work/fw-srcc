import { db } from '../../shared/db';
import { classes, classEnrollments, parentStudentLink, classRecordings, teachers, students, parents, recordingIncidents } from '../../shared/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { getCache, setCache, invalidateCachePattern } from '../../shared/redis';
import { signRecordingUrls } from '../../shared/storageUrl';

// 1. Teacher Endpoint: Save recording identity/metadata
export async function saveRecordingMetadata({ body, headers, set }: any) {
  const { classId, storageUrl } = body;
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    let isTeacher = teacher.roles.includes('TEACHER') || teacher.roles.includes('ADMIN');
    if (!isTeacher) {
      const res = await db.select().from(teachers).where(eq(teachers.id, teacher.id)).limit(1);
      if (res.length > 0) isTeacher = true;
    }

    if (!isTeacher) {
      set.status = 403; return { success: false, error: `Forbidden: Only teachers can register recording metadata. Found role: ${teacher.roles.join(', ')}` };
    }

    // Verify class session exists
    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: `Not Found: Class with ID "${classId}" does not exist.` };
    }

    const targetClass = classRecords[0];

    // Ensure the teacher calling the route is the registered owner of this class
    if (targetClass.teacherId !== teacher.id && !teacher.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: You are not authorized to manage assets for this classroom session.' };
    }

    // Update classes table, setting recording_url column
    const updated = await db.update(classes)
      .set({ recordingUrl: `/recordings/${classId}` })
      .where(eq(classes.id, classId))
      .returning();

    try {
      await invalidateCachePattern('recording:*');
    } catch (err) {
      console.warn('[Redis] Failed to invalidate recording cache:', err);
    }

    return {
      success: true,
      message: 'Recording metadata linked successfully.',
      class: {
        id: updated[0].id,
        recordingUrl: updated[0].recordingUrl,
        status: updated[0].status
      }
    };
  } catch (err: any) {
    console.error('Save Recording Metadata Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 2. Multi-Role Endpoint: Fetch class session recording assets
export async function getSessionRecording({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);

    const cacheKey = `recording:session:${classId}:${user.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached recording session:', err);
    }

    // Fetch the target class record
    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: `Not Found: Classroom session "${classId}" does not exist.` };
    }

    const targetClass = classRecords[0];

    // RBAC validation for recording access
    if (user.roles.includes('ADMIN')) {
      // Admins have full access
    } else if (user.roles.includes('TEACHER')) {
      if (targetClass.teacherId !== user.id) {
        const enrollment = await db.select().from(classEnrollments).where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, user.id))).limit(1);
        if (enrollment.length === 0) {
          set.status = 403; return { success: false, error: 'Forbidden: You do not have permission to view recording metadata for this classroom.' };
        }
      }
    } else if (user.roles.includes('STUDENT')) {
      const enrollment = await db.select().from(classEnrollments).where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, user.id))).limit(1);
      if (enrollment.length === 0) {
         set.status = 403; return { success: false, error: 'Forbidden: You must be enrolled in this classroom to view its recording session.' };
      }
    } else if (user.roles.includes('PARENT')) {
      const parentLink = await db.select().from(parentStudentLink).innerJoin(classEnrollments, eq(parentStudentLink.studentId, classEnrollments.studentId)).where(and(eq(parentStudentLink.parentId, user.id), eq(classEnrollments.classId, classId))).limit(1);
      if (parentLink.length === 0) {
        set.status = 403; return { success: false, error: 'Forbidden: You do not have registered permissions to monitor this class recording session.' };
      }
    } else {
      set.status = 403; return { success: false, error: 'Forbidden: No permission to access recording assets.' };
    }

    // Fetch all recordings for this class. A client-mode row with endedAt
    // still null means /api/client-recording/complete never ran (teacher's
    // tab crashed mid-upload) — the S3 object doesn't exist yet, so it's not
    // a playable track; excluded here so it falls through to lostRecordings
    // below instead of being handed back as a broken/404 video URL.
    const allRows = await db.select().from(classRecordings).where(eq(classRecordings.classId, classId));
    const recordings = allRows.filter((r) => !(r.source === 'client' && !r.endedAt));

    if (recordings.length === 0 && !targetClass.recordingUrl) {
      set.status = 404; return { success: false, error: 'Not Found: Recording is not available yet for this session.' };
    }

    // Normalize track labels so UI can reliably filter camera/screen/screen_share.
    const normalizeTrackType = (identity?: string | null, type?: string | null, url?: string | null): string => {
      if (type) return type;
      if (!identity && !url) return 'PARTICIPANT';
      const combined = `${identity || ''} ${url || ''}`.toLowerCase();
      if (combined.includes('screen')) return 'SCREEN_SHARE';
      return 'PARTICIPANT';
    };

    const signedRecordings = await signRecordingUrls(recordings);

    // A participant present in the room whose track never actually got saved —
    // client-mode (teacher's tab went away mid-upload/never got a turn,
    // CLIENT_RECORDING_LOST) OR livekit-mode (egress failed to ever start —
    // quota exceeded, a fatal LiveKit error — RECORDING_FAILED/EGRESS_TIMEOUT).
    // Both leave a recordingIncidents row but no corresponding classRecordings
    // entry — surfaced separately here so the REC page can render a "Recording
    // lost" placeholder instead of just silently having fewer tiles than
    // participants. Unresolved only — recordingIncidents.resolved flips true
    // elsewhere once a genuine confirmation comes in for that identity, which
    // never happens for a lost track, so these stay visible.
    const LOST_RECORDING_INCIDENT_TYPES = ['CLIENT_RECORDING_LOST', 'RECORDING_FAILED', 'EGRESS_TIMEOUT'];
    let lostRecordings: { identity: string; trackType: string | null }[] = [];
    {
      const incidents = await db.select({ participantIdentity: recordingIncidents.participantIdentity, metadata: recordingIncidents.metadata })
        .from(recordingIncidents)
        .where(and(
          eq(recordingIncidents.classId, classId),
          inArray(recordingIncidents.incidentType, LOST_RECORDING_INCIDENT_TYPES),
          eq(recordingIncidents.resolved, false),
        ));
      lostRecordings = incidents.map((i) => {
        let trackType: string | null = null;
        try { trackType = JSON.parse(i.metadata || '{}').trackType ?? null; } catch {}
        return { identity: i.participantIdentity, trackType };
      });
    }

    const payload = {
      success: true,
      classId: classId,
      recordingUrl: targetClass.recordingUrl, // backward compatibility (internal app route, not a storage URL)
      recordingStartedAt: targetClass.recordingStartedAt ? Number(targetClass.recordingStartedAt) : null,
      teacherId: targetClass.teacherId,
      teacherName: targetClass.teacherName,
      recordings: signedRecordings.map(r => ({
        id: r.id,
        identity: r.identity,
        url: r.url,
        type: normalizeTrackType(r.identity, r.type, r.url),
        startedAt: r.startedAt ? Number(r.startedAt) : null,
      })),
      lostRecordings,
    };

    try {
      await setCache(cacheKey, payload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache recording session:', err);
    }

    return payload;
  } catch (err: any) {
    console.error('Get Session Recording Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}
