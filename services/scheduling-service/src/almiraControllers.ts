import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db';
import type { AuthUser } from '../../shared/authMiddleware';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { admins, almiraItems, almiraRequests, almiraShares, batches, batchStudents, teachers, users } from '../../shared/schema';
import { copyAlmiraFile, generateUploadUrl, removeAlmiraFiles, signAlmiraFile, storedFile } from '../../shared/storageUrl';
import { addDays, HttpError, oneOf, optionalDate, paging, requiredText, route, searchPattern, text, todayIST } from './http';

const STAFF: ('ADMIN' | 'TEACHER')[] = ['ADMIN', 'TEACHER'];
const MB = 1024 * 1024;
export const MAX_FILE = 50 * MB, BIN_DAYS = 30, REMIND_DAYS = [30, 7, 0];
const isAdmin = (user: AuthUser) => user.roles.includes('ADMIN');
const spaceFor = (user: AuthUser) => (isAdmin(user) ? 5120 : 1024) * MB;

/** Everyday document types only: nothing a browser or computer would run. */
const TYPES: Record<string, { group: string; mime: string }> = Object.fromEntries(([
  ['PDF', { pdf: 'application/pdf' }],
  ['IMAGE', { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic' }],
  ['DOCUMENT', { doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', rtf: 'application/rtf', txt: 'text/plain' }],
  ['SHEET', { xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet', csv: 'text/csv' }],
  ['SLIDES', { ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odp: 'application/vnd.oasis.opendocument.presentation' }],
  ['MEDIA', { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }],
  ['OTHER', { zip: 'application/zip' }],
] as [string, Record<string, string>][]).flatMap(([group, all]) => Object.entries(all).map(([ext, mime]) => [ext, { group, mime }])));
const GROUPS = ['PDF', 'IMAGE', 'DOCUMENT', 'SHEET', 'SLIDES', 'MEDIA', 'OTHER', 'LINK'] as const;
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
function fileType(name: string) {
  const type = TYPES[extOf(name)];
  if (!type) throw new HttpError(400, 'This kind of file cannot be kept here. Use PDF, Word, Excel, PowerPoint, pictures, audio, video or ZIP.');
  return type;
}
const cleanName = (value: unknown) => requiredText(value, 'Name', 160).replace(/[\u0000-\u001f\\/]/g, '-');
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function idList(value: unknown): string[] {
  const ids = [...new Set(Array.isArray(value) ? value.map(String) : [])];
  if (!ids.length) throw new HttpError(400, 'Choose at least one item.');
  if (ids.length > 200) throw new HttpError(400, 'Choose up to 200 items at a time.');
  if (!ids.every((i) => UUID.test(i))) throw new HttpError(400, 'Invalid id.');
  return ids;
}

// --- Which items: always as a subquery, so nesting is worked out by the database -----------
/** Everything of this person's that is not in the bin, itself or through a folder above it. */
const live = (ownerId: string) => sql`(WITH RECURSIVE live AS (
  SELECT id FROM almira_items WHERE owner_id = ${ownerId} AND parent_id IS NULL AND trashed_at IS NULL
  UNION SELECT c.id FROM almira_items c JOIN live ON c.parent_id = live.id WHERE c.trashed_at IS NULL) SELECT id FROM live)`;
/** The items themselves and all that is inside them. */
const inside = (ids: string[], hideBinned = false) => sql`(WITH RECURSIVE sub AS (
  SELECT id FROM almira_items WHERE id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})
  UNION SELECT c.id FROM almira_items c JOIN sub ON c.parent_id = sub.id ${hideBinned ? sql`WHERE c.trashed_at IS NULL` : sql``}) SELECT id FROM sub)`;

type Step = { id: string; name: string; parent_id: string | null; owner_id: string; trashed_at: string | null; depth: number };
/** From the item up to the top folder. */
const upwards = async (id: string, tx: Pick<typeof db, 'execute'> = db) => (await tx.execute(sql`WITH RECURSIVE up AS (
  SELECT id, name, parent_id, owner_id, trashed_at, 0 AS depth FROM almira_items WHERE id = ${id}::uuid
  UNION ALL SELECT p.id, p.name, p.parent_id, p.owner_id, p.trashed_at, up.depth + 1 FROM almira_items p JOIN up ON up.parent_id = p.id WHERE up.depth < 100)
  SELECT * FROM up ORDER BY depth`)) as unknown as Step[];

/** Shares that reach this person. Batches are for students, on their Resources page. */
const sharedWith = (user: AuthUser) => or(
  and(eq(almiraShares.target, 'PERSON'), eq(almiraShares.userId, user.id)),
  isAdmin(user) ? eq(almiraShares.target, 'OFFICE') : undefined,
  user.roles.includes('TEACHER') ? eq(almiraShares.target, 'TEACHERS') : undefined);

/** The item and the folders above it, if this person may open it. The path stops at what was shared. */
async function canSee(user: AuthUser, id: string) {
  const steps = await upwards(id);
  const gone = new HttpError(404, 'This is not in the Almira any more, or it is no longer shared with you.');
  if (!steps.length) throw gone;
  if (steps[0].owner_id === user.id) return { steps, mine: true };
  if (steps.some((s) => s.trashed_at)) throw gone;
  const shares = await db.select({ itemId: almiraShares.itemId }).from(almiraShares).where(and(inArray(almiraShares.itemId, steps.map((s) => s.id)), sharedWith(user)));
  if (!shares.length) throw gone;
  const top = Math.max(...steps.map((s, i) => (shares.some((x) => x.itemId === s.id) ? i : -1)));
  return { steps: steps.slice(0, top + 1), mine: false };
}
async function myItem(user: AuthUser, id: string, tx: Pick<typeof db, 'select'> = db) {
  const [item] = await tx.select().from(almiraItems).where(and(eq(almiraItems.id, id), eq(almiraItems.ownerId, user.id)));
  if (!item) throw new HttpError(404, 'This is not in your Almira.');
  return item;
}
/** A folder to put things in. Null is the top of the Almira. */
async function myFolder(user: AuthUser, value: unknown, tx: Pick<typeof db, 'select' | 'execute'> = db): Promise<string | null> {
  if (value == null || value === '') return null;
  const steps = await upwards(String(value), tx);
  if (!steps.length || steps[0].owner_id !== user.id || steps.some((s) => s.trashed_at)) throw new HttpError(404, 'That folder is not in your Almira.');
  if ((await myItem(user, steps[0].id, tx)).kind !== 'FOLDER') throw new HttpError(400, 'Choose a folder.');
  return steps[0].id;
}
const usedBy = async (ownerId: string, tx: Pick<typeof db, 'select'> = db) => Number((await tx.select({ n: sql<string>`coalesce(sum(${almiraItems.size}), 0)` }).from(almiraItems).where(eq(almiraItems.ownerId, ownerId)))[0].n);
const lockOwner = (tx: any, ownerId: string) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'almira:' + ownerId}))`);

// --- Lists --------------------------------------------------------------------------------
const VIEWS = ['FILES', 'SHARED', 'STARRED', 'RECENT', 'EXPIRING', 'BIN'] as const;
const typeFilter = (value: unknown): SQL | undefined => {
  if (!value) return undefined;
  const group = oneOf(value, GROUPS, 'Type');
  if (group === 'LINK') return eq(almiraItems.kind, 'LINK');
  return inArray(almiraItems.mime, Object.values(TYPES).filter((t) => t.group === group).map((t) => t.mime));
};
const row = {
  id: almiraItems.id, parentId: almiraItems.parentId, kind: almiraItems.kind, name: almiraItems.name, mime: almiraItems.mime, size: almiraItems.size, url: almiraItems.url, note: almiraItems.note,
  starred: almiraItems.starred, expiresOn: almiraItems.expiresOn, trashedAt: almiraItems.trashedAt, createdAt: almiraItems.createdAt, updatedAt: almiraItems.updatedAt, ownerId: almiraItems.ownerId, ownerName: users.fullName,
  inside: sql<number>`(SELECT count(*)::int FROM almira_items c WHERE c.parent_id = "almira_items"."id" AND c.trashed_at IS NULL)`,
  shares: sql<number>`(SELECT count(*)::int FROM almira_shares s WHERE s.item_id = "almira_items"."id")`,
};

export const listAlmira = route(STAFF, async ({ user, query }) => {
  const { limit, offset } = paging(query, 30);
  const view = oneOf(query.view || 'FILES', VIEWS, 'View'), like = searchPattern(query.q), type = typeFilter(query.type);
  const folder = query.folder ? await canSee(user, String(query.folder)) : null;
  const sharedIds = db.select({ id: almiraShares.itemId }).from(almiraShares).where(sharedWith(user));
  const mine = eq(almiraItems.ownerId, user.id), alive = inArray(almiraItems.id, live(user.id));

  let scope: SQL | undefined, order: SQL[] = [sql`(${almiraItems.kind} <> 'FOLDER')`, sql`lower(${almiraItems.name})`];
  if (folder) {
    // Searching inside a folder looks all the way down.
    if (folder.mine && folder.steps.some((s) => s.trashed_at)) throw new HttpError(404, 'This folder is in the recycle bin.');
    scope = like || type ? and(inArray(almiraItems.id, inside([folder.steps[0].id], true)), sql`${almiraItems.id} <> ${folder.steps[0].id}`) : and(eq(almiraItems.parentId, folder.steps[0].id), isNull(almiraItems.trashedAt));
  } else if (view === 'SHARED') {
    const notBinned = sql`NOT EXISTS (WITH RECURSIVE up AS (SELECT id, parent_id, trashed_at FROM almira_items u WHERE u.id = "almira_items"."id" UNION SELECT p.id, p.parent_id, p.trashed_at FROM almira_items p JOIN up ON up.parent_id = p.id) SELECT 1 FROM up WHERE trashed_at IS NOT NULL)`;
    scope = and(inArray(almiraItems.id, sharedIds), sql`${almiraItems.ownerId} <> ${user.id}`, notBinned);
    order = [desc(almiraItems.updatedAt)];
  } else if (view === 'BIN') { scope = and(mine, isNotNull(almiraItems.trashedAt)); order = [desc(almiraItems.trashedAt)]; }
  else if (view === 'STARRED') scope = and(mine, alive, eq(almiraItems.starred, true));
  else if (view === 'RECENT') { scope = and(mine, alive, sql`${almiraItems.kind} <> 'FOLDER'`); order = [desc(almiraItems.createdAt)]; }
  else if (view === 'EXPIRING') { scope = and(mine, alive, isNotNull(almiraItems.expiresOn)); order = [asc(almiraItems.expiresOn)]; }
  else scope = and(mine, like || type ? alive : and(isNull(almiraItems.parentId), isNull(almiraItems.trashedAt)));

  const where = and(scope, like ? or(ilike(almiraItems.name, like), ilike(almiraItems.note, like)) : undefined, type);
  const soon = addDays(todayIST(), REMIND_DAYS[0]);
  const [rows, [{ n }], used, [counts], [{ asks }]] = await Promise.all([
    db.select(row).from(almiraItems).innerJoin(users, eq(users.id, almiraItems.ownerId)).where(where).orderBy(...order, asc(almiraItems.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(almiraItems).where(where),
    usedBy(user.id),
    db.select({ files: sql<number>`count(*) FILTER (WHERE ${almiraItems.kind} <> 'FOLDER')::int`, expiring: sql<number>`count(*) FILTER (WHERE ${almiraItems.expiresOn} <= ${soon})::int` }).from(almiraItems).where(and(mine, alive)),
    db.select({ asks: count() }).from(almiraRequests).where(isAdmin(user) ? and(eq(almiraRequests.askedBy, user.id), eq(almiraRequests.status, 'SENT')) : and(eq(almiraRequests.personId, user.id), eq(almiraRequests.status, 'OPEN'))),
  ]);
  return {
    items: rows.map(({ ownerId, ...r }) => ({ ...r, mine: ownerId === user.id, shares: ownerId === user.id ? r.shares : 0, starred: ownerId === user.id && r.starred, note: ownerId === user.id ? r.note : null })),
    total: Number(n), usage: { used, limit: spaceFor(user), maxFile: MAX_FILE }, files: counts.files, expiring: counts.expiring, requests: Number(asks),
    trail: folder ? folder.steps.map((s) => ({ id: s.id, name: s.name })).reverse() : [], folderMine: folder ? folder.mine : true,
  };
});

/** Lists for the "share", "move" and "ask for a file" screens. */
export const almiraOptions = route(STAFF, async ({ user }) => {
  const active = and(isNull(users.deletedAt), eq(users.isBanned, false));
  const [office, staff, groups, folders] = await Promise.all([
    db.select({ id: users.id, name: users.fullName }).from(admins).innerJoin(users, eq(users.id, admins.id)).where(active),
    db.select({ id: users.id, name: users.fullName }).from(teachers).innerJoin(users, eq(users.id, teachers.id)).where(active),
    db.select({ id: batches.id, name: batches.name }).from(batches).where(isAdmin(user) ? undefined : eq(batches.teacherId, user.id)).orderBy(asc(batches.name)),
    db.select({ id: almiraItems.id, name: almiraItems.name, parentId: almiraItems.parentId }).from(almiraItems).where(and(eq(almiraItems.kind, 'FOLDER'), inArray(almiraItems.id, live(user.id)))).orderBy(sql`lower(${almiraItems.name})`),
  ]);
  const people = new Map<string, { id: string; name: string; role: string }>();
  for (const p of staff) people.set(p.id, { ...p, role: 'Teacher' });
  for (const p of office) people.set(p.id, { ...p, role: 'Office' });
  people.delete(user.id);
  return { people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)), batches: groups, folders };
});

export const openAlmiraItem = route(STAFF, async ({ user, params }) => {
  const { mine } = await canSee(user, params.id);
  const [found] = await db.select({ ...row, path: almiraItems.path }).from(almiraItems).innerJoin(users, eq(users.id, almiraItems.ownerId)).where(eq(almiraItems.id, params.id));
  const { path, ownerId, note, ...item } = found;
  const [viewUrl, downloadUrl] = path ? await Promise.all([signAlmiraFile(path), signAlmiraFile(path, item.name)]) : [item.url, null];
  if (path && !viewUrl) throw new HttpError(502, 'The file could not be opened. Please try again.');
  return { item: { ...item, mine, note: mine ? note : null }, viewUrl, downloadUrl };
});

// --- Adding ---------------------------------------------------------------------------------
export const createFolder = route(STAFF, async ({ user, body }) => {
  const [item] = await db.insert(almiraItems).values({ ownerId: user.id, kind: 'FOLDER', name: cleanName(body.name), parentId: await myFolder(user, body.parentId) }).returning({ id: almiraItems.id, name: almiraItems.name });
  return { item };
});

const SHELVES = {
  ADMIN: ['Licences and registrations', 'Rent and agreements', 'Fees and tax', 'Staff documents', 'Exam board and affiliation', 'Letters and circulars'],
  TEACHER: ['Question papers', 'Class notes', 'Lesson plans', 'Answer keys', 'Certificates and ID', 'Personal'],
};
/** The usual folders, so nobody starts from an empty cupboard. Folders already there are left alone. */
export const addShelves = route(STAFF, async ({ user }) => {
  const added = await db.transaction(async (tx) => {
    await lockOwner(tx, user.id);
    const have = await tx.select({ name: almiraItems.name }).from(almiraItems).where(and(eq(almiraItems.ownerId, user.id), eq(almiraItems.kind, 'FOLDER'), isNull(almiraItems.parentId), isNull(almiraItems.trashedAt)));
    const names = SHELVES[isAdmin(user) ? 'ADMIN' : 'TEACHER'].filter((n) => !have.some((h) => h.name.toLowerCase() === n.toLowerCase()));
    if (names.length) await tx.insert(almiraItems).values(names.map((name) => ({ ownerId: user.id, kind: 'FOLDER', name })));
    return names.length;
  });
  return { added };
});

export const addLink = route(STAFF, async ({ user, body }) => {
  const raw = requiredText(body.url, 'Web address', 2000);
  let url: URL;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { throw new HttpError(400, 'Enter a full web address.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'Only web addresses can be saved.');
  const [item] = await db.insert(almiraItems).values({ ownerId: user.id, kind: 'LINK', url: url.href, name: cleanName(body.name || url.hostname), note: text(body.note, 'Note', { max: 1000 }), parentId: await myFolder(user, body.parentId) }).returning({ id: almiraItems.id, name: almiraItems.name });
  return { item };
});

const folderOf = (user: AuthUser) => `almira/${user.id}`;
const roomFor = (used: number, size: number, user: AuthUser) => {
  if (used + size > spaceFor(user)) throw new HttpError(409, 'Your Almira is full. Empty the recycle bin or delete files you no longer need.');
};
export const almiraUploadUrl = route(STAFF, async ({ user, body }) => {
  const name = cleanName(body.name), size = Number(body.size);
  const type = fileType(name);
  if (!Number.isInteger(size) || size < 1) throw new HttpError(400, 'This file is empty.');
  if (size > MAX_FILE) throw new HttpError(400, `Files can be up to ${MAX_FILE / MB} MB.`);
  await myFolder(user, body.parentId);
  roomFor(await usedBy(user.id), size, user);
  const upload = await generateUploadUrl(`${crypto.randomUUID()}.${extOf(name)}`, folderOf(user));
  if (!upload) throw new HttpError(503, 'Files cannot be saved right now. Please try again later.');
  return { uploadUrl: upload.signedUrl, path: upload.path, contentType: type.mime };
});

/** Called after the browser has sent the file. Size is what storage measured. */
export const addFile = route(STAFF, async ({ user, body }) => {
  const name = cleanName(body.name), path = String(body.path ?? ''), type = fileType(name);
  if (!path.startsWith(`${folderOf(user)}/`) || path.includes('..') || extOf(path) !== extOf(name)) throw new HttpError(400, 'This file was not uploaded from your account.');
  const parentId = await myFolder(user, body.parentId);
  const stored = await storedFile(path);
  if (!stored) throw new HttpError(400, 'The file did not arrive. Please upload it again.');
  try {
    if (stored.size > MAX_FILE) throw new HttpError(400, `Files can be up to ${MAX_FILE / MB} MB.`);
    const item = await db.transaction(async (tx) => {
      await lockOwner(tx, user.id);
      roomFor(await usedBy(user.id, tx), stored.size, user);
      return (await tx.insert(almiraItems).values({ ownerId: user.id, kind: 'FILE', name, path, mime: type.mime, size: stored.size, parentId, note: text(body.note, 'Note', { max: 1000 }) }).returning({ id: almiraItems.id, name: almiraItems.name }))[0];
    });
    return { item };
  } catch (err: any) {
    if (err instanceof HttpError) {
      const [kept] = await db.select({ id: almiraItems.id }).from(almiraItems).where(eq(almiraItems.path, path));
      if (!kept) await removeAlmiraFiles([path]);
    }
    throw err;
  }
});

// --- Changing ---------------------------------------------------------------------------------
export const updateAlmiraItem = route(STAFF, async ({ user, params, body }) => {
  const item = await myItem(user, params.id);
  const set: Partial<typeof almiraItems.$inferInsert> = {};
  if ('name' in body) {
    set.name = cleanName(body.name);
    // A file keeps its type: "Paper" becomes "Paper.pdf".
    if (item.kind === 'FILE' && extOf(set.name) !== extOf(item.name)) set.name = `${set.name}.${extOf(item.name)}`.slice(-160);
  }
  if ('note' in body) set.note = text(body.note, 'Note', { max: 1000 });
  if ('expiresOn' in body) set.expiresOn = optionalDate(body.expiresOn, 'Valid until');
  if ('starred' in body) set.starred = body.starred === true;
  if (!Object.keys(set).length) throw new HttpError(400, 'Nothing to change.');
  if ('name' in set || 'note' in set) set.updatedAt = new Date();
  await db.update(almiraItems).set(set).where(eq(almiraItems.id, item.id));
  return {};
});

export const moveAlmiraItems = route(STAFF, async ({ user, body }) => {
  const ids = idList(body.ids);
  const moved = await db.transaction(async (tx) => {
    await lockOwner(tx, user.id); // two moves at once could otherwise put two folders inside each other
    const to = await myFolder(user, body.parentId, tx);
    if (to && (await upwards(to, tx)).some((s) => ids.includes(s.id))) throw new HttpError(409, 'A folder cannot be moved into itself.');
    const rows = await tx.update(almiraItems).set({ parentId: to, updatedAt: new Date() }).where(and(inArray(almiraItems.id, ids), eq(almiraItems.ownerId, user.id), isNull(almiraItems.trashedAt))).returning({ id: almiraItems.id });
    if (rows.length !== ids.length) throw new HttpError(404, 'Some of these are not in your Almira any more.');
    return rows.length;
  });
  return { moved };
});

export const binAlmiraItems = route(STAFF, async ({ user, body }) => {
  const rows = await db.update(almiraItems).set({ trashedAt: new Date() }).where(and(inArray(almiraItems.id, idList(body.ids)), eq(almiraItems.ownerId, user.id), isNull(almiraItems.trashedAt))).returning({ id: almiraItems.id });
  if (!rows.length) throw new HttpError(404, 'This is not in your Almira.');
  return { binned: rows.length };
});

export const restoreAlmiraItems = route(STAFF, async ({ user, body }) => {
  const ids = idList(body.ids);
  const restored = await db.transaction(async (tx) => {
    await lockOwner(tx, user.id);
    const rows = await tx.update(almiraItems).set({ trashedAt: null }).where(and(inArray(almiraItems.id, ids), eq(almiraItems.ownerId, user.id), isNotNull(almiraItems.trashedAt))).returning({ id: almiraItems.id, parentId: almiraItems.parentId });
    if (!rows.length) throw new HttpError(404, 'This is not in the recycle bin.');
    // The folder it was in may be in the bin itself: then it goes to the top, where it can be found.
    const lost = rows.filter((r) => r.parentId).map((r) => r.id);
    if (lost.length) await tx.update(almiraItems).set({ parentId: null }).where(and(inArray(almiraItems.id, lost), sql`${almiraItems.id} NOT IN ${live(user.id)}`));
    return rows.length;
  });
  return { restored };
});

/** Deletes rows first, then the files: a file without a row wastes space, a row without a file is broken. */
async function deleteForGood(which: SQL) {
  const top = await db.select({ id: almiraItems.id }).from(almiraItems).where(which);
  if (!top.length) return 0;
  let paths: string[] = [];
  for (let i = 0; i < top.length; i += 500) {
    const gone = await db.delete(almiraItems).where(inArray(almiraItems.id, inside(top.slice(i, i + 500).map((t) => t.id)))).returning({ path: almiraItems.path });
    paths = paths.concat(gone.flatMap((g) => (g.path ? [g.path] : [])));
  }
  await removeAlmiraFiles(paths);
  return top.length;
}
export const deleteAlmiraItems = route(STAFF, async ({ user, body }) => {
  const mine = and(eq(almiraItems.ownerId, user.id), isNotNull(almiraItems.trashedAt));
  const deleted = await deleteForGood(body.all === true ? mine! : and(mine, inArray(almiraItems.id, idList(body.ids)))!);
  if (!deleted) throw new HttpError(404, 'Only things in the recycle bin can be deleted for good.');
  return { deleted };
});

// --- Sharing ----------------------------------------------------------------------------------
export const getAlmiraShares = route(STAFF, async ({ user, params }) => {
  await myItem(user, params.id);
  const shares = await db.select({ id: almiraShares.id, target: almiraShares.target, userId: almiraShares.userId, batchId: almiraShares.batchId }).from(almiraShares).where(eq(almiraShares.itemId, params.id));
  return { people: shares.flatMap((s) => (s.userId ? [s.userId] : [])), batches: shares.flatMap((s) => (s.batchId ? [s.batchId] : [])), teachers: shares.some((s) => s.target === 'TEACHERS'), office: shares.some((s) => s.target === 'OFFICE') };
});

/** Saves the whole list of who can see an item. Only people added now are told. */
export const setAlmiraShares = route(STAFF, async ({ user, params, body }) => {
  const item = await myItem(user, params.id);
  if ((await upwards(item.id)).some((s) => s.trashed_at)) throw new HttpError(409, 'Take this out of the recycle bin first.');
  const list = (v: unknown) => (Array.isArray(v) && v.length ? idList(v) : []);
  const people = list(body.people).filter((p) => p !== user.id), groups = list(body.batches);
  const [okPeople, okBatches] = await Promise.all([
    people.length ? Promise.all([db.select({ id: admins.id }).from(admins).where(inArray(admins.id, people)), db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, people))]).then((r) => new Set(r.flat().map((x) => x.id))) : new Set<string>(),
    groups.length ? db.select({ id: batches.id, teacherId: batches.teacherId }).from(batches).where(inArray(batches.id, groups)) : [],
  ]);
  if (people.some((p) => !okPeople.has(p))) throw new HttpError(400, 'Files can be shared with office staff and teachers. For students, choose their batch.');

  const added = await db.transaction(async (tx) => {
    await lockOwner(tx, user.id);
    const old = await tx.select().from(almiraShares).where(eq(almiraShares.itemId, item.id));
    // A teacher may keep a batch they have since handed over, but not add somebody else's.
    if (groups.some((g) => !okBatches.some((b) => b.id === g && (isAdmin(user) || b.teacherId === user.id || old.some((o) => o.batchId === g))))) throw new HttpError(403, 'Choose one of your own batches.');
    const want = [...people.map((userId) => ({ target: 'PERSON', userId, batchId: null })), ...groups.map((batchId) => ({ target: 'BATCH', userId: null, batchId })),
      ...(body.teachers === true ? [{ target: 'TEACHERS', userId: null, batchId: null }] : []), ...(body.office === true ? [{ target: 'OFFICE', userId: null, batchId: null }] : [])];
    const same = (a: any, b: any) => a.target === b.target && a.userId === b.userId && a.batchId === b.batchId;
    const drop = old.filter((o) => !want.some((w) => same(o, w))), fresh = want.filter((w) => !old.some((o) => same(o, w)));
    if (drop.length) await tx.delete(almiraShares).where(inArray(almiraShares.id, drop.map((d) => d.id)));
    if (fresh.length) await tx.insert(almiraShares).values(fresh.map((f) => ({ ...f, itemId: item.id })));
    return fresh;
  });

  const freshBatches = added.flatMap((a) => (a.batchId ? [a.batchId] : [])), freshPeople = added.flatMap((a) => (a.userId ? [a.userId] : []));
  const [me] = await db.select({ name: users.fullName }).from(users).where(eq(users.id, user.id));
  const all = async (table: typeof admins | typeof teachers) => (await db.select({ id: users.id }).from(table as typeof teachers).innerJoin(users, eq(users.id, (table as typeof teachers).id)).where(and(isNull(users.deletedAt), eq(users.isBanned, false)))).map((r) => r.id);
  const staff = new Set([...freshPeople, ...(added.some((a) => a.target === 'TEACHERS') ? await all(teachers) : []), ...(added.some((a) => a.target === 'OFFICE') ? await all(admins) : [])]);
  staff.delete(user.id);
  const pupils = freshBatches.length ? [...new Set((await db.select({ id: batchStudents.studentId }).from(batchStudents).where(inArray(batchStudents.batchId, freshBatches))).map((r) => r.id))] : [];
  await Promise.all([
    createBulkNotifications([...staff], { category: 'SYSTEM', type: 'ALMIRA_SHARED', title: `${me?.name ?? 'Someone'} shared a ${item.kind.toLowerCase()} with you`, message: item.name, metadata: { url: '/almira?view=SHARED' } }),
    createBulkNotifications(pupils, { category: 'BATCH', type: 'STUDY_FILE_SHARED', title: 'New study material', message: `${item.name} is on your Resources page.`, metadata: { url: '/resources' } }),
  ]);
  return { shared: added.length };
});

/** Files shared with a batch, directly or in a shared folder, for students' Resources page. */
export async function filesForBatch(batchId: string) {
  const shared = await db.select({ id: almiraShares.itemId }).from(almiraShares).where(and(eq(almiraShares.target, 'BATCH'), eq(almiraShares.batchId, batchId)));
  const open: string[] = [];
  for (const s of shared) if (!(await upwards(s.id)).some((x) => x.trashed_at)) open.push(s.id);
  if (!open.length) return [];
  const rows = await db.select({ id: almiraItems.id, name: almiraItems.name, mime: almiraItems.mime, path: almiraItems.path, url: almiraItems.url, createdAt: almiraItems.createdAt }).from(almiraItems)
    .where(and(inArray(almiraItems.id, inside(open, true)), sql`${almiraItems.kind} <> 'FOLDER'`)).orderBy(desc(almiraItems.createdAt)).limit(300);
  return Promise.all(rows.map(async (r) => ({ id: r.id, fileName: r.name, fileType: r.mime, createdAt: r.createdAt, topicId: null, url: r.path ? await signAlmiraFile(r.path) : r.url })));
}

/** Copies a file to where homework or class notes keep theirs, and says where it went. */
export const copyOutOfAlmira = route(['TEACHER'], async ({ user, params, body }) => {
  const place = oneOf(body.for, ['HOMEWORK', 'CLASS_NOTE'] as const, 'Use');
  await canSee(user, params.id);
  const [item] = await db.select().from(almiraItems).where(eq(almiraItems.id, params.id));
  if (item.kind !== 'FILE' || !item.path) throw new HttpError(400, 'Choose a file.');
  if (!['PDF', 'IMAGE', 'DOCUMENT', 'SLIDES'].includes(TYPES[extOf(item.name)]?.group)) throw new HttpError(400, 'Choose a PDF, Word, PowerPoint or picture file.');
  const path = `${place === 'HOMEWORK' ? 'homework-assignments' : 'class-notes'}/${Date.now()}-${crypto.randomUUID()}.${extOf(item.name)}`;
  if (!(await copyAlmiraFile(item.path, path))) throw new HttpError(502, 'The file could not be copied. Please try again.');
  return { path, fileName: item.name, fileType: item.mime };
});

// --- Asking a teacher for a file -----------------------------------------------------------------
const asker = alias(users, 'asker');
export const listFileRequests = route(STAFF, async ({ user, query }) => {
  const { limit, offset } = paging(query, 20);
  const where = and(isAdmin(user) ? undefined : eq(almiraRequests.personId, user.id), query.status ? eq(almiraRequests.status, oneOf(query.status, ['OPEN', 'SENT', 'DONE'] as const, 'Status')) : undefined);
  const [requests, [{ n }]] = await Promise.all([
    db.select({ id: almiraRequests.id, title: almiraRequests.title, note: almiraRequests.note, dueOn: almiraRequests.dueOn, status: almiraRequests.status, itemId: almiraRequests.itemId, itemName: almiraItems.name, personName: users.fullName, askedByName: asker.fullName, createdAt: almiraRequests.createdAt, askedByMe: sql<boolean>`${almiraRequests.askedBy} = ${user.id}` })
      .from(almiraRequests).innerJoin(users, eq(users.id, almiraRequests.personId)).innerJoin(asker, eq(asker.id, almiraRequests.askedBy)).leftJoin(almiraItems, eq(almiraItems.id, almiraRequests.itemId)).where(where)
      .orderBy(sql`case ${almiraRequests.status} when 'SENT' then ${isAdmin(user) ? 0 : 1} when 'OPEN' then ${isAdmin(user) ? 1 : 0} else 2 end`, sql`${almiraRequests.dueOn} asc nulls last`, desc(almiraRequests.createdAt), asc(almiraRequests.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(almiraRequests).where(where),
  ]);
  return { requests, total: Number(n) };
});

export const askForFile = route(['ADMIN'], async ({ user, body }) => {
  const people = idList(body.people), title = requiredText(body.title, 'What you need', 120), note = text(body.note, 'Note', { max: 500 }), dueOn = optionalDate(body.dueOn, 'Needed by');
  if (dueOn && dueOn < todayIST()) throw new HttpError(400, 'The date cannot be in the past.');
  if ((await db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, people))).length !== people.length) throw new HttpError(400, 'Choose teachers from the list.');
  await db.insert(almiraRequests).values(people.map((personId) => ({ askedBy: user.id, personId, title, note, dueOn })));
  await createBulkNotifications(people, { category: 'SYSTEM', type: 'ALMIRA_REQUEST', title: 'The office needs a file from you', message: title, metadata: { url: '/almira?view=REQUESTS' } });
  return { asked: people.length };
});

export const answerFileRequest = route(['TEACHER'], async ({ user, params, body }) => {
  const item = await myItem(user, requiredText(body.itemId, 'File'));
  if (item.kind !== 'FILE' || (await upwards(item.id)).some((s) => s.trashed_at)) throw new HttpError(400, 'Choose a file from your Almira.');
  const request = await db.transaction(async (tx) => {
    const [sent] = await tx.update(almiraRequests).set({ itemId: item.id, status: 'SENT' }).where(and(eq(almiraRequests.id, params.id), eq(almiraRequests.personId, user.id), inArray(almiraRequests.status, ['OPEN', 'SENT']))).returning();
    if (!sent) throw new HttpError(404, 'This request is closed.');
    const [has] = await tx.select({ id: almiraShares.id }).from(almiraShares).where(and(eq(almiraShares.itemId, item.id), eq(almiraShares.userId, sent.askedBy)));
    if (!has) await tx.insert(almiraShares).values({ itemId: item.id, target: 'PERSON', userId: sent.askedBy });
    return sent;
  });
  const [me] = await db.select({ name: users.fullName }).from(users).where(eq(users.id, user.id));
  await createNotification({ userId: request.askedBy, category: 'SYSTEM', type: 'ALMIRA_REQUEST_SENT', title: `${me?.name ?? 'A teacher'} sent a file you asked for`, message: request.title, metadata: { url: '/almira?view=REQUESTS' } });
  return {};
});

export const closeFileRequest = route(['ADMIN'], async ({ params, body }) => {
  const again = body.again === true; // the file was wrong or unreadable
  const [request] = await db.update(almiraRequests).set(again ? { status: 'OPEN', itemId: null } : { status: 'DONE' }).where(and(eq(almiraRequests.id, params.id), eq(almiraRequests.status, 'SENT'))).returning();
  if (!request) throw new HttpError(409, 'Nothing has been sent for this request yet.');
  if (again) await createNotification({ userId: request.personId, category: 'SYSTEM', type: 'ALMIRA_REQUEST', title: 'Please send this file again', message: [request.title, text(body.reason, 'Reason', { max: 300 })].filter(Boolean).join(': '), metadata: { url: '/almira?view=REQUESTS' } });
  return {};
});
export const deleteFileRequest = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(almiraRequests).where(eq(almiraRequests.id, params.id)).returning({ id: almiraRequests.id })).length) throw new HttpError(404, 'Request not found.');
  return {};
});

// --- Once a day --------------------------------------------------------------------------------
/** Says when a licence, agreement or ID is about to run out: 30 days, 7 days and on the day. */
export async function remindExpiring(today = todayIST()): Promise<number> {
  const rows = await db.select({ id: almiraItems.id, ownerId: almiraItems.ownerId, name: almiraItems.name, expiresOn: almiraItems.expiresOn, remindedFor: almiraItems.remindedFor }).from(almiraItems)
    .where(and(gte(almiraItems.expiresOn, today), lte(almiraItems.expiresOn, addDays(today, REMIND_DAYS[0])), isNull(almiraItems.trashedAt)));
  let sent = 0;
  for (const r of rows) {
    // The nearest step already reached, so a file added 10 days before still gets a reminder.
    const step = [...REMIND_DAYS].reverse().find((d) => r.expiresOn! <= addDays(today, d))!, mark = `${r.expiresOn}:${step}`;
    if (r.remindedFor === mark || (await upwards(r.id)).some((s) => s.trashed_at)) continue;
    const [claimed] = await db.update(almiraItems).set({ remindedFor: mark }).where(and(eq(almiraItems.id, r.id), sql`${almiraItems.remindedFor} IS DISTINCT FROM ${mark}`)).returning({ id: almiraItems.id });
    if (!claimed) continue;
    const day = new Date(`${r.expiresOn}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    await createNotification({ userId: r.ownerId, category: 'SYSTEM', type: 'ALMIRA_EXPIRING', title: r.expiresOn === today ? 'A document runs out today' : 'A document runs out soon', message: `${r.name}: valid until ${day}.`, metadata: { url: '/almira?view=EXPIRING' } });
    sent++;
  }
  return sent;
}
export const emptyOldBins = (now = new Date()) => deleteForGood(lte(almiraItems.trashedAt, new Date(now.getTime() - BIN_DAYS * 86_400_000)));
