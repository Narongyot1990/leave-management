import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-utils";
import { badRequest } from "@/lib/api-errors";
import { TasksService } from "@/services/tasks.domain";
import { TaskReviewQuerySchema, TaskScoresQuerySchema } from "@/lib/validations/task.schema";

export const GET = apiHandler(async ({ req, payload }) => {
  if (!payload) {
    throw badRequest("Missing auth payload");
  }

  const { searchParams } = new URL(req.url);
  const params = Object.fromEntries(searchParams);
  if (searchParams.has("taskId")) {
    const data = await TasksService.getAnswerReview(payload, TaskReviewQuerySchema.parse(params));
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
  }
  const query = TaskScoresQuerySchema.parse(params);
  const data = await TasksService.getScores(payload, query);
  return NextResponse.json({ success: true, data });
});
