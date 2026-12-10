import { forbidden } from "@/lib/api-errors";
import { Leader } from "@/models/Leader";
import { User } from "@/models/User";
import { PermissionAuditLog } from "@/models/PermissionAuditLog";
import {
  DEFAULT_LEADER_PERMISSIONS,
  type LeaderPermissionKey,
  type LeaderPermissions,
} from "@/lib/leader-permissions";

/**
 * Real site leaders are drivers promoted to role "leader" on their User
 * document (they sign in via LINE, same as drivers) — that's the account
 * TokenPayload.userId refers to for role "leader". The separate `Leader`
 * collection (email/password login) has zero documents in production and
 * is only checked as a fallback in case that ever changes.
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

export async function getPermissionAuditLog(leaderId: string) {
  return PermissionAuditLog.find({ leaderId }).sort({ createdAt: -1 }).limit(50).lean();
}
