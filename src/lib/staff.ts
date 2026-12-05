import { db } from '@/lib/db'

// Staff positions. These are separate from customer plans (Free / Pro / Ultimate / Ultra), which
// control what a customer's own account can use. Ranks run from highest to lowest.
export const STAFF_ROLES = [
  'OWNER',
  'STUDIO_LEAD',
  'DEVELOPER',
  'SUPPORT_3',
  'SUPPORT_2',
  'SUPPORT_1',
] as const
export type StaffRoleKey = (typeof STAFF_ROLES)[number]

export const STAFF_ROLE_LABELS: Record<StaffRoleKey, string> = {
  OWNER: 'Owner',
  STUDIO_LEAD: 'Studio lead',
  DEVELOPER: 'Developer',
  SUPPORT_3: 'Support level 3',
  SUPPORT_2: 'Support level 2',
  SUPPORT_1: 'Support level 1',
}

export const PERMISSIONS = [
  'members.view', // see every account and search them
  'members.manage_staff', // change staff roles (owner and studio lead only, with limits)
  'reviews.review', // review websites in the publish queue
  'tickets.manage', // read and reply to support tickets
  'trials.grant', // give out free trials and coupons
  'plans.edit', // edit subscription plans
  'logs.view', // read system and admin logs
] as const
export type Permission = (typeof PERMISSIONS)[number]

const ALL: Permission[] = [...PERMISSIONS]

export const ROLE_PERMISSIONS: Record<StaffRoleKey, Permission[]> = {
  OWNER: ALL,
  STUDIO_LEAD: ALL,
  DEVELOPER: ['members.view', 'reviews.review', 'tickets.manage', 'trials.grant', 'plans.edit', 'logs.view'],
  SUPPORT_3: ['members.view', 'reviews.review', 'tickets.manage', 'trials.grant'],
  SUPPORT_2: ['members.view', 'reviews.review', 'tickets.manage'],
  SUPPORT_1: ['members.view', 'tickets.manage'],
}

// Higher number = more senior. Used so staff can only grant roles below their own.
export const ROLE_RANK: Record<StaffRoleKey, number> = {
  OWNER: 6,
  STUDIO_LEAD: 5,
  DEVELOPER: 4,
  SUPPORT_3: 3,
  SUPPORT_2: 2,
  SUPPORT_1: 1,
}

export interface StaffContext {
  userId: string
  isStaff: boolean
  role: StaffRoleKey | null
  permissions: Permission[]
}

/** Reads the staff position from the database on every call - never trusted from the session token. */
export async function getStaffContext(userId: string): Promise<StaffContext> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true, disabled: true } })
  if (!user || !user.isAdmin || user.disabled) {
    return { userId, isStaff: false, role: null, permissions: [] }
  }
  // Legacy admins (isAdmin but no staffRole) keep the full access they had before staff roles existed.
  const role: StaffRoleKey = (user.staffRole ?? 'OWNER') as StaffRoleKey
  return { userId, isStaff: true, role, permissions: ROLE_PERMISSIONS[role] }
}

export function hasPermission(ctx: StaffContext, permission: Permission): boolean {
  return ctx.isStaff && ctx.permissions.includes(permission)
}
