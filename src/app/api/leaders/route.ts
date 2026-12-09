import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-utils";
import { badRequest } from "@/lib/api-errors";
import { CreateLeaderSchema, UpdateLeaderSchema } from "@/lib/validations/leader.schema";
import { LeadersService } from "@/services/leaders.domain";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async () => {
  const leaders = await LeadersService.list();
  return NextResponse.json({ success: true, leaders });
}, { requireAuth: true, allowedRoles: ["admin"] });

export const POST = apiHandler(async ({ req }) => {
  const body = await req.json();
  const input = CreateLeaderSchema.parse(body);
  const leader = await LeadersService.create(input);
  return NextResponse.json({ success: true, leader });
}, { requireAuth: true, allowedRoles: ["admin"] });

export const PATCH = apiHandler(async ({ req, payload }) => {
  const body = await req.json();
  const input = UpdateLeaderSchema.parse(body);
  const leader = await LeadersService.update(
    { userId: payload!.userId, email: payload!.email },
    input,
  );
  return NextResponse.json({ success: true, leader });
}, { requireAuth: true, allowedRoles: ["admin"] });

export const DELETE = apiHandler(async ({ req, payload }) => {
  const { searchParams } = new URL(req.url);
  const leaderId = searchParams.get("leaderId");
  if (!leaderId) {
    throw badRequest("leaderId is required");
  }

  await LeadersService.remove({ userId: payload!.userId }, leaderId);
  return NextResponse.json({ success: true });
}, { requireAuth: true, allowedRoles: ["admin"] });
