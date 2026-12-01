import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiHandler } from '@/lib/api-utils';
import { unauthorized } from '@/lib/api-errors';
import { plannerPublish, plannerQuery } from '@/lib/validations/shift-planner.schema';
import { ShiftPlannerService } from '@/services/shift-planner.domain';

export const dynamic = 'force-dynamic';

function respond(data: object) {
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export const GET = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const { searchParams } = new URL(req.url);
  const { week, branch, period } = plannerQuery.parse(Object.fromEntries(searchParams));
  if (payload.role === 'driver' || searchParams.get('view') === 'mine') {
    return respond(await ShiftPlannerService.personal(payload, week, period));
  }
  return respond(await ShiftPlannerService.week(payload, week, branch, period));
}, { requireAuth: true });

export const POST = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  return respond(await ShiftPlannerService.publish(payload, plannerPublish.parse(await req.json())));
}, { requireAuth: true, allowedRoles: ['admin', 'leader'] });

export const PATCH = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const id = z.string().regex(/^[a-f0-9]{24}$/i).transform(value => value.toLowerCase());
  const throughIds = z.union([
    z.object({ throughId: id }).transform(({ throughId }) => [throughId]),
    z.object({ throughIds: z.array(id).min(1).max(31) }).transform(input => input.throughIds),
  ]).parse(await req.json());
  await ShiftPlannerService.markPersonalHistorySeen(payload, throughIds);
  return respond({ seen: true });
}, { requireAuth: true, allowedRoles: ['driver', 'leader'] });
