import { type QueryFilter, type UpdateQuery } from "mongoose";
import { put } from "@vercel/blob";
import { badRequest, forbidden, notFound } from "@/lib/api-errors";
import { CHANNELS, EVENTS, triggerPusher } from "@/lib/pusher";
import type { TokenPayload } from "@/lib/jwt-auth";
import { assertLeaderPermission } from "@/services/leaders.domain";
import type { LeaderPermissionKey } from "@/lib/leader-permissions";
import { PermissionAuditLog } from "@/models/PermissionAuditLog";
import { LeaveRequest } from "@/models/LeaveRequest";
import { SubstituteRecord } from "@/models/SubstituteRecord";
import { User, type IUser } from "@/models/User";
import type {
  DeleteUserInput,
  UpdateUserDocumentsInput,
  UpdateUserInput,
  UserByIdInput,
  UserListQueryInput,
} from "@/lib/validations/user.schema";

type DriverDocumentFiles = {
  driverLicenseImage?: File;
};

type UserActor = Pick<TokenPayload, "userId" | "role" | "branch">;

export class UsersService {
  static async list(actor: UserActor, query: UserListQueryInput) {
    if (query.id) {
      const user = await User.findById(query.id).select(baseUserSelect()).lean();
      return user ? [user] : [];
    }

    const filter = buildUserListFilter(actor, query);
    return User.find(filter).select(baseUserSelect()).sort({ createdAt: -1 }).lean();
  }

  static async getById(_actor: UserActor, input: UserByIdInput) {
    const user = await User.findById(input.id).select(
      "lineDisplayName lineProfileImage name surname phone employeeId startDate branch status performanceTier performancePoints performanceLevel vacationDays sickDays personalDays unpaidDays lastSeen isOnline" + DRIVER_DOCUMENT_FIELDS,
    ).lean();

    if (!user) {
      throw notFound("User not found");
    }

    return user;
  }

  static async update(actor: UserActor, input: UpdateUserInput) {
    const updateData: UpdateQuery<IUser> = {};

    if (actor.role === "driver") {
      if (input.userId !== actor.userId) {
        throw forbidden("Drivers can only update their own profile");
      }

      if (
        input.status !== undefined ||
        input.role !== undefined ||
        input.branch !== undefined ||
        input.vacationDays !== undefined ||
        input.sickDays !== undefined ||
        input.personalDays !== undefined ||
        input.unpaidDays !== undefined ||
        input.performanceTier !== undefined ||
        input.employeeId !== undefined ||
        input.startDate !== undefined
      ) {
        throw forbidden("Not allowed to update these fields");
      }
    }

    if (input.name !== undefined) updateData.name = input.name;
    if (input.surname !== undefined) updateData.surname = input.surname;
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.linePublicId !== undefined) updateData.linePublicId = input.linePublicId ?? undefined;

    // Leader: ต้องเป็นคนในสาขาเดียวกัน หรือเป็นตัวเอง — fetched early so we also
    // know the target's current status, which decides whether this is an
    // onboarding action (still pending) or an edit of an active employee.
    let targetUser: { status?: string; role?: string } | null = null;
    if (actor.role === "leader") {
      targetUser = await User.findById(input.userId).select("status role").lean();
      if (!targetUser) {
        throw notFound("User not found");
      }

      // Leader ไม่สามารถแก้ไข Leader หรือ Admin คนอื่นได้
      if (targetUser.role === "leader" || targetUser.role === "admin") {
        throw forbidden("Leaders cannot modify other Leaders or Admins");
      }
    }

    if (actor.role === "leader" || actor.role === "admin") {
      const touchesEmployeeFields =
        input.employeeId !== undefined ||
        input.startDate !== undefined ||
        input.status !== undefined ||
        input.vacationDays !== undefined ||
        input.sickDays !== undefined ||
        input.personalDays !== undefined ||
        input.unpaidDays !== undefined ||
        input.performanceTier !== undefined ||
        input.branch !== undefined;

      if (touchesEmployeeFields && actor.role === "leader") {
        const permissionKey = targetUser?.status === "pending" ? "onboardEmployees" : "editEmployeeData";
        await assertLeaderPermission(actor, permissionKey);
      }

      if (input.employeeId !== undefined) updateData.employeeId = input.employeeId;
      if (input.startDate !== undefined) updateData.startDate = input.startDate;
      if (input.status !== undefined) updateData.status = input.status;
      if (input.vacationDays !== undefined) updateData.vacationDays = input.vacationDays;
      if (input.sickDays !== undefined) updateData.sickDays = input.sickDays;
      if (input.personalDays !== undefined) updateData.personalDays = input.personalDays;
      if (input.unpaidDays !== undefined) updateData.unpaidDays = input.unpaidDays;
      if (input.performanceTier !== undefined) updateData.performanceTier = input.performanceTier;
      if (input.branch !== undefined) updateData.branch = input.branch ?? undefined;
    }

    if (input.role !== undefined) {
      if (actor.role !== "admin") {
        throw forbidden("Only admins can assign roles");
      }
      if (input.userId === actor.userId) {
        throw forbidden("Cannot change your own role");
      }
      updateData.role = input.role;
    }

    const permissionsChanging = input.permissionMode !== undefined || input.permissions !== undefined;
    if (permissionsChanging && actor.role !== "admin") {
      throw forbidden("Only admins can change leader permissions");
    }

    let beforePermissions:
      | { permissionMode?: string; permissions?: Partial<Record<LeaderPermissionKey, boolean>> }
      | undefined;
    if (permissionsChanging) {
      beforePermissions = await User.findById(input.userId).select("permissionMode permissions").lean() ?? undefined;
      if (input.permissionMode !== undefined) updateData.permissionMode = input.permissionMode;
      if (input.permissions !== undefined) updateData.permissions = input.permissions;
    }

    const user = await User.findByIdAndUpdate(input.userId, updateData, { new: true }).lean();
    if (!user) {
      throw notFound("User not found");
    }

    if (permissionsChanging) {
      await PermissionAuditLog.create({
        leaderId: String(user._id),
        leaderEmail: user.lineDisplayName || user.phone || String(user._id),
        changedBy: actor.userId,
        before: { permissionMode: beforePermissions?.permissionMode ?? "default", permissions: beforePermissions?.permissions },
        after: { permissionMode: user.permissionMode ?? "default", permissions: user.permissions },
      });
    }

    if (input.status === "active") {
      await triggerPusher(CHANNELS.USERS, EVENTS.DRIVER_ACTIVATED, { userId: input.userId });
    }
    if (input.role !== undefined || input.status !== undefined) {
      // useForceLogout listens on the shared "users" channel and filters by
      // userId client-side — it was never on "user-<id>" (nobody subscribes
      // to that), and the payload needs userId for that filter to match.
      await triggerPusher(CHANNELS.USERS, EVENTS.FORCE_LOGOUT, { userId: input.userId, reason: "role_or_status_changed" });
    }
    await triggerPusher(CHANNELS.USERS, EVENTS.DRIVER_UPDATED, { userId: input.userId });

    return {
      id: user._id,
      lineUserId: user.lineUserId,
      linePublicId: user.linePublicId,
      lineDisplayName: user.lineDisplayName,
      lineProfileImage: user.lineProfileImage,
      name: user.name,
      surname: user.surname,
      phone: user.phone,
      employeeId: user.employeeId,
      startDate: user.startDate,
      status: user.status,
      vacationDays: user.vacationDays,
      sickDays: user.sickDays,
      personalDays: user.personalDays,
      unpaidDays: user.unpaidDays,
      performanceTier: user.performanceTier,
      performancePoints: user.performancePoints,
      performanceLevel: user.performanceLevel,
      branch: user.branch,
      permissionMode: user.permissionMode,
      permissions: user.permissions,
    };
  }

  static async updateDocuments(actor: UserActor, input: UpdateUserDocumentsInput, files: DriverDocumentFiles) {
    if (actor.role === "driver" && input.userId !== actor.userId) {
      throw forbidden("Drivers can only update their own documents");
    }

    const updateData: UpdateQuery<IUser> = { documentsUpdatedAt: new Date() };

    // The driver's name/surname are no longer collected by a separate form —
    // they come from the scanned ID card. Without this, name/surname stay
    // empty forever, and both leave and OT creation require them.
    if (input.idCardFirstNameTh !== undefined) updateData.name = input.idCardFirstNameTh;
    if (input.idCardLastNameTh !== undefined) updateData.surname = input.idCardLastNameTh;

    if (input.idCardNumber !== undefined) updateData.idCardNumber = input.idCardNumber;
    if (input.idCardTitleTh !== undefined) updateData.idCardTitleTh = input.idCardTitleTh;
    if (input.idCardFirstNameTh !== undefined) updateData.idCardFirstNameTh = input.idCardFirstNameTh;
    if (input.idCardLastNameTh !== undefined) updateData.idCardLastNameTh = input.idCardLastNameTh;
    if (input.idCardFirstNameEn !== undefined) updateData.idCardFirstNameEn = input.idCardFirstNameEn;
    if (input.idCardLastNameEn !== undefined) updateData.idCardLastNameEn = input.idCardLastNameEn;
    if (input.idCardDob !== undefined) updateData.idCardDob = input.idCardDob;
    if (input.idCardAddress !== undefined) updateData.idCardAddress = input.idCardAddress;
    if (input.idCardIssueDate !== undefined) updateData.idCardIssueDate = input.idCardIssueDate;
    if (input.idCardExpiryDate !== undefined) updateData.idCardExpiryDate = input.idCardExpiryDate;
    if (input.licenseNumber !== undefined) updateData.licenseNumber = input.licenseNumber;
    if (input.licenseType !== undefined) updateData.licenseType = input.licenseType;
    if (input.licenseIssueDate !== undefined) updateData.licenseIssueDate = input.licenseIssueDate;
    if (input.licenseExpiryDate !== undefined) updateData.licenseExpiryDate = input.licenseExpiryDate;

    if (files.driverLicenseImage) {
      updateData.driverLicenseImageUrl = await uploadDriverDocument(input.userId, "license", files.driverLicenseImage);
    }

    const user = await User.findByIdAndUpdate(input.userId, updateData, { new: true }).lean();
    if (!user) {
      throw notFound("User not found");
    }

    await triggerPusher(CHANNELS.USERS, EVENTS.DRIVER_UPDATED, { userId: input.userId });

    return {
      id: user._id,
      idCardImageUrl: user.idCardImageUrl,
      idCardNumber: user.idCardNumber,
      idCardTitleTh: user.idCardTitleTh,
      idCardFirstNameTh: user.idCardFirstNameTh,
      idCardLastNameTh: user.idCardLastNameTh,
      idCardFirstNameEn: user.idCardFirstNameEn,
      idCardLastNameEn: user.idCardLastNameEn,
      idCardDob: user.idCardDob,
      idCardAddress: user.idCardAddress,
      idCardIssueDate: user.idCardIssueDate,
      idCardExpiryDate: user.idCardExpiryDate,
      driverLicenseImageUrl: user.driverLicenseImageUrl,
      licenseNumber: user.licenseNumber,
      licenseType: user.licenseType,
      licenseIssueDate: user.licenseIssueDate,
      licenseExpiryDate: user.licenseExpiryDate,
      selfieImageUrl: user.selfieImageUrl,
    };
  }

  static async remove(actor: UserActor, input: DeleteUserInput) {
    const user = await User.findById(input.id).lean();
    if (!user) {
      throw notFound("User not found");
    }
    if (user.status !== "pending") {
      throw badRequest("Can only delete pending users");
    }

    // Rejecting a pending applicant is part of the onboarding workflow.
    await assertLeaderPermission(actor, "onboardEmployees");

    await SubstituteRecord.deleteMany({ userId: input.id });
    await LeaveRequest.deleteMany({ userId: input.id });
    await User.findByIdAndDelete(input.id);
    await triggerPusher(CHANNELS.USERS, EVENTS.DRIVER_DELETED, { userId: input.id });
  }
}

function buildUserListFilter(actor: UserActor, query: UserListQueryInput): QueryFilter<IUser> {
  const filter: QueryFilter<IUser> = {};
  if (query.role) filter.role = query.role;

  if (actor.role === "driver") {
    if (query.branch) {
      filter.branch = query.branch;
      filter.status = "active";
    } else {
      filter._id = actor.userId;
    }
  } else if (actor.role === "leader") {
    if (actor.branch) {
      filter.$or = [
        { branch: new RegExp(`^${escapeRegExp(actor.branch)}$`, "i") },
        { branch: { $exists: false } },
        { branch: "" },
        { branch: null },
      ];
    }
  } else if (actor.role === "admin" && query.branch && query.branch !== "all") {
    filter.$or = [
      { branch: new RegExp(`^${escapeRegExp(query.branch)}$`, "i") },
      { branch: { $exists: false } },
      { branch: "" },
      { branch: null },
    ];
  }

  if (query.status) filter.status = query.status;
  if (query.activeOnly === "true") filter.status = "active";
  return filter;
}

function baseUserSelect() {
  return "lineUserId linePublicId lineDisplayName lineProfileImage name surname phone employeeId startDate branch status role vacationDays sickDays personalDays unpaidDays performanceTier performancePoints performanceLevel lastSeen isOnline createdAt permissionMode permissions" + DRIVER_DOCUMENT_FIELDS;
}

const DRIVER_DOCUMENT_FIELDS =
  " idCardImageUrl idCardNumber idCardTitleTh idCardFirstNameTh idCardLastNameTh idCardFirstNameEn idCardLastNameEn idCardDob idCardAddress idCardIssueDate idCardExpiryDate driverLicenseImageUrl licenseNumber licenseType licenseIssueDate licenseExpiryDate selfieImageUrl documentsUpdatedAt";

async function uploadDriverDocument(userId: string, kind: "license", file: File) {
  const filename = `drivers/${userId}/${kind}-${Date.now()}-${file.name}`;
  const blob = await put(filename, file, {
    access: "private",
    addRandomSuffix: true,
    token: process.env.itl_READ_WRITE_TOKEN,
  });
  return blob.url;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
