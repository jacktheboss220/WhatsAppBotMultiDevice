import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarClock,
  Check,
  CheckCheck,
  Clock,
  HeartPulse,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  ScrollText,
  Search,
  Send,
  Settings,
  Sun,
  Terminal,
  Users,
  UsersRound,
} from 'lucide-react';
import { useAuth, useToast } from '../App.jsx';
import { getStats, logout, fmtUptime } from '../lib/api.js';
import { reconnectWs } from '../hooks/wsClient.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import { useTheme } from '../lib/theme.jsx';
import { Dialog, DialogTitle, SheetContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import CommandPalette from './CommandPalette.jsx';
import { cx } from './ui.jsx';

export const NAV = [
  {
    label: 'Overview',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: '/analytics', icon: BarChart3, label: 'Analytics' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/commands', icon: Terminal, label: 'Commands' },
      { to: '/groups', icon: UsersRound, label: 'Groups' },
      { to: '/members', icon: Users, label: 'Members' },
    ],
  },
  {
    label: 'Messaging',
    items: [
      { to: '/dm', icon: Send, label: 'Message' },
      { to: '/scheduled', icon: CalendarClock, label: 'Scheduled' },
      { to: '/stickers', icon: Image, label: 'Stickers' },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/logs', icon: ScrollText, label: 'Logs' },
      { to: '/health', icon: HeartPulse, label: 'Bot Health' },
      { to: '/settings', icon: Settings, label: 'Settings' },
    ],
  },
];

const ROW = 'flex h-9 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap rounded-md px-2.5 text-sm font-medium transition-colors';

function NavList({ expanded, onNavigate }) {
  return (
    <nav className='flex flex-col'>
      {NAV.map((g, i) => (
        <div key={g.label} className='flex flex-col gap-0.5'>
          {expanded ? (
            <p className='px-2.5 pb-1 pt-4 text-xs font-medium text-muted'>{g.label}</p>
          ) : (
            i > 0 && <div className='mx-2 my-2 h-px bg-line' />
          )}
          {g.items.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onNavigate}
              title={label}
              className={({ isActive }) =>
                cx(
                  ROW,
                  isActive ? 'bg-accent text-accent-fg' : 'text-soft hover:bg-s2 hover:text-ink',
                )
              }
            >
              <Icon className='size-4 shrink-0' />
              <span className={cx(!expanded && 'sr-only')}>{label}</span>
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Avatar() {
  return (
    <img
      src='/eva.jpg'
      alt='Eva'
      className='size-9 shrink-0 rounded-lg border border-line-hi object-cover'
    />
  );
}

// Theme and sign out: the same block in the rail and in the mobile drawer.
function RailFooter({ expanded, onLogout }) {
  const { theme, toggle } = useTheme();
  const hide = !expanded && 'sr-only';
  return (
    <div className='flex flex-col gap-0.5 border-t border-line pt-2'>
      <button onClick={toggle} className={cx(ROW, 'text-soft hover:bg-s2 hover:text-ink')} title='Toggle theme'>
        {theme === 'dark' ? <Sun className='size-4 shrink-0' /> : <Moon className='size-4 shrink-0' />}
        <span className={cx(hide)}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
      </button>
      <button onClick={onLogout} title='Sign out' className={cx(ROW, 'text-soft hover:bg-danger/10 hover:text-danger')}>
        <LogOut className='size-4 shrink-0' />
        <span className={cx(hide)}>Sign out</span>
      </button>
    </div>
  );
}

// Connection state, shown the way WhatsApp shows delivery: two ticks = connected, one = connecting, clock = offline.
function Status({ connected, wsStatus, uptime }) {
  const [Tick, tone, text] = connected
    ? [CheckCheck, 'text-success', 'Online']
    : wsStatus === 'connecting'
      ? [Check, 'text-muted', 'Connecting…']
      : [Clock, 'text-danger', 'Offline'];
  return (
    <div className='flex items-center gap-2 rounded-md border border-line py-1 pl-2.5 pr-3 text-[0.82rem]'>
      <Tick className={cx('size-4 shrink-0', tone)} aria-hidden />
      <span className={connected ? 'font-medium text-ink' : tone}>{text}</span>
      {connected && uptime != null && (
        <span className='hidden text-muted sm:inline'>up {fmtUptime(uptime)}</span>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { setAuth } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const wsStatus = useWebSocket();
  const [stats, setStats] = useState(null);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [open, setOpen] = useState(() => localStorage.getItem('eva-sidebar') !== 'closed');
  const toggleSidebar = () => {
    localStorage.setItem('eva-sidebar', open ? 'closed' : 'open');
    setOpen(!open);
  };

  useEffect(() => {
    const load = () => getStats().then(setStats).catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
    const item = NAV.flatMap((g) => g.items).find((i) => i.to === location.pathname);
    document.title = item ? `${item.label} · Eva` : 'Eva — Admin';
  }, [location.pathname]);

  async function handleLogout() {
    try {
      await logout();
      setAuth(false);
      reconnectWs();
      navigate('/login');
    } catch {
      toast('Logout failed', false);
    }
  }

  const connected = wsStatus === 'connected';
  const page = (
    <>
        <header className='sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-md md:px-8 min-[1920px]:px-16'>
          <Button
            variant='ghost'
            size='icon'
            className='md:hidden'
            onClick={() => setMenu(true)}
            aria-label='Open menu'
          >
            <Menu />
          </Button>
          <Button
            variant='ghost'
            size='icon'
            className='hidden md:inline-flex'
            onClick={toggleSidebar}
            aria-label='Toggle sidebar'
            aria-expanded={open}
          >
            <PanelLeft />
          </Button>
          <button
            onClick={() => setPalette(true)}
            className='flex h-9 w-full max-w-sm items-center gap-2.5 rounded-md border border-line px-3 text-[0.85rem] text-muted transition-colors hover:border-line-hi hover:text-soft'
          >
            <Search className='size-4' />
            <span className='truncate'>Search<span className='hidden sm:inline'> pages and actions</span></span>
            <kbd className='ml-auto hidden rounded-md bg-s2 px-1.5 py-0.5 font-mono text-[0.68rem] sm:block'>
              Ctrl K
            </kbd>
          </button>
          <div className='ml-auto'>
            <Status connected={connected} wsStatus={wsStatus} uptime={stats?.uptime} />
          </div>
        </header>
        <main className='mx-auto w-full max-w-[1480px] px-4 pb-12 pt-6 md:px-8 min-[1920px]:px-16'>
          {children}
        </main>
    </>
  );

  return (
    <div className='min-h-screen'>
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-s1 p-2 transition-[width] duration-200 md:flex',
          open ? 'w-60' : 'w-[52px]',
        )}
      >
        <div className='flex h-10 items-center gap-3 overflow-hidden'>
          <Avatar />
          <div className={cx('min-w-0', !open && 'sr-only')}>
            <p className='font-semibold leading-tight'>Eva</p>
            <p className='truncate font-mono text-[0.68rem] text-muted'>{stats?.botNumber || ''}</p>
          </div>
        </div>
        <div className='my-2 flex-1 overflow-y-auto overflow-x-hidden'>
          <NavList expanded={open} />
        </div>
        <RailFooter expanded={open} onLogout={handleLogout} />
      </aside>

      <Dialog open={menu} onOpenChange={setMenu}>
        <SheetContent className='md:hidden'>
          <DialogTitle className='sr-only'>Menu</DialogTitle>
          <div className='flex items-center gap-3 pb-2'>
            <Avatar />
            <div className='min-w-0'>
              <p className='text-[1.05rem] font-semibold leading-tight'>Eva</p>
              <p className='truncate font-mono text-[0.68rem] text-muted'>{stats?.botNumber || ''}</p>
            </div>
          </div>
          <div className='flex-1'>
            <NavList expanded onNavigate={() => setMenu(false)} />
          </div>
          <RailFooter expanded onLogout={handleLogout} />
        </SheetContent>
      </Dialog>

      <CommandPalette open={palette} setOpen={setPalette} groups={NAV} onLogout={handleLogout} />

      <div className={cx('transition-[padding] duration-200', open ? 'md:pl-60' : 'md:pl-[52px]')}>{page}</div>
    </div>
  );
}
