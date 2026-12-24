import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { GoTrueClient } from '@supabase/gotrue-js';

const supabase = new GoTrueClient({
  url: (process.env.NEXT_PUBLIC_GOTRUE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!) + "/auth/v1",
  headers: {
    Authorization: `Bearer ${process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
    apikey: process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  }
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const room = searchParams.get('room');

  if (!room) {
    return NextResponse.json({ error: 'Missing room parameter' }, { status: 400 });
  }

  // This route used to trust a client-supplied `username` query param as the
  // LiveKit identity with no auth check at all - anyone could mint a token
  // for any room, publish audio/video/data, and claim any identity string.
  // Identity is now derived server-side from a real, verified Supabase
  // session; the caller can no longer choose it. (The classroom's real join
  // flow goes through the backend's /student/rooms/:classId/join instead -
  // this route isn't currently called by the app, but was reachable
  // unauthenticated as a live endpoint regardless.)
  const authHeader = request.headers.get('authorization');
  const accessToken = authHeader?.replace('Bearer ', '');
  if (!accessToken) {
    return NextResponse.json({ error: 'Unauthorized: Missing session token.' }, { status: 401 });
  }

  const { data: userData, error: userError } = await supabase.getUser(accessToken);
  if (userError || !userData.user) {
    return NextResponse.json({ error: 'Unauthorized: Invalid session.' }, { status: 401 });
  }
  // GoTrue gives out a one-step token for the password alone, so check the code was entered too.
  const aal = JSON.parse(Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString() || '{}').aal;
  if (userData.user.factors?.some((f) => f.status === 'verified') && aal !== 'aal2') {
    return NextResponse.json({ error: 'Unauthorized: Two-step code needed.' }, { status: 401 });
  }
  const user = userData.user;

  const isStudent = user.user_metadata?.learn_role === 'STUDENT' || user.user_metadata?.role === 'STUDENT';
  if (!isStudent) {
    return NextResponse.json({ error: 'Forbidden: Not a student session.' }, { status: 403 });
  }

  const displayName = user.user_metadata?.full_name || user.email || 'Student';
  const identity = `${user.id}-student`;

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return NextResponse.json({ error: 'Server configuration error: API key or secret missing' }, { status: 500 });
  }

  try {
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: displayName,
      metadata: JSON.stringify({ role: 'STUDENT', userId: user.id }),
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
