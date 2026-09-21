import { createCanvas, loadImage } from '@napi-rs/canvas';
import QRCode from 'qrcode';
import { db } from '../../shared/db';
import { documentTemplates } from '../../shared/schema';
import { eq } from 'drizzle-orm';
import { downloadStorageObject, uploadGeneratedFile } from '../../shared/storageUrl';

// Shape a template's canvasJson must follow - a deliberately simple format
// the admin canvas editor (fabric.js, browser-only) converts INTO on save,
// rather than storing fabric's own raw object graph. Keeps this renderer
// dependency-free from fabric.js (which is DOM-oriented, not meant to run
// headless in a Bun service) and easy to reason about.
export type TextField = {
  id: string;
  kind: 'text';
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  align: 'left' | 'center' | 'right';
  bold?: boolean;
  // Literal text, or a {{binding}} token resolved against fieldValues at render time.
  text: string;
};

export type QrField = {
  id: string;
  kind: 'qr';
  x: number;
  y: number;
  size: number;
  // {{binding}} token resolved against fieldValues at render time - usually the verification URL.
  text: string;
};

export type CanvasField = TextField | QrField;

// Background's own placement/size on the canvas - lets the admin resize/
// reposition it instead of always stretching to fill canvasWidth x
// canvasHeight. Optional so templates saved before this existed keep
// rendering (old cover-the-whole-canvas behavior as the fallback).
export type CanvasBackground = { x: number; y: number; width: number; height: number };

export type CanvasJson = {
  canvasWidth: number;
  canvasHeight: number;
  background?: CanvasBackground;
  fields: CanvasField[];
};

function resolveBindings(text: string, fieldValues: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_match, key) => fieldValues[key] ?? '');
}

// Renders one template + a set of real field values (studentName, batchName,
// issueDate, verificationCode, verificationUrl, ...) to a PNG, uploads it,
// and returns the storage path. Real rasterization, not a mock - every text
// field is actually measured/drawn and the QR is a real scannable code
// pointing at the public verification URL.
export async function renderDocumentTemplate(
  templateId: string,
  fieldValues: Record<string, string>,
  outputFileName: string,
): Promise<string | null> {
  const [template] = await db.select().from(documentTemplates).where(eq(documentTemplates.id, templateId)).limit(1);
  if (!template) return null;

  const canvasJson = template.canvasJson as CanvasJson;
  const { canvasWidth, canvasHeight, background, fields } = canvasJson;

  const bgBuffer = await downloadStorageObject(template.backgroundImagePath);
  if (!bgBuffer) return null;

  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext('2d');

  const bgImage = await loadImage(bgBuffer);
  if (background) {
    ctx.drawImage(bgImage, background.x, background.y, background.width, background.height);
  } else {
    ctx.drawImage(bgImage, 0, 0, canvasWidth, canvasHeight);
  }

  for (const field of fields) {
    if (field.kind === 'text') {
      const resolved = resolveBindings(field.text, fieldValues);
      ctx.font = `${field.bold ? 'bold ' : ''}${field.fontSize}px ${field.fontFamily}`;
      ctx.fillStyle = field.color;
      ctx.textAlign = field.align;
      ctx.textBaseline = 'top';
      ctx.fillText(resolved, field.x, field.y, field.width);
    } else if (field.kind === 'qr') {
      const resolvedUrl = resolveBindings(field.text, fieldValues);
      const qrPngBuffer = await QRCode.toBuffer(resolvedUrl, { type: 'png', width: field.size, margin: 1 });
      const qrImage = await loadImage(qrPngBuffer);
      ctx.drawImage(qrImage, field.x, field.y, field.size, field.size);
    }
  }

  const pngBuffer = canvas.toBuffer('image/png');
  const path = await uploadGeneratedFile(pngBuffer, 'generated-documents', outputFileName, 'image/png');
  return path;
}
