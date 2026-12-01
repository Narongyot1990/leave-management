import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiHandler } from '@/lib/api-utils';
import { unauthorized } from '@/lib/api-errors';
import { APP_LANGUAGES, type AppLanguage } from '@/lib/language';
import { UserPreference } from '@/models/UserPreference';

const bodySchema = z.object({ language: z.enum(APP_LANGUAGES) });

function respond(language: AppLanguage) {
  return NextResponse.json({ language }, { headers: { 'Cache-Control': 'no-store' } });
}

export const GET = apiHandler(async ({ payload }) => {
  if (!payload) throw unauthorized();
  const preference = await UserPreference.findById(payload.userId).lean();
  return respond(preference?.language ?? (payload.role === 'admin' ? 'en' : 'th'));
});

export const PATCH = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const { language } = bodySchema.parse(await req.json());
  await UserPreference.updateOne({ _id: payload.userId }, { $set: { language } }, { upsert: true });
  return respond(language);
});
