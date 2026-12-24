import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { GoTrueClient } from '@supabase/gotrue-js';
import { createHmac, timingSafeEqual } from 'crypto';

const supabase = new GoTrueClient({
  url: (process.env.NEXT_PUBLIC_GOTRUE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!) + "/auth/v1",
  headers: {
    Authorization: `Bearer ${process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
    apikey: process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  }
});

// Evaluation-class sessions (services/auth-service/src/controllers.ts
// createEvaluationBatch) mint a custom HS256 JWT for a shadow "teacher" that
// only exists in the app's own `users` table, never in GoTrue's `auth.users`.
// supabase.getUser() below always 401s for that token - there's no real
// GoTrue session behind it. authMiddleware.ts already special-cases this
// server-side; this route independently calls GoTrue directly, so it needs
// the same bypass: verify the signature ourselves (same shared secret) and
// trust the payload instead of asking GoTrue about a user it's never heard of.
function verifyEvalToken(token: string): { id: string; email: string; user_metadata?: any } | null {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let payload: any;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload.isEvaluation) return null;
  if (typeof payload.exp === 'number' && Date.now() / 1000 > payload.exp) return null;
  return payload;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const room = searchParams.get('room');

  if (!room) {
    return NextResponse.json({ error: 'Missing room parameter' }, { status: 400 });
  }

  // This route used to trust a client-supplied `username` query param as the
  // LiveKit identity with no auth check at all - anyone could mint a token
  // for any room, publish audio/video/data, and claim any identity string
  // (including one ending in "-teacher", which several places in this
  // codebase - including the whiteboard distribution trust check - treat as
  // "this is the host"). Identity is now derived server-side from a real,
  // verified Supabase session; the caller can no longer choose it.
  const authHeader = request.headers.get('authorization');
  const accessToken = authHeader?.replace('Bearer ', '');
  if (!accessToken) {
    return NextResponse.json({ error: 'Unauthorized: Missing session token.' }, { status: 401 });
  }

  const evalPayload = verifyEvalToken(accessToken);
  let user: { id: string; email?: string; user_metadata?: any };
  if (evalPayload) {
    user = { id: evalPayload.id, email: evalPayload.email, user_metadata: evalPayload.user_metadata };
  } else {
    const { data: userData, error: userError } = await supabase.getUser(accessToken);
    if (userError || !userData.user) {
      return NextResponse.json({ error: 'Unauthorized: Invalid session.' }, { status: 401 });
    }
    // GoTrue gives out a one-step token for the password alone, so check the code was entered too.
    const aal = JSON.parse(Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString() || '{}').aal;
    if (userData.user.factors?.some((f) => f.status === 'verified') && aal !== 'aal2') {
      return NextResponse.json({ error: 'Unauthorized: Two-step code needed.' }, { status: 401 });
    }
    user = userData.user;
  }

  // The host portal is teacher-only - a session that was never activated as
  // TEACHER here (see /auth/activate-portal's host_role claim) doesn't get a
  // token, regardless of what room they ask for.
  const isTeacher = user.user_metadata?.host_role === 'TEACHER' || user.user_metadata?.role === 'TEACHER';
  if (!isTeacher) {
    return NextResponse.json({ error: 'Forbidden: Not a teacher session.' }, { status: 403 });
  }

  const displayName = user.user_metadata?.full_name || user.email || 'Teacher';
  const identity = `${user.id}-teacher`;

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return NextResponse.json({ error: 'Server configuration error: API key or secret missing' }, { status: 500 });
  }

  try {
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: displayName,
      metadata: JSON.stringify({ role: 'TEACHER', userId: user.id }),
    });

    at.addGrant({
      roomJoin: true,
      room: room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    return NextResponse.json({ token });
  } catch (error) {
    console.error('Error generating token:', error);
    return NextResponse.json({ error: 'Failed to generate token' }, { status: 500 });
  }
}
