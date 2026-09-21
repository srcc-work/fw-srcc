import { verifyToken } from '../../shared/authMiddleware';

export async function requireAdmin(headers: any) {
  const admin = await verifyToken(headers['authorization']);
  if (!admin.roles.includes('ADMIN')) {
    const err: any = new Error('Forbidden: Admin only.');
    err.forbidden = true;
    throw err;
  }
  return admin;
}
