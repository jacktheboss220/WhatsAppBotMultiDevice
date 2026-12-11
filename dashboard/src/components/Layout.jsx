import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarClock,
  HeartPulse,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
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

function NavList({ onNavigate }) {
  return (
    <nav className='flex flex-col gap-4'>
      {NAV.map((g) => (
        <div key={g.label} className='flex flex-col gap-0.5'>
          <p className='px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-widest text-muted'>
            {g.label}
          </p>
          {g.items.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-[0.85rem] font-medium transition-colors',
                  isActive
                    ? 'bg-accent/10 text-accent'
                    : 'text-soft hover:bg-s2 hover:text-ink',
                )
              }
            >
              <Icon className='size-4 shrink-0' />
              {label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Brand({ number }) {
  return (
    <div className='flex items-center gap-2.5'>
      <img
        src='/eva.jpg'
        alt='Eva'
        className='size-9 shrink-0 rounded-[10px] border border-line object-cover'
      />
      <div className='min-w-0'>
        <h1 className='text-[0.95rem] font-semibold leading-tight'>Eva Bot</h1>
        <p className='truncate text-[0.7rem] text-muted'>{number || 'Loading…'}</p>
      </div>
    </div>
  );
}

function SidebarBody({ stats, connected, wsStatus, onOpenSearch, onLogout, onNavigate }) {
  const { theme, toggle } = useTheme();
  return (
    <>
      <Brand number={stats?.botNumber} />

      <button
        onClick={onOpenSearch}
        className='mt-4 flex items-center gap-2 rounded-md border border-line bg-s2/60 px-3 py-2 text-[0.82rem] text-muted transition-colors hover:border-line-hi hover:text-soft'
      >
        <Search className='size-4' />
        Search…
        <kbd className='ml-auto rounded border border-line px-1.5 py-px font-mono text-[0.65rem]'>
          Ctrl K
        </kbd>
      </button>

      <div className='mt-5 flex-1'>
        <NavList onNavigate={onNavigate} />
      </div>

      <div className='mt-5 flex flex-col gap-2 border-t border-line pt-4'>
        <div className='flex items-center gap-2 px-1 text-[0.78rem] text-soft'>
          <span
            className={cx(
              'size-2 rounded-full',
              connected ? 'animate-glow bg-success' : 'bg-danger',
            )}
          />
          {connected ? 'Bot online' : wsStatus === 'connecting' ? 'Connecting…' : 'Bot offline'}
          <span className='ml-auto text-muted'>{stats ? fmtUptime(stats.uptime) : '—'}</span>
        </div>
        <div className='flex gap-2'>
          <Button variant='outline' size='sm' className='flex-1' onClick={toggle}>
            {theme === 'dark' ? <Sun /> : <Moon />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
          <Button variant='dangerOutline' size='sm' className='flex-1' onClick={onLogout}>
            <LogOut /> Sign out
          </Button>
        </div>
      </div>
    </>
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

  useEffect(() => {
    const load = () => getStats().then(setStats).catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => setMenu(false), [location.pathname]);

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
  const body = {
    stats,
    connected,
    wsStatus,
    onLogout: handleLogout,
    onOpenSearch: () => {
      setMenu(false);
      setPalette(true);
    },
    onNavigate: () => setMenu(false),
  };

  return (
    <div className='flex min-h-screen flex-col md:h-screen md:flex-row md:overflow-hidden'>
      {/* Desktop sidebar */}
      <aside className='hidden w-[248px] shrink-0 flex-col overflow-y-auto rounded-2xl border border-line bg-s1 p-4 shadow-lg md:m-3 md:mr-0 md:flex min-[1920px]:w-[272px]'>
        <SidebarBody {...body} />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className='sticky top-0 z-40 flex items-center justify-between border-b border-line bg-s1/90 px-3.5 py-2.5 backdrop-blur md:hidden'>
        <Brand number={stats?.botNumber} />
        <div className='flex items-center gap-1'>
          <Button variant='ghost' size='icon' onClick={() => setPalette(true)} aria-label='Search'>
            <Search />
          </Button>
          <Button variant='ghost' size='icon' onClick={() => setMenu(true)} aria-label='Open menu'>
            <Menu />
          </Button>
        </div>
      </header>
      <Dialog open={menu} onOpenChange={setMenu}>
        <SheetContent className='md:hidden'>
          <DialogTitle className='sr-only'>Menu</DialogTitle>
          <SidebarBody {...body} />
        </SheetContent>
      </Dialog>

      <CommandPalette open={palette} setOpen={setPalette} groups={NAV} onLogout={handleLogout} />

      <main className='flex-1 p-4 md:overflow-y-auto md:px-8 md:py-7 min-[1440px]:px-[52px] min-[1920px]:px-[68px] min-[2560px]:px-24'>
        {children}
      </main>
    </div>
  );
}
