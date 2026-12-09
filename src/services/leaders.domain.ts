import bcrypt from "bcryptjs";
import { conflict, forbidden, notFound } from "@/lib/api-errors";
import { Leader } from "@/models/Leader";
import { User } from "@/models/User";
import { PermissionAuditLog } from "@/models/PermissionAuditLog";
import type { CreateLeaderInput, UpdateLeaderInput } from "@/lib/validations/leader.schema";
import {
  DEFAULT_LEADER_PERMISSIONS,
  type LeaderPermissionKey,
  type LeaderPermissions,
} from "@/lib/leader-permissions";

/**
 * Real site leaders are drivers promoted to role "leader" on their User
 * document (they sign in via LINE, same as drivers) — that's the account
 * TokenPayload.userId refers to for role "leader". The separate `Leader`
 * collection (email/password login) is a different, mostly-unused account
 * type, so it's only checked as a fallback.
 */
export async function resolveLeaderPermissions(userId: string): Promise<LeaderPermissions> {
  const user = await User.findById(userId).select("permissionMode permissions").lean();
  if (user) {
    if (user.permissionMode !== "custom" || !user.permissions) {
      return DEFAULT_LEADER_PERMISSIONS;
    }
    return { ...DEFAULT_LEADER_PERMISSIONS, ...user.permissions };
  }

  const leader = await Leader.findById(userId).select("permissionMode permissions").lean();
  if (!leader || leader.permissionMode !== "custom" || !leader.permissions) {
    return DEFAULT_LEADER_PERMISSIONS;
  }
  return { ...DEFAULT_LEADER_PERMISSIONS, ...leader.permissions };
}

/** Non-throwing check: true for admins always, for leaders only if granted. */
export async function hasLeaderPermission(
  actor: { userId: string; role: string },
  key: LeaderPermissionKey,
) {
  if (actor.role === "admin") return true;
  if (actor.role !== "leader") return false;
  const permissions = await resolveLeaderPermissions(actor.userId);
  return Boolean(permissions[key]);
}

/** Leaders need the specific capability; admins bypass every check. */
export async function assertLeaderPermission(
  actor: { userId: string; role: string },
  key: LeaderPermissionKey,
) {
  if (!(await hasLeaderPermission(actor, key))) {
    throw forbidden("You don't have permission to do this");
  }
}

export class LeadersService {
  static async list() {
    return Leader.find().select("email name branch role permissionMode permissions createdAt").sort({ createdAt: -1 }).lean();
  }

  static async create(input: CreateLeaderInput) {
    const existing = await Leader.findOne({ email: input.email }).lean();
    if (existing) {
      throw conflict("Email already exists");
    }

    const hashedPassword = await bcrypt.hash(input.password, 10);
    const leader = await Leader.create({
      email: input.email,
      password: hashedPassword,
      name: input.name,
      branch: input.branch ?? undefined,
      role: input.role ?? "leader",
    });

    return toLeaderResponse(leader.toObject());
  }

  static async update(actor: { userId: string; email?: string }, input: UpdateLeaderInput) {
    const leader = await Leader.findById(input.leaderId);
    if (!leader) {
      throw notFound("Leader not found");
    }

    const permissionsChanging = input.permissionMode !== undefined || input.permissions !== undefined;
    const before = {
      permissionMode: leader.permissionMode ?? "default",
      permissions: leader.permissions,
    };

    if (input.email !== undefined) leader.email = input.email;
    if (input.name !== undefined) leader.name = input.name;
    if (input.branch !== undefined) leader.branch = input.branch ?? undefined;
    if (input.role !== undefined) leader.role = input.role;
    if (input.newPassword) leader.password = await bcrypt.hash(input.newPassword, 10);
    if (input.permissionMode !== undefined) leader.permissionMode = input.permissionMode;
    if (input.permissions !== undefined) leader.permissions = input.permissions;

    await leader.save();

    if (permissionsChanging) {
      await PermissionAuditLog.create({
        leaderId: String(leader._id),
        leaderEmail: leader.email,
        changedBy: actor.userId,
        changedByEmail: actor.email,
        before,
        after: { permissionMode: leader.permissionMode ?? "default", permissions: leader.permissions },
      });
    }

    return toLeaderResponse(leader.toObject());
  }

  static async getPermissionAuditLog(leaderId: string) {
    return PermissionAuditLog.find({ leaderId }).sort({ createdAt: -1 }).limit(50).lean();
  }

  static async remove(actor: { userId: string }, leaderId: string) {
    if (actor.userId === leaderId) {
      throw forbidden("Cannot delete your own account");
    }

    const leader = await Leader.findByIdAndDelete(leaderId);
    if (!leader) {
      throw notFound("Leader not found");
    }

    await PermissionAuditLog.deleteMany({ leaderId });
  }
}

function toLeaderResponse(leader: unknown) {
  const source = leader as Record<string, unknown>;
  return {
    id: source._id,
    email: source.email,
    name: source.name,
    branch: source.branch,
    role: source.role,
    permissionMode: source.permissionMode ?? "default",
    permissions: source.permissions,
  };
}
