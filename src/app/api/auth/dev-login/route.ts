import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { User } from "@/models/User";
import { AuthService } from "@/services/auth.domain";
import type { TokenPayload } from "@/lib/jwt-auth";

export const dynamic = "force-dynamic";

// Dev-only shortcut to preview the driver UI without a real LINE login.
// Never enabled in production.
export const POST = async (req: Request) => {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ success: false, error: "Not available in production" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const state = (body.state as "new" | "pending" | "active") || "new";

  await dbConnect();

  const lineUserId = `dev_${state}`;
  let user = await User.findOne({ lineUserId });

  if (!user) {
    user = await User.create({
      lineUserId,
      lineDisplayName: `Dev Driver (${state})`,
      ...(state !== "new"
        ? { name: "ทดสอบ", surname: "ระบบ", phone: "0812345678" }
        : {}),
      status: state === "active" ? "active" : "pending",
    });
  } else {
    user.name = state !== "new" ? "ทดสอบ" : undefined;
    user.surname = state !== "new" ? "ระบบ" : undefined;
    user.phone = state !== "new" ? "0812345678" : undefined;
    user.status = state === "active" ? "active" : "pending";
    await user.save();
  }

  const payload: TokenPayload = {
    userId: user._id.toString(),
    role: "driver",
    branch: user.branch || undefined,
    status: user.status,
  };

  const response = NextResponse.json({
    success: true,
    user: {
      id: String(user._id),
      lineUserId: user.lineUserId,
      lineDisplayName: user.lineDisplayName,
      lineProfileImage: user.lineProfileImage,
      phone: user.phone,
      employeeId: user.employeeId,
      status: user.status,
      name: user.name,
      surname: user.surname,
      branch: user.branch,
      role: user.role,
      vacationDays: user.vacationDays,
      sickDays: user.sickDays,
      personalDays: user.personalDays,
      unpaidDays: user.unpaidDays,
      performanceTier: user.performanceTier,
    },
  });

  AuthService.attachSessionCookies(response, payload);
  return response;
};
