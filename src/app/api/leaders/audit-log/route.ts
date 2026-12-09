import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-utils";
import { badRequest } from "@/lib/api-errors";
import { LeadersService } from "@/services/leaders.domain";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async ({ req }) => {
  const { searchParams } = new URL(req.url);
  const leaderId = searchParams.get("leaderId");
  if (!leaderId) {
    throw badRequest("leaderId is required");
  }

  const logs = await LeadersService.getPermissionAuditLog(leaderId);
  return NextResponse.json({ success: true, logs });
}, { requireAuth: true, allowedRoles: ["admin"] });
