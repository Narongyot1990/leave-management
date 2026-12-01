import { NextResponse } from 'next/server';
import { unauthorized } from '@/lib/api-errors';
import { apiHandler } from '@/lib/api-utils';
import { driverGroupQuery, plannerDriverGroups } from '@/lib/validations/shift-planner.schema';
import { ShiftPlannerService } from '@/services/shift-planner.domain';

const options = { requireAuth: true, allowedRoles: ['admin', 'leader'] as ('admin' | 'leader')[] };

export const GET = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const { branch } = driverGroupQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json(await ShiftPlannerService.getDriverGroups(payload, branch), { headers: { 'Cache-Control': 'no-store' } });
}, options);

export const PUT = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  return NextResponse.json(await ShiftPlannerService.saveDriverGroups(payload, plannerDriverGroups.parse(await req.json())));
}, options);
