import {
  CalendarDays, CheckSquare, ClipboardList, Clock, FileText, Home,
  MapPin, Rss, Settings, ShieldCheck, Users,
} from 'lucide-react';

export const adminNavigation = [
  { href: '/admin/home', label: 'Home', icon: Home },
  { href: '/admin/approve', label: 'Approvals', icon: CheckSquare },
  { href: '/admin/attendance', label: 'Attendance', icon: Clock },
  { href: '/admin/shift-planner', label: 'Shift Planner', icon: CalendarDays },
  { href: '/admin/drivers', label: 'Staff', icon: Users },
  { href: '/admin/history', label: 'History', icon: ClipboardList },
  { href: '/dashboard', label: 'Calendar', icon: CalendarDays },
  { href: '/admin/car-wash', label: 'Moments', icon: Rss },
  { href: '/admin/tasks', label: 'Tasks', icon: FileText },
  { href: '/admin/branches', label: 'Branches', icon: MapPin },
  { href: '/admin/leaders', label: 'Permissions', icon: ShieldCheck },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
] as const;

export const approvalViews = [
  { href: '/admin/approve', label: 'Leave Requests' },
  { href: '/admin/approve-ot', label: 'Extra Income' },
] as const;

export const attendanceViews = [
  { href: '/admin/attendance', label: 'Timeline' },
  { href: '/admin/attendance/corrections', label: 'Time Corrections' },
] as const;

export function isAdminNavigationActive(pathname: string, href: string) {
  if (href === approvalViews[0].href) {
    return approvalViews.some(view => view.href === pathname);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
