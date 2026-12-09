import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-utils";
import { badRequest } from "@/lib/api-errors";
import { UpdateUserDocumentsSchema } from "@/lib/validations/user.schema";
import { UsersService } from "@/services/users.domain";

export const dynamic = "force-dynamic";

export const PATCH = apiHandler(async ({ req, payload }) => {
  if (!payload) {
    throw badRequest("Missing auth payload");
  }

  const formData = await req.formData();
  const getFile = (key: string) => {
    const value = formData.get(key);
    return value instanceof File && value.size > 0 ? value : undefined;
  };

  const rawInput: Record<string, unknown> = { userId: formData.get("userId") };
  for (const key of [
    "idCardNumber",
    "idCardTitleTh",
    "idCardFirstNameTh",
    "idCardLastNameTh",
    "idCardFirstNameEn",
    "idCardLastNameEn",
    "idCardDob",
    "idCardAddress",
    "idCardIssueDate",
    "idCardExpiryDate",
    "licenseNumber",
    "licenseType",
    "licenseIssueDate",
    "licenseExpiryDate",
  ]) {
    const value = formData.get(key);
    if (typeof value === "string" && value.trim().length > 0) rawInput[key] = value;
  }

  const input = UpdateUserDocumentsSchema.parse(rawInput);

  const user = await UsersService.updateDocuments(payload, input, {
    driverLicenseImage: getFile("driverLicenseImage"),
  });

  return NextResponse.json({ success: true, user });
});
