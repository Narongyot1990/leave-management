import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { User } from '@/models/User';
import { LeaveRequest } from '@/models/LeaveRequest';
import { SubstituteRecord } from '@/models/SubstituteRecord';

export const dynamic = 'force-dynamic';

// Dev-only reset utility — never reachable in production, same guard as
// /api/auth/dev-login. This used to be reachable in production behind only
// a hardcoded secret committed to the repo, which let anyone who could read
// the source wipe the entire database with no login at all.
export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not available in production' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const { action, secretKey } = body;

    const expectedSecret = process.env.SEED_SECRET_KEY || 'itl-leave-system-secret-2024';
    if (secretKey !== expectedSecret) {
      return NextResponse.json({ error: 'Invalid secret key' }, { status: 403 });
    }

    if (action !== 'reset') {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }

    await dbConnect();
    await Promise.all([
      User.deleteMany({}),
      LeaveRequest.deleteMany({}),
      SubstituteRecord.deleteMany({}),
    ]);

    return NextResponse.json({
      success: true,
      message: 'Database reset successfully',
    });
  } catch (error) {
    console.error('Seed Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
