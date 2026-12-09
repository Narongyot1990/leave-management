import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-utils";
import { badRequest } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const DRIVER_LICENSE_PROMPT = `You are a Thai driver's license (ใบอนุญาตขับรถยนต์) OCR specialist. Extract every field available on this card:

1. licenseNumber - the license number (ฉบับที่ / No.)
2. licenseType - the card prints a category as "ประเภท 1", "ประเภท 2", "ประเภท 3" or "ประเภท 4" (sometimes shown as "Type 1".."Type 4"). Return exactly "T1", "T2", "T3" or "T4" matching that printed number. If no such category number is visible, return null. Do not guess from the license title/name.
3. licenseIssueDate - date of issue (วันอนุญาต / Issue Date)
4. licenseExpiryDate - date of expiry (วันสิ้นอายุ / Expiry Date)
5. idCardTitleTh - Thai title of the license holder (เช่น นาย, นาง, นางสาว), if printed
6. idCardFirstNameTh - Thai first name of the license holder
7. idCardLastNameTh - Thai last name of the license holder
8. idCardFirstNameEn - English first name of the license holder
9. idCardLastNameEn - English last name of the license holder
10. idCardDob - date of birth, if present on this card
11. idCardAddress - address, if printed on this card
12. idCardNumber - the holder's 13-digit national ID number, digits only (no dashes/spaces), if printed on this card

DATE RULES (applies to licenseIssueDate, licenseExpiryDate, idCardDob):
- Always return dates as "DD/MM/YYYY" with the YEAR CONVERTED TO THE GREGORIAN (AD) CALENDAR.
- Thai cards print the year in the Buddhist Era (พ.ศ.), which is 543 years ahead of Gregorian (AD) — subtract 543 from the printed year before returning it. Example: a card showing "9 กุมภาพันธ์ 2535" is 9 February 1992, so return "09/02/1992", NOT "09/02/2535".
- If the printed year already looks Gregorian (e.g. an English "Issue Date" line already in AD), use it as-is.
- Zero-pad day and month to 2 digits.

RULES:
- If a field is not visible/legible, return null for it. Do not guess.

Response format (JSON only, no other text):
{
  "licenseNumber": "string or null",
  "licenseType": "T1" | "T2" | "T3" | "T4" | null,
  "licenseIssueDate": "string or null",
  "licenseExpiryDate": "string or null",
  "idCardTitleTh": "string or null",
  "idCardFirstNameTh": "string or null",
  "idCardLastNameTh": "string or null",
  "idCardFirstNameEn": "string or null",
  "idCardLastNameEn": "string or null",
  "idCardDob": "string or null",
  "idCardAddress": "string or null",
  "idCardNumber": "string or null"
}`;

function cleanValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// Converts the model's "DD/MM/YYYY" output to the ISO "YYYY-MM-DD" shape
// <input type="date"> expects. Anything that doesn't match is dropped
// rather than guessed.
function cleanDate(value: unknown): string | null {
  const cleaned = cleanValue(value);
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

export const POST = apiHandler(async ({ req }) => {
  const body = await req.json();
  const { image } = body as { image?: string };

  if (!image) {
    throw badRequest("image is required");
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ success: false, error: "Gemini API key not configured" }, { status: 500 });
  }

  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
  const base64Image = image.replace(/^data:image\/\w+;base64,/, "");

  let text: string;
  try {
    const result = await model.generateContent([
      DRIVER_LICENSE_PROMPT,
      { inlineData: { data: base64Image, mimeType: "image/jpeg" } },
    ]);
    text = result.response.text();
  } catch (err) {
    console.error("Gemini document scan failed:", err);
    return NextResponse.json({ success: false, error: "Could not read the document" });
  }
  const jsonMatch = text.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    return NextResponse.json({ success: false, error: "Could not read the document", rawResponse: text });
  }

  const parsed = JSON.parse(jsonMatch[0]);

  let licenseType = cleanValue(parsed.licenseType);
  licenseType = licenseType && /^T[1-4]$/.test(licenseType.toUpperCase()) ? licenseType.toUpperCase() : null;

  let idCardNumber = cleanValue(parsed.idCardNumber);
  if (idCardNumber) {
    const digitsOnly = idCardNumber.replace(/\D/g, "");
    idCardNumber = /^\d{13}$/.test(digitsOnly) ? digitsOnly : null;
  }

  return NextResponse.json({
    success: true,
    fields: {
      licenseNumber: cleanValue(parsed.licenseNumber),
      licenseType,
      licenseIssueDate: cleanDate(parsed.licenseIssueDate),
      licenseExpiryDate: cleanDate(parsed.licenseExpiryDate),
      idCardTitleTh: cleanValue(parsed.idCardTitleTh),
      idCardFirstNameTh: cleanValue(parsed.idCardFirstNameTh),
      idCardLastNameTh: cleanValue(parsed.idCardLastNameTh),
      idCardFirstNameEn: cleanValue(parsed.idCardFirstNameEn),
      idCardLastNameEn: cleanValue(parsed.idCardLastNameEn),
      idCardDob: cleanDate(parsed.idCardDob),
      idCardAddress: cleanValue(parsed.idCardAddress),
      idCardNumber,
    },
  });
}, { requireAuth: true, allowedRoles: ["driver", "leader", "admin"] });
