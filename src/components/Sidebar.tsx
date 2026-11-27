import React from 'react';
import {
  LayoutDashboard,
  Layers,
  BookOpen,
  Upload,
  MessageSquarePlus,
  Flame,
  FlaskConical,
  Calendar,
  Compass,
  Bell,
  ShieldCheck,
  HardDrive,
  BarChart3,
  Settings,
  Download,
  Calculator,
  CalendarDays,
  LogOut,
  X,
  GraduationCap,
} from 'lucide-react';
import type { NavRoute, UserProfile, UserRole } from '../types/campus';
import { formatRoleLabel } from '../lib/campusLogic';
import { UserAvatar } from './UserAvatar';

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  profile: UserProfile;
  devUiPreviewRole: UserRole | null;
  collegeCode: string;
  unreadNotificationsCount: number;
  pendingModerationCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onExportJson: () => void;
  onLogout: () => void;
}

interface NavGroup {
  label: string;
  items: {
    route: NavRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[];
}

export function Sidebar({
  activeRoute,
  onNavigate,
  profile,
  devUiPreviewRole,
  collegeCode,
  unreadNotificationsCount,
  pendingModerationCount,
  mobileOpen,
  onCloseMobile,
  onExportJson,
  onLogout,
}: SidebarProps) {
  const navGroups: NavGroup[] = [
    {
      label: 'Workspace',
      items: [
        { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { route: 'academics', label: 'Academic Structure', icon: Layers },
        { route: 'gpa-planner', label: 'GPA Planner', icon: Calculator },
        { route: 'timetable', label: 'Weekly Timetable', icon: CalendarDays },
      ],
    },
    {
      label: 'Academic Hub',
      items: [
        { route: 'hub', label: 'Resource Hub', icon: BookOpen },
        { route: 'upload', label: 'Upload Resource', icon: Upload },
        { route: 'requests', label: 'Peer Requests', icon: MessageSquarePlus },
        { route: 'exam-survival', label: 'Exam Survival', icon: Flame },
        { route: 'lab-viva', label: 'Lab Viva Bank', icon: FlaskConical },
      ],
    },
    {
      label: 'Campus Life',
      items: [
        { route: 'events', label: 'Campus Events', icon: Calendar },
        { route: 'opportunities', label: 'Opportunities', icon: Compass },
        {
          route: 'notifications',
          label: 'Notifications',
          icon: Bell,
          count: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
        },
      ],
    },
    {
      label: 'Governance',
      items: [
        {
          route: 'admin-moderation',
          label: 'Moderation Queue',
          icon: ShieldCheck,
          count: pendingModerationCount > 0 ? pendingModerationCount : undefined,
        },
        { route: 'admin-drive', label: 'Drive Sync', icon: HardDrive },
        { route: 'admin-analytics', label: 'Analytics & Taxonomy', icon: BarChart3 },
      ],
    },
  ];

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 text-slate-900">
      {/* Brand header */}
      <div className="flex h-14 lg:h-16 items-center justify-between px-4 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          aria-label="Go to Campus Companion Dashboard"
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-700 text-white shrink-0">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold tracking-tight text-slate-900 leading-tight truncate">
              Campus Companion
            </div>
            <div className="font-mono text-[11px] text-slate-500 leading-tight truncate">
              {collegeCode} · Bengaluru
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav aria-label="Primary campus navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.route;
                return (
                  <li key={item.route}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.route)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                        isActive
                          ? 'bg-blue-50 text-blue-800'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            isActive ? 'text-blue-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Profile & Utility Footer */}
      <div className="border-t border-slate-200 p-3 shrink-0 space-y-2.5 bg-slate-50/70">
        <button
          type="button"
          onClick={() => handleSelect('settings')}
          aria-label="Open Profile, Density, and Role Settings"
          className={`w-full flex items-center gap-2.5 rounded-md p-2 text-left transition-colors ${
            activeRoute === 'settings'
              ? 'bg-blue-50 text-blue-900'
              : 'hover:bg-slate-100 text-slate-900'
          }`}
        >
          <UserAvatar src={profile.avatarUrl} name={profile.name} size="md" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900 truncate leading-tight">
              {profile.name}
            </div>
            <div className="font-mono text-[11px] text-slate-500 truncate tabular-nums">
              {profile.usn} · {formatRoleLabel(profile.role)}
            </div>
            {devUiPreviewRole && (
              <div className="text-[10px] font-medium text-amber-700 truncate">
                UI Preview: {formatRoleLabel(devUiPreviewRole)}
              </div>
            )}
          </div>
          <Settings className="h-4 w-4 text-slate-400 shrink-0" />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExportJson}
            aria-label="Export workspace JSON"
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[34px]"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Export
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out of Campus Companion"
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 whitespace-nowrap shrink-0 min-h-[34px]"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-500" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile campus navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
