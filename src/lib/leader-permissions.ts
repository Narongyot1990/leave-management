export const LEADER_PERMISSION_KEYS = [
  "onboardEmployees",
  "editEmployeeData",
  "approveLeave",
  "approveOt",
  "approveAttendanceCorrection",
  "reviewCarWash",
  "manageTasks",
  "manageSubstitute",
  "manageWorkSchedule",
] as const;

export type LeaderPermissionKey = (typeof LEADER_PERMISSION_KEYS)[number];

export type LeaderPermissions = Record<LeaderPermissionKey, boolean>;

// Matches today's behavior — every leader can do everything they already
// could, until an admin explicitly switches them to "custom" and unchecks
// something. approveAttendanceCorrection defaults to false because that one
// is admin-only today; granting it is a new capability an admin must opt a
// leader into, not a default-on preservation of existing access.
export const DEFAULT_LEADER_PERMISSIONS: LeaderPermissions = {
  onboardEmployees: true,
  editEmployeeData: true,
  approveLeave: true,
  approveOt: true,
  approveAttendanceCorrection: false,
  reviewCarWash: true,
  manageTasks: true,
  manageSubstitute: true,
  manageWorkSchedule: true,
};

// A ready-made "virtual HR" preset: can onboard/edit employee data, nothing
// else. Lets an admin set this up without a separate HR role.
export const HR_ONLY_PERMISSIONS_PRESET: LeaderPermissions = {
  onboardEmployees: true,
  editEmployeeData: true,
  approveLeave: false,
  approveOt: false,
  approveAttendanceCorrection: false,
  reviewCarWash: false,
  manageTasks: false,
  manageSubstitute: false,
  manageWorkSchedule: false,
};

/**
 * Client-side only — decides whether to show/enable a leader action button.
 * Never the real gate (the backend always re-checks), just avoids showing a
 * leader a button that will 403. Defaults to visible while session data
 * hasn't loaded yet or for non-leader roles, so it never hides anything it
 * shouldn't.
 */
export function canUseLeaderFeature(
  user: { role?: string; permissions?: Partial<LeaderPermissions> } | null | undefined,
  key: LeaderPermissionKey,
) {
  if (!user || user.role !== "leader") return true;
  return user.permissions?.[key] !== false;
}

export const LEADER_PERMISSION_GROUPS: {
  category: string;
  categoryEn: string;
  items: { key: LeaderPermissionKey; label: string; labelEn: string }[];
}[] = [
  {
    category: "รับพนักงานใหม่",
    categoryEn: "Onboarding",
    items: [
      { key: "onboardEmployees", label: "รับพนักงานใหม่ / เปิดใช้งานบัญชี", labelEn: "Onboard & activate new employees" },
      { key: "editEmployeeData", label: "แก้ไขข้อมูลพนักงานที่เปิดใช้งานแล้ว", labelEn: "Edit active employee data" },
    ],
  },
  {
    category: "อนุมัติคำขอ",
    categoryEn: "Approvals",
    items: [
      { key: "approveLeave", label: "อนุมัติ/ปฏิเสธใบลา", labelEn: "Approve/reject leave requests" },
      { key: "approveOt", label: "อนุมัติ/ปฏิเสธคำขอรายได้พิเศษ (OT)", labelEn: "Approve/reject OT/incentive requests" },
      { key: "approveAttendanceCorrection", label: "อนุมัติคำขอแก้ไขเวลาเข้า-ออกงาน", labelEn: "Approve attendance corrections" },
    ],
  },
  {
    category: "ปฏิบัติการ",
    categoryEn: "Operations",
    items: [
      { key: "reviewCarWash", label: "ตรวจสอบรายการล้างรถ", labelEn: "Review car-wash submissions" },
      { key: "manageTasks", label: "จัดการแบบทดสอบ/หลักสูตร", labelEn: "Manage tasks & training" },
      { key: "manageSubstitute", label: "จัดการคนขับสำรอง", labelEn: "Manage substitute drivers" },
      { key: "manageWorkSchedule", label: "จัดการตารางเวร", labelEn: "Manage work schedules" },
    ],
  },
];
