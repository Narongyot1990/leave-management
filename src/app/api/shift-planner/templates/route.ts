import { NextResponse } from 'next/server';
import { apiHandler } from '@/lib/api-utils';
import { unauthorized } from '@/lib/api-errors';
import { archiveTemplate, plannerTemplate } from '@/lib/validations/shift-planner.schema';
import { ShiftPlannerService } from '@/services/shift-planner.domain';

const options = { requireAuth: true, allowedRoles: ['admin', 'leader'] as ('admin' | 'leader')[] };

export const PUT = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const template = await ShiftPlannerService.saveTemplate(payload, plannerTemplate.parse(await req.json()));
  return NextResponse.json({ template });
}, options);

export const DELETE = apiHandler(async ({ req, payload }) => {
  if (!payload) throw unauthorized();
  const { id, branch, version } = archiveTemplate.parse(await req.json());
  await ShiftPlannerService.archive(payload, id, branch, version);
  return NextResponse.json({ success: true });
}, options);
