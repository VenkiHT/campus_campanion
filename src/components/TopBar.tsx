import React from 'react';
import { Menu, Search, Upload, CalendarPlus } from 'lucide-react';
import type { NavRoute, UserRole } from '../types/campus';
import { canCreateEvents, formatRoleLabel } from '../lib/campusLogic';

interface TopBarProps {
  activeRoute: NavRoute;
  collegeCode: string;
  userRole: UserRole;
  devUiPreviewRole: UserRole | null;
  onOpenMobileNav: () => void;
  onOpenHorizon: () => void;
  onPrimaryAction: () => void;
}

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Dashboard',
  academics: 'Academic Structure',
  'gpa-planner': 'GPA Projection & Simulator',
  timetable: 'Weekly Timetable',
  hub: 'Academic Resource Hub',
  upload: 'Upload Resource',
  requests: 'Peer Resource Requests',
  'exam-survival': 'Exam Survival Mode',
  'lab-viva': 'Lab Viva Bank',
  events: 'Campus Events',
  opportunities: 'Opportunities',
  notifications: 'Notifications',
  'admin-moderation': 'Moderation Queue',
  'admin-drive': 'Drive Sync Administration',
  'admin-analytics': 'Analytics & Taxonomy',
  settings: 'Profile & Access Settings',
};

export function TopBar({
  activeRoute,
  collegeCode,
  userRole,
  devUiPreviewRole,
  onOpenMobileNav,
  onOpenHorizon,
  onPrimaryAction,
}: TopBarProps) {
  const isEventContext = activeRoute === 'events' && canCreateEvents(userRole);
  const title = ROUTE_TITLES[activeRoute];

  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3">
      {/* Left: mobile drawer toggle + breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 text-sm min-w-0 truncate">
          <span className="hidden sm:inline font-mono text-xs text-slate-500 shrink-0">
            {collegeCode}
          </span>
          <span className="hidden sm:inline text-slate-300 shrink-0">/</span>
          <span className="font-display font-semibold text-slate-900 truncate">
            {title}
          </span>
          <span className="hidden md:inline text-slate-300 mx-1 shrink-0">·</span>
          <span className="hidden md:inline text-xs font-medium text-slate-500 shrink-0">
            {formatRoleLabel(userRole)}
          </span>
          {devUiPreviewRole && (
            <span className="hidden lg:inline text-xs font-medium text-amber-700 shrink-0">
              · UI Preview: {formatRoleLabel(devUiPreviewRole)}
            </span>
          )}
        </div>
      </div>

      {/* Right: Horizon grounded lookup + single primary contextual action */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenHorizon}
          aria-label="Open Horizon campus lookup"
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 h-10 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="h-4 w-4 text-slate-500 shrink-0" />
          <span className="hidden sm:inline">Horizon Lookup</span>
        </button>

        <button
          type="button"
          onClick={onPrimaryAction}
          aria-label={isEventContext ? 'Create campus event' : 'Upload academic resource'}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 px-3.5 h-10 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          {isEventContext ? (
            <>
              <CalendarPlus className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Create Event</span>
              <span className="sm:hidden">New</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Upload Resource</span>
              <span className="sm:hidden">Upload</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
