'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, useCallback, useMemo, memo, useRef, createContext, useContext } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { getUserRole, ROLES, hasRole, isAdmin, hasAdminScope } from '@/lib/api';
import { getRoleLabel, getRoleColor } from '@/lib/auth';
import Image from 'next/image';
import { BackButton } from '@/components/back-button';
import { useScrollMemory, forgetScroll } from '@/lib/scroll-memory';
import { ResponsiveTables } from '@/components/responsive-tables';
import {
  Activity,
  Aperture,
  ArrowDownToLine,
  BadgeCheck,
  Bell,
  BellOff,
  Calendar,
  CalendarPlus,
  CalendarRange,
  ChartColumn,
  CheckCheck,
  ChevronLeft,
  ArrowRight,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CirclePlus,
  CircleUserRound,
  CircuitBoard,
  Clapperboard,
  Clock,
  Crosshair,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  LayoutList,
  ListFilter,
  LogOut,
  Mail,
  Megaphone,
  MonitorDot,
  MonitorPlay,
  MoonStar,
  OctagonAlert,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Radio,
  RotateCcw,
  Ban,
  ShieldAlert,
  ScrollText,
  Search,
  SendHorizontal,
  Settings2,
  Signal,
  Smartphone,
  SunMedium,
  Swords,
  Timer,
  Trash2,
  TriangleAlert,
  Trophy,
  Tv,
  Users,
  Wallet,
  X,
  Volleyball,
  Lock,
  Share,
  Pause,
  Play,
  Phone,
  LucideCornerLeftUp,
  ArrowDownWideNarrowIcon,
  ArrowBigDownIcon,
  Club,
  LucideClub,
  MemoryStick,
  Settings2Icon,
  Settings,
  ArrowRightLeft,
  Flag,
} from 'lucide-react';
import { useTheme } from '@/lib/ThemeContext';
import { getNotificationState, onNotifications, startNotificationPolling, loadMoreNotifications, markAllRead, markRead, type AppNotification, type NotificationState } from '@/lib/notifications';
import { logoutUser, UserPrefs, BASE_URL } from '@/lib/api';

const ICON_MAP: Record<string, LucideIcon> = {
  dashboard: MonitorPlay,
  matches: Swords,
  'create-match': CalendarPlus,
  advertisement: Megaphone,
  payment: Wallet,
  settings: Settings2,
  terms: ScrollText,
  logout: LogOut,
  menu1: PanelLeftClose,
  menu0: PanelLeftOpen,
  refresh: RotateCcw,
  download: ArrowDownToLine,
  sun: SunMedium,
  moon: MoonStar,
  search: Search,
  eye: Eye,
  'eye-off': EyeOff,
  person: CircleUserRound,
  mail: Mail,
  lock: KeyRound,
  phone: Smartphone,

  // FIXED
  soccer: Trophy,            // instead of Volleyball
  trophy: Trophy,
  whistle: Flag,
  chart: ChartColumn,        // instead of Signal
  analytics: ChartColumn,    // better semantic match

  'live-tv': Signal,
  schedule: Timer,
  event: CalendarRange,
  history: Clock,
  error: OctagonAlert,
  warning: TriangleAlert,
  check: CircleCheck,
  'arrow-back': ChevronLeft,
  'arrow-forward': ArrowRight,

  // ADD THESE
  calendar: Calendar,
  'chevron-right': ChevronRight,

  'add-circle': CirclePlus,
  edit: PenLine,
  delete: Trash2,
  filter: ListFilter,
  'external-link': ExternalLink,
  tv: MonitorDot,
  video: Clapperboard,
  squad: Users,
  lineup: LayoutList,
  location: Crosshair,
  camera: Aperture,
  gauge: Activity,
  encoder: CircuitBoard,
  overlay: Layers,
  output: SendHorizontal,
  shield: BadgeCheck,
  users: Users,
  system: CircuitBoard,
  share: Share,
  close: X,
  privacy: Lock,
  pause: Pause,
  play: Play,
  'arrow-down': ArrowDownToLine,
  management: Settings,
  transfer: ArrowRightLeft,
  restore: RotateCcw,   // Restore
  revoke: Ban,          // Revoke
  flag: ShieldAlert     // Flag a match for misconduct
};
const missingIcons = new Set<string>();

export const Icon = memo(function Icon({
  name,
  size = 20,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const C = ICON_MAP[name];

  if (!C && !missingIcons.has(name)) {
    missingIcons.add(name);
    console.warn(`Icon not found in ICON_MAP: "${name}"`);
  }

  const Component = C ?? OctagonAlert;

  // Destructive intent is always red — never rely on a hover colour change (touch devices have no hover).
  const intent = name === 'delete' && !/\btext-/.test(className) ? 'text-[color:var(--red)]' : '';

  return (
    <Component
      size={size}
      className={`${intent} ${className}`.trim()}
      strokeWidth={1.8}
    />
  );
});

Icon.displayName = 'Icon';

// ─── Status Badge ─────────────────────────────────────────────
export const StatusBadge = memo(function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  const isLive      = s === 'live';
  const isUpcoming  = s === 'upcoming';
  const isScheduled = s === 'scheduled' || s === 'ready';
  const isDone      = s === 'completed' || s === 'finished';

  const cls = isLive
    ? 'bg-red-500/10 text-[color:var(--red)] border-red-500/20'
    : isUpcoming
    ? 'bg-blue-500/10 text-[color:var(--blue)] border-blue-500/20'
    : isScheduled
    ? 'bg-green-500/10 text-[color:var(--green)] border-green-500/20'
    : 'bg-[color:var(--surface3)] text-[color:var(--muted)] border-[color:var(--border)]';

  const label = isLive ? 'Live'
    : isUpcoming   ? 'Upcoming'
    : isScheduled  ? (s === 'ready' ? 'Ready' : 'Scheduled')
    : isDone       ? 'Completed'
    : status || 'Offline';

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium tracking-wide ${cls}`}>
      {isLive && <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--red)] animate-[pulse-dot_1.2s_ease-in-out_infinite]" />}
      {label}
    </span>
  );
});
StatusBadge.displayName = 'StatusBadge';

// ─── Sidebar ──────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────────
// Role-scoped navigation items
// ─────────────────────────────────────────────────────────────
interface NavItem { icon: string; label: string; href: string; }

const BROADCASTER_NAV: NavItem[] = [
  { icon: 'dashboard',     label: 'Overview',         href: '/dashboard' },
  { icon: 'management',    label: 'Clubs & Leagues',   href: '/clubs/manage' },
  { icon: 'soccer',        label: 'Matches',          href: '/matches' },
  { icon: 'advertisement', label: 'My ads',           href: '/advertisement' },
  { icon: 'chart',         label: 'Revenue',          href: '/revenue' },
  { icon: 'event',         label: 'Reports',          href: '/reports' },
  { icon: 'payment',       label: 'Plans & Billing',  href: '/payment' },
  { icon: 'settings',      label: 'Settings',         href: '/settings' },
  { icon: 'terms',         label: 'Terms of service', href: '/terms' },
  { icon: 'privacy',       label: 'Privacy Policy',   href: '/privacy' },
];

const ADVERTISER_NAV: NavItem[] = [
  { icon: 'dashboard',     label: 'Overview',         href: '/dashboard' },
  { icon: 'advertisement', label: 'My ads',           href: '/advertisement' },
  { icon: 'transfer',      label: 'Bids on my ads',   href: '/advertisement/bids' },
  { icon: 'chart',         label: 'League campaigns', href: '/advertisement/league' },
  { icon: 'event',         label: 'Reports',          href: '/reports' },
  { icon: 'payment',       label: 'Ad payments',     href: '/payment' },
  { icon: 'settings',      label: 'Settings',         href: '/settings' },
  { icon: 'terms',         label: 'Terms of service', href: '/terms' },
  { icon: 'privacy',       label: 'Privacy Policy',   href: '/privacy' },
];

// Every item is tagged with the admin scope that may see it. Super admins see everything.
const ADMIN_NAV_ALL: (NavItem & { scope?: 'finance' | 'content' | 'super' })[] = [
  { icon: 'dashboard',     label: 'Overview',           href: '/admin' },
  { icon: 'person',        label: 'Admins',             href: '/admin/admins',         scope: 'super' },
  // Finance panel
  { icon: 'management',    label: 'Advertiser vetting', href: '/admin/advertisers',    scope: 'finance' },
  { icon: 'payment',       label: 'Plans & billing',    href: '/admin/plans',          scope: 'finance' },
  { icon: 'transfer',      label: 'Payments',           href: '/admin/payments',       scope: 'finance' },
  { icon: 'payment',       label: 'Payouts',            href: '/admin/payouts',        scope: 'finance' },
  { icon: 'advertisement', label: 'Advertisements',     href: '/admin/advertisements', scope: 'finance' },
  { icon: 'chart',         label: 'Bids & refunds',     href: '/admin/bids',           scope: 'finance' },
  { icon: 'revoke',        label: 'Restrictions',       href: '/admin/restrictions',   scope: 'finance' },
  // Content panel
  { icon: 'soccer',        label: 'Matches',            href: '/admin/matches',        scope: 'content' },
  { icon: 'trophy',        label: 'Leagues',            href: '/admin/leagues',        scope: 'content' },
  { icon: 'shield',        label: 'Clubs',              href: '/admin/clubs',          scope: 'content' },
  { icon: 'person',        label: 'Players',            href: '/admin/players',        scope: 'content' },
  { icon: 'whistle',       label: 'Referees',           href: '/admin/referees',       scope: 'content' },
  // Shared
  { icon: 'person',        label: 'Users',              href: '/admin/users' },
  { icon: 'chart',         label: 'Analytics',          href: '/admin/analytics' },
  { icon: 'event',         label: 'Reports',            href: '/reports' },
  { icon: 'encoder',       label: 'System',             href: '/admin/system',         scope: 'super' },
  { icon: 'settings',      label: 'Settings',           href: '/settings' },
];

function adminNavFor(): NavItem[] {
  return ADMIN_NAV_ALL.filter(i => {
    if (!i.scope) return true;
    if (i.scope === 'super') return hasRole(ROLES.SUPERADMIN);
    return hasAdminScope(i.scope);
  });
}

function navItemsForRole(role: string | null): NavItem[] {
  if (isAdmin())                 return adminNavFor();
  if (role === ROLES.ADVERTISER) return ADVERTISER_NAV;
  return BROADCASTER_NAV;
}

// ── Role badge ─────────────────────────────────────────────────
function RoleBadge({ role }: { role: string | null }) {
  const label = getRoleLabel(role);
  const color = getRoleColor(role);
  return (
    <span
      className="inline-flex items-center px-[7px] py-px rounded-full text-[9px] font-bold uppercase tracking-[.06em] border"
      style={{ color, borderColor: color + '44', background: color + '14' }}
    >
      {label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// Sidebar — role-aware
// ─────────────────────────────────────────────────────────────

export const Sidebar = memo(function Sidebar({ 
  userName, 
  onDownload, 
  downloading = false, 
  collapsed = false 
}: {
  userName: string; 
  onDownload: () => void; 
  downloading?: boolean; 
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  
  const role = getUserRole();
  const navItems = navItemsForRole(role);
  const initial = userName?.[0]?.toUpperCase() || 'G';
  const w = collapsed ? 72 : 256;

  const handleLogout = useCallback(async() => { 
    UserPrefs.clear(); 
    router.push('/'); 
    await logoutUser();
  }, [router]);

  // Improved active link check
  const isActive = (href: string) => {
    if (href === '/' || href === '/dashboard' || href === '/admin') {
      return pathname === href;
    }
    return pathname === href || pathname?.startsWith(href + '/');
  };

  const isAnyDownloading = downloading;

  return (
    <motion.aside
      className="flex flex-col h-dvh sticky top-0 overflow-hidden shrink-0 bg-[color:var(--sidebar-bg)] border-r border-[color:var(--border)]"
      initial={false}
      animate={{ width: w }}
      transition={{ type: 'spring', stiffness: 320, damping: 34 }}
    >
      {/* Brand */}
      <div className={`flex items-center gap-3 py-5 shrink-0 ${collapsed ? 'justify-center px-0' : 'px-5'}`}>
        <div className="flex items-center justify-center rounded-lg shrink-0 w-[34px] h-[34px] bg-gradient-to-br from-blue-600 to-green-600">
          <img src={'/ic_launcher.png'} alt=''/>
        </div>
        {!collapsed && (
          <div>
            <div className="text-[color:var(--sidebar-text)] font-semibold text-base tracking-tight">DimbaCast</div>
            <div className="text-[color:var(--sidebar-text-sub)] text-[11px] mt-px">Broadcast Studio</div>
          </div>
        )}
      </div>

      {/* User badge */}
      <div className={`mx-3 mb-4 flex items-center gap-3 rounded-lg shrink-0 bg-[color:var(--sidebar-badge-bg)] border border-[color:var(--sidebar-badge-border)] ${collapsed ? 'justify-center py-2 px-0' : 'px-3 py-2.5'}`}>
        <div className="flex items-center justify-center rounded-lg font-semibold text-white shrink-0 w-8 h-8 bg-gradient-to-br from-orange-400 to-pink-500 text-[13px]">
          {initial}
        </div>
        {!collapsed && (
          <div className="overflow-hidden min-w-0 flex flex-col gap-1">
            <div className="truncate text-sm font-medium text-[color:var(--sidebar-text)]">{userName}</div>
            <RoleBadge role={role} />
          </div>
        )}
      </div>

      {/* Nav label */}
      {!collapsed && (
        <div className="px-5 pb-2 text-[11px] font-medium tracking-[.06em] uppercase shrink-0 text-[color:var(--sidebar-nav-label)]">
          Navigation
        </div>
      )}

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {navItems.map(item => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => forgetScroll(item.href)}   // a sidebar click opens the section from the top
              title={collapsed ? item.label : undefined}
              className={`flex items-center rounded-lg my-px transition-all duration-150 no-underline text-[13px]
                ${collapsed ? 'justify-center py-[11px] px-0' : 'gap-2.5 px-3 py-2'}
                ${active
                  ? 'font-medium text-[color:var(--sidebar-item-active-color)] bg-[color:var(--sidebar-item-active-bg)]'
                  : 'font-normal text-[color:var(--sidebar-item-color)] hover:bg-[color:var(--sidebar-item-active-bg)]/50 hover:text-[color:var(--sidebar-item-active-color)]'
                }`}
            >
              <span className="grid place-items-center shrink-0"><Icon name={item.icon} size={17} /></span>
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className={`shrink-0 border-t border-[color:var(--sidebar-divider)] ${collapsed ? 'px-2 py-2.5' : 'px-3 py-2.5'}`}>
        {role === ROLES.BROADCASTER && (
          <div className="mb-1">
            {/* One universal app file: it installs on both 32-bit and 64-bit phones, so there is nothing to choose. */}
            <button
              onClick={onDownload}
              disabled={isAnyDownloading}
              title={collapsed ? 'Download app' : undefined}
              className="w-full flex items-center justify-center gap-2 rounded-lg text-white font-medium text-[13px] cursor-pointer border-none transition-all h-9 bg-[color:var(--green)] hover:opacity-90 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isAnyDownloading ? <span className="spinner" /> : <Icon name="download" size={15} />}
              {!collapsed && (isAnyDownloading ? 'Downloading...' : 'Download app')}
            </button>
          </div>
        )}
        
        {/* Logout Button */}
        <button
          onClick={handleLogout}
          title={collapsed ? 'Log out' : undefined}
          className={`w-full flex items-center rounded-lg border-none bg-transparent cursor-pointer text-[13px] font-normal transition-all h-9 text-[color:var(--sidebar-text-muted)] hover:text-[color:var(--sidebar-text)] ${collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'}`}
        >
          <Icon name="logout" size={16} />
          {!collapsed && 'Log out'}
        </button>
      </div>
    </motion.aside>
  );
});

Sidebar.displayName = 'Sidebar';
// ─── Notifications ────────────────────────────────────────────
function timeAgo(ts: number) {
  const d = Date.now() - ts;
  if (d < 60000) return 'just now';
  if (d < 3600000) return `${Math.floor(d / 60000)}m ago`;
  if (d < 86400000) return `${Math.floor(d / 3600000)}h ago`;
  return `${Math.floor(d / 86400000)}d ago`;
}

const NCFG: Record<AppNotification['type'], { color: string; bg: string; border: string }> = {
  live:    { color: 'var(--red)',   bg: 'rgba(192,41,29,.08)',  border: 'rgba(192,41,29,.18)' },
  match:   { color: 'var(--blue)',  bg: 'rgba(26,95,212,.08)',  border: 'rgba(26,95,212,.18)' },
  alert:   { color: 'var(--gold)',  bg: 'rgba(143,101,0,.08)',  border: 'rgba(143,101,0,.18)' },
  info:    { color: 'var(--muted)', bg: 'rgba(86,104,128,.08)', border: 'rgba(86,104,128,.18)' },
  success: { color: 'var(--green)', bg: 'rgba(10,143,82,.08)',  border: 'rgba(10,143,82,.18)' },
};

export const NotificationBell = memo(function NotificationBell() {
  const router = useRouter();
  const [ns, setNs]     = useState<NotificationState>(getNotificationState());
  const [open, setOpen]   = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const notes = ns.items;
  // One background loop (every 5 s) feeds the list; no websockets.
  useEffect(() => {
    setNs(getNotificationState());
    const off = onNotifications(setNs);
    const stop = startNotificationPolling();
    return () => { off(); stop(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const unread = ns.unread;
  // Tapping marks it read; if it points at something, go there and close the list.
  const open_ = (n: AppNotification) => {
    void markRead(n.id);
    if (n.href) { setOpen(false); router.push(n.href); }
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen(o => !o)}
        className={`relative grid place-items-center rounded-lg border-none cursor-pointer transition-all w-[38px] h-[38px]
          ${open ? 'text-[color:var(--green)] bg-green-500/10' : 'text-[color:var(--text)] bg-[color:var(--surface2)] hover:bg-[color:var(--surface3)]'}`}
      >
        <Bell size={18} strokeWidth={1.8} />
        {unread > 0 && (
          <span
            className="absolute top-1.5 right-1.5 flex items-center justify-center font-semibold rounded-full bg-[color:var(--red)] text-white border-2 border-[color:var(--topbar-bg)]"
            style={{ width: unread > 9 ? 16 : 12, height: 12, fontSize: 9 }}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute flex flex-col overflow-hidden rounded-xl bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-xl)] z-[999] animate-[notif-drop-in_.22s_cubic-bezier(0.32,0,0.12,1)_both]"
          style={{ top: 'calc(100% + 8px)', right: 0, width: 'min(340px, calc(100vw - 24px))', maxHeight: 460 }}
        >
          <div className="flex items-center justify-between shrink-0 px-4 py-3 border-b border-[color:var(--border)]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[color:var(--text)]">Notifications</span>
              {unread > 0 && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-500/10 text-[color:var(--red)]">
                  {unread} new
                </span>
              )}
            </div>
            <div className="flex gap-1">
              {unread > 0 && (
                <button onClick={() => markAllRead()} className="flex items-center gap-1 border-none bg-transparent cursor-pointer rounded px-2 py-1 text-[11px] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors">
                  <CheckCheck size={12} />All read
                </button>
              )}
            </div>
          </div>
          <div className="overflow-y-auto flex-1">
            {notes.length === 0 ? (
              <div className="flex flex-col items-center py-10 gap-2">
                <BellOff size={32} className="text-[color:var(--faint)]" />
                <div className="text-sm font-medium text-[color:var(--text)]">No notifications</div>
                <div className="text-xs text-[color:var(--muted)]">Match events appear here</div>
              </div>
            ) : notes.map((n, i) => {
              const c = NCFG[n.type] ?? NCFG.info;
              return (
                <div
                  key={n.id}
                  role={n.href ? 'link' : undefined}
                  tabIndex={n.href ? 0 : undefined}
                  onClick={() => open_(n)}
                  onKeyDown={n.href ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open_(n); } } : undefined}
                  className={`flex gap-3 px-4 py-3 transition-colors hover:bg-[color:var(--hover-glow)] ${n.href ? 'cursor-pointer' : 'cursor-default'}`}
                  style={{ background: n.read ? 'transparent' : `${c.color}06`, borderBottom: i < notes.length - 1 ? '1px solid var(--border)' : 'none' }}
                >
                  <div
                    className="grid place-items-center rounded-lg shrink-0 mt-0.5 w-[30px] h-[30px]"
                    style={{ background: c.bg, border: `1px solid ${c.border}` }}
                  >
                    {n.type === 'live'    && <Radio size={13} color={c.color} />}
                    {n.type === 'match'   && <Signal size={13} color={c.color} />}
                    {n.type === 'alert'   && <OctagonAlert size={13} color={c.color} />}
                    {n.type === 'info'    && <Bell size={13} color={c.color} />}
                    {n.type === 'success' && <CircleCheck size={13} color={c.color} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[13px] font-medium text-[color:var(--text)]">{n.title}</span>
                      {!n.read && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: c.color }} />}
                    </div>
                    <div className="text-xs leading-relaxed text-[color:var(--muted)]">{n.message}</div>
                    <div className="text-[11px] mt-0.5 text-[color:var(--faint)]">{timeAgo(n.timestamp)}</div>
                  </div>
                  {n.href && <ChevronRight size={14} className="self-center shrink-0 text-[color:var(--faint)]" />}
                </div>
              );
            })}
            {ns.hasMore && (
              <button
                onClick={() => { void loadMoreNotifications(); }}
                disabled={ns.loadingMore}
                className="w-full border-none bg-transparent cursor-pointer py-3 text-[12px] font-medium text-[color:var(--blue)] hover:bg-[color:var(--hover-glow)] disabled:opacity-60"
              >
                {ns.loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
NotificationBell.displayName = 'NotificationBell';

// ─── TopBar ───────────────────────────────────────────────────
export const TopBar = memo(function TopBar({ userName, isDark, isNight = false, isLight = false, onToggleTheme, onRefresh, title = 'Dashboard', onMenuToggle, menuOpen }: {
  userName: string; isDark: boolean; isNight?: boolean; isLight?: boolean;
  onToggleTheme: () => void; onRefresh?: () => void | Promise<unknown>; title?: string; onMenuToggle?: () => void; menuOpen?: boolean;
}) {
  const initial = userName?.[0]?.toUpperCase() || 'G';
  const [refreshing, setRefreshing] = useState(false);
  return (
    <div className="no-print flex items-center gap-2 sm:gap-3 sticky top-0 z-40 shrink-0 backdrop-blur-lg h-[60px] px-3 sm:px-5 bg-[color:var(--topbar-bg)] border-b border-[color:var(--border)] text-[color:var(--text)]">
      {onMenuToggle && (
        <button
          onClick={onMenuToggle}
          className="grid place-items-center rounded-lg border-none cursor-pointer transition-colors shrink-0 tap w-10 h-10 sm:w-[34px] sm:h-[34px] text-[color:var(--muted)] bg-[color:var(--surface2)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)]"
        >
          <Icon name={menuOpen ? 'menu1' : 'menu0'} size={18} />
        </button>
      )}
      <div className="min-w-0">
        <div className="hidden sm:block text-[11px] font-normal text-[color:var(--muted)] tracking-[.02em]">
          {isNight ? 'Night control room' : isLight ? 'Day mode' : 'Dark studio mode'}
        </div>
        <div className="font-semibold leading-tight text-[16px] tracking-[-0.03em] text-[color:var(--text)] truncate max-w-[34vw] sm:text-[22px] sm:max-w-none">{title}</div>
      </div>
      <div className="flex-1" />
      <button
        onClick={onToggleTheme}
        className="flex items-center gap-1.5 rounded-lg border cursor-pointer text-[13px] font-normal shrink-0 transition-all tap h-10 sm:h-9 px-3 border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)] hover:border-[color:var(--green)]/40 hover:text-[color:var(--green)]"
      >
        <Icon name={isLight ? 'sun' : 'moon'} size={15} />
        <span className="hidden sm:inline">{isNight ? 'Night' : isLight ? 'Day' : 'Dark'}</span>
      </button>
      {onRefresh && (
        <button
          onClick={() => { const r = onRefresh() as unknown; if (r && typeof (r as Promise<unknown>).then === 'function') { setRefreshing(true); (r as Promise<unknown>).then(() => setRefreshing(false), () => setRefreshing(false)); } }}
          disabled={refreshing}
          aria-busy={refreshing || undefined}
          aria-label="Refresh"
          className="grid place-items-center rounded-lg border-none cursor-pointer shrink-0 tap w-10 h-10 sm:w-[34px] sm:h-[34px] text-[color:var(--muted)] bg-[color:var(--surface2)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)] transition-colors"
        >
          {refreshing ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={17} />}
        </button>
      )}
      <NotificationBell />
      <div className="grid place-items-center rounded-lg font-semibold text-white text-[13px] shrink-0 w-9 h-9 sm:w-[34px] sm:h-[34px] bg-gradient-to-br from-blue-500 to-pink-500">
        {initial}
      </div>
    </div>
  );
});
TopBar.displayName = 'TopBar';

// ─── StatCard ─────────────────────────────────────────────────
export const StatCard = memo(function StatCard({ label, count, color, iconName, insight, unit }: {
  label: string; count: number; color: string; iconName: string; isDark?: boolean;
  /** Short, meaningful context under the number — e.g. "2 kick off today". */
  insight?: string;
  /** Eyebrow tag in the corner — defaults to nothing rather than a hardcoded lie. */
  unit?: string;
}) {
  return (
    <div className="stat-card-gradient flex flex-col gap-3 rounded-xl p-4 sm:p-6 sm:gap-5">
      <div className="flex items-center justify-between">
        <div className="grid place-items-center rounded-xl w-11 h-11 sm:w-[52px] sm:h-[52px]"
          style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
          <Icon name={iconName} size={22} />
        </div>
        {unit && (
          <span className="text-[10px] font-semibold text-[color:var(--muted)] uppercase tracking-wide">{unit}</span>
        )}
      </div>
      <div>
        <div className="font-semibold leading-none text-[30px] tracking-[-0.04em] text-[color:var(--text)] font-mono sm:text-[42px]">{count}</div>
        <div className="text-[13px] mt-1.5 font-medium text-[color:var(--text2)]">{label}</div>
        {insight && (
          <div className="text-[11px] mt-1 font-normal text-[color:var(--muted)] leading-snug">{insight}</div>
        )}
      </div>
    </div>
  );
});
StatCard.displayName = 'StatCard';

// ─── MatchCard ────────────────────────────────────────────────
export const MatchCard = memo(function MatchCard({ match, onClick }: { match: any; isDark?: boolean; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className="group flex flex-col gap-3 rounded-lg p-4 cursor-pointer transition-all border border-[color:var(--border)] bg-[color:var(--card-bg)] hover:border-green-500/30 hover:shadow-sm"
    >
      <div className="flex justify-between items-start">
        <div>
          <div className="text-[11px] font-medium text-[color:var(--muted)] tracking-wide mb-0.5 uppercase">{match.id||""}</div>
          <div className="text-[11px] text-[color:var(--faint)]">{match.date} · {match.time}</div>
        </div>
        <StatusBadge status={match.status} />
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 text-right">
          <div className="text-[13px] font-medium text-[color:var(--text)] leading-tight truncate sm:text-[14px]">{match.homeTeam?.name ?? match.home_club?.name ?? '—'}</div>
          <div className="text-[11px] text-[color:var(--faint)] mt-0.5">Home</div>
        </div>
        <div className="text-center min-w-[52px] px-1">
          <div className="font-semibold text-[20px] tracking-tight text-[color:var(--text)] font-mono leading-none">
            {match.homeTeam?.goals ?? 0}–{match.awayTeam?.goals ?? 0}
          </div>
        </div>
        <div className="flex-1">
          <div className="text-[13px] font-medium text-[color:var(--text)] leading-tight truncate sm:text-[14px]">{match.awayTeam?.name ?? match.away_club?.name ?? '—'}</div>
          <div className="text-[11px] text-[color:var(--faint)] mt-0.5">Away</div>
        </div>
      </div>
      <div className="flex gap-3 items-center flex-wrap">
        <span className="flex items-center gap-1 text-[11px] text-[color:var(--faint)]"><Icon name="location" size={11} />{match.stadium || '—'}</span>
        <span className="flex items-center gap-1 text-[11px] text-[color:var(--faint)]"><Icon name="eye" size={11} />{match.viewers ?? 0}</span>
        <span className="flex items-center gap-1 text-[11px] text-[color:var(--faint)]"><Icon name="camera" size={11} />{match.camera ?? 0} cams</span>
      </div>
    </div>
  );
});
MatchCard.displayName = 'MatchCard';

// ─── Shimmer skeletons ────────────────────────────────────────
const SH = 'animate-shimmer bg-[length:200%_100%] bg-gradient-to-r from-black/[0.04] via-black/[0.08] to-black/[0.04] rounded shrink-0';

export function MatchCardSkeleton() {
  return (
    <div className="rounded-lg p-4 flex flex-col gap-3 border border-[color:var(--border)] bg-[color:var(--card-bg)]">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1.5"><div className={`${SH} h-2.5 w-20`} /><div className={`${SH} h-2.5 w-28`} /></div>
        <div className={`${SH} h-5 w-14 rounded`} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 flex flex-col items-end gap-1.5"><div className={`${SH} h-3 w-3/4`} /><div className={`${SH} h-2.5 w-1/2`} /></div>
        <div className={`${SH} h-6 w-10 rounded`} />
        <div className="flex-1 flex flex-col gap-1.5"><div className={`${SH} h-3 w-3/4`} /><div className={`${SH} h-2.5 w-1/2`} /></div>
      </div>
      <div className="flex gap-4"><div className={`${SH} h-2.5 w-24`} /><div className={`${SH} h-2.5 w-16`} /><div className={`${SH} h-2.5 w-12`} /></div>
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-xl p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 stat-card-gradient">
      <div className="flex items-center justify-between"><div className={`${SH} h-11 w-11 sm:h-[52px] sm:w-[52px] rounded-xl`} /><div className={`${SH} h-4 w-14`} /></div>
      <div className="flex flex-col gap-2 mt-1"><div className={`${SH} h-9 w-1/2 rounded`} /><div className={`${SH} h-3 w-[65%]`} /></div>
    </div>
  );
}

export function TableRowSkeleton() {
  return (
    <div className="rounded-lg px-4 py-3.5 flex items-center justify-between gap-4 border border-[color:var(--border)] bg-[color:var(--card-bg)]">
      <div className="flex flex-col gap-1.5 flex-1"><div className={`${SH} h-3 w-2/5`} /><div className={`${SH} h-2.5 w-[28%]`} /></div>
      <div className="flex items-center gap-2"><div className={`${SH} h-5 w-12 rounded`} /><div className={`${SH} h-7 w-7 rounded-lg`} /><div className={`${SH} h-7 w-7 rounded-lg`} /></div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-5 pb-10">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.45fr)_minmax(260px,.75fr)]">
        <div className="rounded-lg p-5 flex flex-col gap-3 border border-[color:var(--border)] bg-[color:var(--card-bg)]">
          <div className={`${SH} h-2.5 w-[35%]`} /><div className={`${SH} h-9 w-[60%] rounded`} />
          <div className="grid grid-cols-3 gap-2 mt-2">{[0, 1, 2].map(i => <div key={i} className="rounded-lg p-3 flex flex-col gap-2 border border-[color:var(--border)] bg-[color:var(--card-bg)]"><div className={`${SH} h-2 w-[55%]`} /><div className={`${SH} h-4 w-[38%]`} /></div>)}</div>
        </div>
        <div className="rounded-lg p-4 flex flex-col gap-3 border border-[color:var(--border)] bg-[color:var(--card-bg)]"><MatchCardSkeleton /></div>
      </div>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <StatCardSkeleton key={i} />)}</div>
    </div>
  );
}

export function MatchesListSkeleton({ count = 6 }: { count?: number }) {
  return <div className="flex flex-col gap-2">{Array.from({ length: count }).map((_, i) => <TableRowSkeleton key={i} />)}</div>;
}

export function LineupSkeleton() {
  return (
    <div className="w-full p-5 pb-10 flex flex-col gap-4">
      <div className="rounded-lg p-4 flex items-center justify-between gap-4 flex-wrap border border-[color:var(--border)] bg-[color:var(--card-bg)]">
        <div className="flex flex-col gap-2"><div className={`${SH} h-2.5 w-24`} /><div className={`${SH} h-6 w-44`} /></div>
        <div className="flex gap-2"><div className={`${SH} h-9 w-20 rounded-lg`} /><div className={`${SH} h-9 w-28 rounded-lg`} /></div>
      </div>
      <div className="flex gap-2"><div className={`${SH} h-10 flex-1 rounded-lg`} /><div className={`${SH} h-10 flex-1 rounded-lg`} /></div>
      <div className="flex gap-2 flex-wrap">{[60, 52, 72, 60, 52, 56, 60].map((w, i) => <div key={i} className={`${SH} h-7 rounded-lg`} style={{ width: w }} />)}</div>
      <div className="grid gap-4 lineup-layout-grid" style={{ gridTemplateColumns: '1fr 320px' }}>
        <div className="flex flex-col gap-3"><div className={`${SH} w-full rounded-lg`} style={{ aspectRatio: '3/2' }} /></div>
        <div className="flex flex-col gap-3 rounded-lg p-3 border border-[color:var(--border)] bg-[color:var(--card-bg)]">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5 p-2 rounded-lg border border-[color:var(--border)]">
              <div className={`${SH} w-7 h-7 rounded-full shrink-0`} />
              <div className="flex flex-col gap-1.5 flex-1"><div className={`${SH} h-2.5 w-3/4`} /><div className={`${SH} h-2 w-1/2`} /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── EmptyState ───────────────────────────────────────────────
export const EmptyState = memo(function EmptyState({ icon, title, subtitle, action }: {
  icon: string; title: string; subtitle?: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="flex flex-col items-center py-12 gap-3 text-center">
      <div className="text-[color:var(--faint)]"><Icon name={icon} size={40} /></div>
      <div className="text-sm font-medium text-[color:var(--text)]">{title}</div>
      {subtitle && <div className="text-xs font-normal text-[color:var(--muted)]">{subtitle}</div>}
      {action && (
        <a href={action.href}
          className="mt-1 inline-flex items-center gap-1.5 px-4 h-8 rounded-lg bg-[color:var(--green)] text-white text-[12px] font-semibold no-underline hover:opacity-90 transition-opacity">
          {action.label}
        </a>
      )}
    </div>
  );
});
EmptyState.displayName = 'EmptyState';

export const SectionHeader = memo(function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h2 className="text-[15px] font-medium text-[color:var(--text)] tracking-tight">{title}</h2>
      {subtitle && <p className="text-xs mt-0.5 font-normal text-[color:var(--muted)]">{subtitle}</p>}
    </div>
  );
});
SectionHeader.displayName = 'SectionHeader';

// ─── Auth components ──────────────────────────────────────────
export function AuthShell({ children, maxWidth = 480, variant = 'login' }: { children: React.ReactNode; maxWidth?: number; variant?: 'login' | 'register' }) {
  const isReg = variant === 'register';
  const slides = isReg ? [
    { icon: 'soccer',        kicker: 'Workspace setup',   title: 'Create your club control room.', body: 'Set up fixtures, squads, lineups, sponsor campaigns, and live operations.' },
    { icon: 'lineup',        kicker: 'Tactical graphics', title: 'Prepare match visuals before kickoff.', body: 'Build formations, assign captains, prepare substitutes for broadcast.' },
    { icon: 'advertisement', kicker: 'Sponsor ready',     title: 'Bring advertisers into match day.', body: 'Manage placements, validate durations, and inject ads into the live pipeline.' },
  ] : [
    { icon: 'live-tv', kicker: 'Live match control', title: 'Access the broadcast control room.', body: 'Monitor stream status, manage match assets, and keep every operation ready.' },
    { icon: 'camera',  kicker: 'Video pipeline',    title: 'Camera to output, fully visible.',  body: 'Track camera, encoder, overlay, ad injector, and output readiness.' },
    { icon: 'gauge',   kicker: 'Stream health',     title: 'See what matters instantly.',       body: 'Bitrate, FPS, latency, and connection state in broadcast-style panels.' },
  ];

  return (
    <main className="grid w-screen h-screen overflow-hidden bg-[color:var(--app-bg)] text-[color:var(--text)]"
      style={{ gridTemplateColumns: 'minmax(420px,520px) minmax(0,1fr)' }}>
      <section
        className="flex items-center justify-center overflow-y-auto overflow-x-hidden h-screen border-r border-[color:var(--border)] bg-[color:var(--surface)]"
        style={{ padding: 'clamp(24px,4vw,52px)' }}
      >
        <div style={{ width: '100%', maxWidth }}>
          <Link href="/" className="inline-flex items-center gap-3 mb-8 no-underline text-[color:var(--text)]">
            <span className="grid place-items-center rounded-lg w-10 h-10 shrink-0 bg-gradient-to-br from-blue-600 to-green-600">
              <Icon name="live-tv" size={20} className="text-white" />
            </span>
            <span>
              <strong className="block text-[17px] font-semibold tracking-tight text-[color:var(--text)]">DimbaCast</strong>
              <small className="block text-[11px] font-normal text-[color:var(--muted)] mt-px">Sports Broadcast OS</small>
            </span>
          </Link>
          {children}
        </div>
      </section>

      <aside className="relative overflow-hidden h-screen bg-[#0F1724]">
        <div className="absolute inset-0 pointer-events-none"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px)', backgroundSize: '48px 48px' }} />
        <div className="absolute rounded-full pointer-events-none"
          style={{ width: 480, height: 480, right: -140, top: -110, background: 'radial-gradient(circle,rgba(10,143,82,.22),transparent 60%)' }} />
        <div className="absolute rounded-full pointer-events-none"
          style={{ width: 560, height: 560, left: -200, bottom: -200, background: 'radial-gradient(circle,rgba(26,95,212,.16),transparent 62%)' }} />
        <div className="relative z-10 h-full flex flex-col justify-between" style={{ padding: 'clamp(28px,5vw,56px)' }}>
          <div className="inline-flex items-center gap-2 rounded-full w-max px-3 py-2 border border-red-500/30 bg-red-500/10 text-red-300 text-[11px] font-medium tracking-[.06em] uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-[pulse-dot_1.4s_ease-in-out_infinite]" />
            <strong>{isReg ? 'New workspace' : 'System ready'}</strong>
            <em className="text-white/40 not-italic">Broadcast-grade match ops</em>
          </div>

          <div className="w-full overflow-hidden my-auto" style={{ ['--slide-count' as any]: slides.length }}>
            <div className="flex" style={{ width: `calc(${slides.length}*100%)`, animation: 'elite-auth-slide 15s infinite ease-in-out' }}>
              {slides.map((s, i) => (
                <article key={i} style={{ width: `calc(100%/${slides.length})`, flexShrink: 0, paddingRight: 48 }}>
                  <div className="grid place-items-center rounded-xl mb-5 w-[52px] h-[52px] border border-green-500/25 bg-green-500/10 text-green-400">
                    <Icon name={s.icon} size={26} />
                  </div>
                  <p className="mb-3 text-[11px] font-medium tracking-[.08em] uppercase text-white/40">{s.kicker}</p>
                  <h2 className="font-semibold leading-[.92] text-[#EEF2FA] tracking-[-0.04em]"
                    style={{ maxWidth: 520, margin: 0, fontSize: 'clamp(40px,6vw,68px)' }}>{s.title}</h2>
                  <span className="block mt-4 leading-relaxed text-[15px] text-[rgba(200,215,235,.72)]"
                    style={{ maxWidth: 520 }}>{s.body}</span>
                </article>
              ))}
            </div>
          </div>

          <div className="rounded-xl p-4 border border-white/10 bg-white/[0.04]">
            <div className="flex justify-between items-center mb-3 text-[11px] font-medium tracking-[.06em] uppercase text-white/40">
              <span>Control room</span>
              <b className="text-green-400">{isReg ? 'Setup' : 'Online'}</b>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {[['camera', 'Camera'], ['encoder', 'Encoder'], ['overlay', 'Overlay'], ['advertisement', 'Ads'], ['output', 'Output']].map(([icon, label], idx) => (
                <div key={label} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#EEF2FA]">
                  <Icon name={icon} size={14} /><span>{label}</span>
                  {idx < 4 && <span className="inline-block h-px w-4 bg-white/20" />}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              {[['1080p', 'Output'], ['60fps', 'Target'], ['Low', 'Latency']].map(([val, lbl]) => (
                <div key={lbl} className="rounded-lg p-2.5 border border-white/10 bg-white/[0.04]">
                  <strong className="block text-[22px] font-semibold leading-none text-green-400 font-mono">{val}</strong>
                  <span className="block mt-1.5 text-[10px] font-medium tracking-[.06em] uppercase text-white/35">{lbl}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}

export function AuthHeader({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <div className="grid place-items-center rounded-xl mb-4 w-11 h-11 border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--green)]">
        <Icon name={icon} size={22} />
      </div>
      <p className="mb-2 text-[11px] font-medium tracking-[.06em] uppercase text-[color:var(--muted)]">
        {title.toLowerCase().includes('create') ? 'Start broadcast workspace' : 'Secure control room access'}
      </p>
      <h1 className="font-semibold leading-none text-[color:var(--text)] tracking-[-0.035em]"
        style={{ fontSize: 'clamp(32px,5vw,46px)' }}>
        {title}<span className="text-[color:var(--green)]">.</span>
      </h1>
      {subtitle && <span className="block mt-3 text-sm leading-relaxed text-[color:var(--muted)]">{subtitle}</span>}
    </div>
  );
}

export function AuthNotice({ type, message }: { type: 'error' | 'success' | 'info'; message: string }) {
  const cls = type === 'error'
    ? 'text-[color:var(--red)] bg-red-500/[0.06] border-red-500/25'
    : type === 'success'
    ? 'text-[color:var(--green)] bg-green-500/[0.06] border-green-500/[0.22]'
    : 'text-[color:var(--blue)] bg-blue-500/[0.05] border-blue-500/[0.22]';
  return (
    <div className={`flex items-start gap-2 mb-4 rounded-lg text-[13px] font-medium leading-snug px-3 py-2.5 border ${cls}`}>
      <Icon name={type === 'error' ? 'error' : type === 'success' ? 'check' : 'shield'} size={16} />
      <span>{message}</span>
    </div>
  );
}

export function InputField({ label, type = 'text', value, onChange, error, icon, rightSlot, placeholder }: {
  label: string; type?: string; value: string; onChange: (v: string) => void; error?: string; icon: string; rightSlot?: React.ReactNode; placeholder?: string;
}) {
  return (
    <div className="mb-3">
      <label className="block mb-1.5 text-xs font-medium text-[color:var(--muted)] tracking-[.03em] ml-0.5">{label}</label>
      <div className={`relative flex items-center rounded-lg transition-all min-h-[48px] border bg-[color:var(--field-bg)] ${error ? 'border-red-500/50 focus-within:border-red-500/70' : 'border-[color:var(--border)] focus-within:border-[color:var(--green)]/60'}`}>
        <span className="absolute left-3 top-1/2 -translate-y-1/2 grid place-items-center text-[color:var(--faint)]">
          <Icon name={icon} size={16} />
        </span>
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={e => onChange(e.target.value)}
          className="w-full border-0 outline-none bg-transparent text-[15px] font-normal text-[color:var(--text)] h-[48px] pl-[42px] pr-11 placeholder:text-[color:var(--faint)]"
        />
        {rightSlot && <span className="absolute right-3 top-1/2 -translate-y-1/2 grid place-items-center">{rightSlot}</span>}
      </div>
      {error && <p className="mt-1 text-xs font-medium text-[color:var(--red)] ml-0.5">{error}</p>}
    </div>
  );
}

export function PasswordStrength({ password }: { password: string }) {
  const checks = [password.length >= 8, /[A-Z]/.test(password), /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)];
  const score = checks.filter(Boolean).length;
  const label = score <= 2 ? 'Weak' : score <= 4 ? 'Medium' : 'Strong';
  const color = score <= 2 ? 'var(--red)' : score <= 4 ? 'var(--gold)' : 'var(--green)';
  return (
    <div className="mb-3 -mt-0.5">
      <div className="flex justify-between items-center mb-1.5 text-[11px] font-medium text-[color:var(--muted)]">
        <span>Password strength</span>
        <b style={{ color }}>{password ? label : 'Required'}</b>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {[0, 1, 2, 3, 4].map(i => (
          <span key={i} className="block h-[3px] rounded-full transition-colors" style={{ background: i < score ? color : 'var(--border)' }} />
        ))}
      </div>
    </div>
  );
}

export function RoleSelector({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const roles = [
    { key: 'broadcaster', label: 'Broadcaster', icon: 'camera',        desc: 'Create matches, squads, Manage streams and overlays' },
    { key: 'advertiser',  label: 'Advertiser',  icon: 'advertisement', desc: 'Run sponsor campaigns' },
  ];
  return (
    <div className="mb-3">
      <label className="block mb-1.5 text-xs font-medium text-[color:var(--muted)] tracking-[.03em] ml-0.5">Workspace context</label>
      <div className="grid grid-cols-3 gap-2">
        {roles.map(r => (
          <button key={r.key} type="button" onClick={() => onChange(r.key)}
            className={`text-left rounded-lg p-3 cursor-pointer transition-all border min-h-[80px]
              ${value === r.key
                ? 'border-green-500/50 bg-green-500/[0.07]'
                : 'border-[color:var(--border)] bg-[color:var(--surface2)] hover:border-green-500/25'}`}
          >
            <span className={value === r.key ? 'text-[color:var(--green)]' : 'text-[color:var(--muted)]'}>
              <Icon name={r.icon} size={16} />
            </span>
            <span className="block mt-2 text-xs font-medium text-[color:var(--text)]">{r.label}</span>
            <small className="block mt-1 text-[10px] leading-snug text-[color:var(--muted)]">{r.desc}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

export function PrimaryButton({ label, loading, onClick, disabled, fullWidth = false, loadingLabel }: {
  label: string; loading?: boolean; onClick?: () => void; disabled?: boolean; fullWidth?: boolean; loadingLabel?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      type="button"
      className={`flex items-center justify-center gap-2 rounded-lg border-none cursor-pointer font-medium text-sm text-white transition-all min-h-[44px] px-5 bg-[color:var(--green)] disabled:opacity-50 hover:opacity-90 ${fullWidth ? 'w-full' : 'min-w-[160px]'}`}
    >
      {loading && <span className="spinner" />}
      {loading ? (loadingLabel || 'Processing…') : label}
    </button>
  );
}

// ─── PageShell ────────────────────────────────────────────────
/** Where "Back" goes when the page was opened directly and there's no history. */
function backFallback(pathname: string | null): string {
  if (!pathname) return '/dashboard';
  if (pathname.startsWith('/admin')) return '/admin';
  if (pathname.startsWith('/matches')) return '/matches';
  if (pathname.startsWith('/advertisement')) return '/advertisement';
  if (pathname.startsWith('/clubs') || pathname.startsWith('/leagues') || pathname.startsWith('/players')) return '/clubs/manage';
  return '/dashboard';
}

// ─────────────────────────────────────────────────────────────
// App frame — the sidebar and top bar live in the ROOT layout, so they are built once and stay
// mounted while you move between pages. A page only swaps what is inside <main>.
// ─────────────────────────────────────────────────────────────
type FrameMeta = { title: string; back?: boolean };
// useLayoutEffect warns during server rendering; on the server there is nothing to lay out, so fall back to useEffect.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const FrameContext = createContext<{ setMeta: (m: FrameMeta) => void } | null>(null);

/** Pages without the app chrome: the welcome page and sign-in / sign-up. */
// Pages that stand alone, with no sidebar or top bar (sign-in flow and the landing page).
const NO_CHROME = new Set(['/', '/login', '/register', '/verify-email']);

/** The scrolling content area. Keyed by pathname, so each page gets its own and scroll memory works per page. */
function ScrollMain({ pathname, showBack, children }: { pathname: string; showBack: boolean; children: React.ReactNode }) {
  const mainRef = useScrollMemory(pathname);
  return (
    <main ref={mainRef} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain w-full" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {showBack && (
        <div className="fluid-pad no-print" style={{ paddingTop: 12, paddingBottom: 0 }}>
          <BackButton fallback={backFallback(pathname)} />
        </div>
      )}
      <ResponsiveTables />
      {children}
    </main>
  );
}

function Chrome({ title, back, children }: { title: string; back?: boolean; children: React.ReactNode }) {
  const { isDark, isNight, isLight, toggle } = useTheme();
  const pathname = usePathname() ?? '';
  // A page the sidebar links to needs no back button; every other page gets the same one, in the same place.
  const sidebarHrefs = new Set<string>([...BROADCASTER_NAV, ...ADVERTISER_NAV, ...ADMIN_NAV_ALL].map(i => i.href));
  const showBack = back ?? !sidebarHrefs.has(pathname);

  const [downloading, setDownloading] = useState(false);
  const [collapsed, setCollapsed]     = useState(false);
  const [isMobile, setIsMobile]       = useState(false);
  const [mobileOpen, setMobileOpen]   = useState(false);
  const [userName, setUserName]       = useState('Guest');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setUserName(UserPrefs.get()?.name ?? 'Guest');
    const check = () => {
      const mob = window.innerWidth < 768;
      setIsMobile(mob);
      if (mob) { setCollapsed(true); setMobileOpen(false); }
    };
    check();
    const saved = window.localStorage.getItem('dimbacast-sidebar-collapsed');
    if (saved !== null && window.innerWidth >= 768) setCollapsed(saved === 'true');
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // On a phone the drawer closes by itself once you have picked a page.
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const toggleCollapsed = useCallback(() => {
    if (isMobile) { setMobileOpen(p => !p); }
    else { setCollapsed(p => { const n = !p; window.localStorage.setItem('dimbacast-sidebar-collapsed', String(n)); return n; }); }
  }, [isMobile]);

  // One universal APK for 32-bit and 64-bit phones.
  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const fileName = 'DimbaCast.apk';
      const res = await fetch(`${BASE_URL}/download/${fileName}`);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);   // Safari/Firefox need it in the DOM before the click
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
    } finally {
      setDownloading(false);
    }
  }, []);

  return (
    <div className="app-shell grid h-dvh w-full overflow-hidden bg-[color:var(--app-bg)]"
      style={{ gridTemplateColumns: 'auto minmax(0,1fr)', paddingTop: 'env(safe-area-inset-top)' }}>
      {isMobile && mobileOpen && (
        <div onClick={() => setMobileOpen(false)} className="fixed inset-0 z-[49] bg-black/50 backdrop-blur-sm" />
      )}
      <div style={isMobile ? { position: 'fixed', top: 0, left: 0, height: '100vh', zIndex: 50, transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)', transition: 'transform .25s cubic-bezier(0.32,0,0.12,1)' } : {}}>
        <Sidebar userName={userName} onDownload={handleDownload} downloading={downloading} collapsed={isMobile ? false : collapsed} />
      </div>
      <div className="app-workspace flex h-dvh min-w-0 flex-col overflow-hidden" style={isMobile ? { gridColumn: '1/-1' } : {}}>
        <TopBar userName={userName} isDark={isDark} isNight={isNight} isLight={isLight} onToggleTheme={toggle} title={title} onMenuToggle={toggleCollapsed} menuOpen={isMobile ? mobileOpen : !collapsed} />
        <ScrollMain key={pathname} pathname={pathname} showBack={showBack}>{children}</ScrollMain>
      </div>
    </div>
  );
}

/** Mounted once in the root layout. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const [meta, setMetaState] = useState<FrameMeta>({ title: '' });
  const setMeta = useCallback((m: FrameMeta) => {
    setMetaState(prev => (prev.title === m.title && prev.back === m.back ? prev : m));
  }, []);
  const ctx = useMemo(() => ({ setMeta }), [setMeta]);

  if (NO_CHROME.has(pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname)) return <>{children}</>;
  return (
    <FrameContext.Provider value={ctx}>
      <Chrome title={meta.title} back={meta.back}>{children}</Chrome>
    </FrameContext.Provider>
  );
}

/**
 * What a page wraps itself in. Inside the root frame it only tells the top bar its title (and whether to show Back);
 * the sidebar and top bar are not rebuilt. Outside a frame (error pages) it draws the whole chrome itself.
 */
export function PageShell({ children, title, back }: { children: React.ReactNode; title: string; back?: boolean }) {
  const frame = useContext(FrameContext);
  useIsoLayoutEffect(() => { frame?.setMeta({ title, back }); }, [frame, title, back]);
  if (frame) return <>{children}</>;
  return <Chrome title={title} back={back}>{children}</Chrome>;
}

// ─── Btn ──────────────────────────────────────────────────────
export type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export type BtnSize = 'sm' | 'md' | 'lg';

/** Shared look for Btn and LinkBtn. Green buttons always carry white text. */
export function btnClass(variant: BtnVariant = 'primary', size: BtnSize = 'md', fullWidth = false, extra = '') {
  const sizeClass = size === 'sm'
    ? 'h-11 sm:h-[30px] px-3 sm:px-2.5 text-xs'          // 44px on a phone (a thumb), compact from tablet up
    : size === 'lg'
    ? 'h-[46px] px-5 text-[15px]'
    : 'h-11 sm:h-9 px-3.5 text-[13px]';

  const variantClass = {
    primary:   'bg-[color:var(--green)] text-white border-none hover:opacity-90',
    secondary: 'bg-[color:var(--surface2)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--green)]/30',
    ghost:     'bg-transparent text-[color:var(--muted)] border border-[color:var(--border)] hover:text-[color:var(--text)]',
    danger:    'bg-red-500/[0.08] text-[color:var(--red)] border border-red-500/25 hover:bg-red-500/15',
    outline:   'bg-transparent text-[color:var(--green)] border border-green-500/45 hover:bg-green-500/[0.07]',
  }[variant];

  return `inline-flex items-center justify-center gap-2 cursor-pointer transition-all rounded-lg font-medium shrink-0 disabled:opacity-55 disabled:cursor-not-allowed no-underline ${sizeClass} ${variantClass} ${fullWidth ? 'w-full' : ''} ${extra}`;
}

/**
 * Button. If `onClick` returns a promise the button shows a spinner (and ignores further clicks)
 * until it settles, so every async action gets feedback without per-page loading state.
 */
export const Btn = memo(function Btn({
  children, onClick, variant = 'primary', size = 'md',
  disabled, loading, type = 'button', fullWidth, icon, className = '',
}: {
  children?: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  variant?: BtnVariant;
  size?: BtnSize;
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit' | 'reset';
  fullWidth?: boolean;
  icon?: React.ReactNode;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const handle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const result = onClick?.(e) as unknown;
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      setPending(true);
      (result as Promise<unknown>).then(
        () => { if (mounted.current) setPending(false); },
        () => { if (mounted.current) setPending(false); },
      );
    }
  };

  const busy = !!loading || pending;

  return (
    <button
      type={type}
      onClick={onClick ? handle : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={btnClass(variant, size, fullWidth, className)}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
});

/** A link that looks like a button and shows a spinner while the next page loads. */
export function LinkBtn({
  href, children, variant = 'primary', size = 'md', fullWidth, icon, className = '',
}: {
  href: string; children?: React.ReactNode; variant?: BtnVariant; size?: BtnSize;
  fullWidth?: boolean; icon?: React.ReactNode; className?: string;
}) {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  useEffect(() => { setPending(false); }, [pathname]);

  return (
    <Link
      href={href}
      aria-busy={pending || undefined}
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;   // opening in a new tab
        if (href.split('?')[0] !== pathname) setPending(true);
        else e.preventDefault();
      }}
      className={btnClass(variant, size, fullWidth, `${className} ${pending ? 'pointer-events-none opacity-80' : ''}`)}
    >
      {pending ? <span className="spinner" aria-hidden="true" /> : icon}
      {children}
    </Link>
  );
}

Btn.displayName = 'Btn';

// ─── SectionCard ──────────────────────────────────────────────
export const SectionCard = memo(function SectionCard({
  children, title, subtitle, action, className = '', noPad = false,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
  noPad?: boolean;
}) {
  return (
    <div className={`rounded-lg overflow-hidden broadcast-card ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 border-b border-[color:var(--border)]">
          <div>
            {title && <div className="text-[14px] font-medium text-[color:var(--text)] tracking-tight">{title}</div>}
            {subtitle && <div className="text-xs font-normal mt-0.5 text-[color:var(--muted)]">{subtitle}</div>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={noPad ? undefined : 'p-4'}>
        {children}
      </div>
    </div>
  );
});
SectionCard.displayName = 'SectionCard';

// ─── AppShell alias ───────────────────────────────────────────
export { PageShell as AppShell };
