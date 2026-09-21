import { db } from '../../shared/db';
import { documentTemplates } from '../../shared/schema';
import { eq, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { signRecordingUrl, generateUploadUrl } from '../../shared/storageUrl';

// ── Admin: document template CRUD (canvas editor save target) ───────────────
// Shared across future consumers (ID cards/payslips/etc, see
// docs/deferred-feature-plans.md) - only CERTIFICATE is wired to an issue
// flow today.

export const getDocumentTemplatesAdmin = async ({ headers, query, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = query?.type
    ? await db.select().from(documentTemplates).where(eq(documentTemplates.type, query.type)).orderBy(desc(documentTemplates.createdAt))
    : await db.select().from(documentTemplates).orderBy(desc(documentTemplates.createdAt));

  const out = await Promise.all(rows.map(async (t) => ({ ...t, backgroundImageUrl: await signRecordingUrl(t.backgroundImagePath) })));
  return { success: true, templates: out };
};

export const generateTemplateBackgroundUploadUrl = async ({ headers, body, set }: any) => {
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
  const result = await generateUploadUrl(fileName, 'document-template-backgrounds');
  if (!result) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL.' };
  }
  return { success: true, ...result };
};

export const createDocumentTemplateAdmin = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { type, name, backgroundImagePath, canvasJson } = body;
  if (!name || !backgroundImagePath || !canvasJson) {
    set.status = 400;
    return { success: false, error: 'name, backgroundImagePath and canvasJson are required.' };
  }
  const [row] = await db.insert(documentTemplates).values({
    type: type || 'CERTIFICATE',
    name,
    backgroundImagePath,
    canvasJson,
    createdBy: user.id,
  }).returning();
  return { success: true, template: row };
};

export const updateDocumentTemplateAdmin = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { name, backgroundImagePath, canvasJson } = body;
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (backgroundImagePath !== undefined) updates.backgroundImagePath = backgroundImagePath;
  if (canvasJson !== undefined) updates.canvasJson = canvasJson;

  const [row] = await db.update(documentTemplates).set(updates).where(eq(documentTemplates.id, params.templateId)).returning();
  if (!row) {
    set.status = 404;
    return { success: false, error: 'Template not found.' };
  }
  return { success: true, template: row };
};

export const deleteDocumentTemplateAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  await db.delete(documentTemplates).where(eq(documentTemplates.id, params.templateId));
  return { success: true };
};
