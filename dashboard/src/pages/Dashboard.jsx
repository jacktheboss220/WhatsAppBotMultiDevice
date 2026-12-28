import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Line } from 'react-chartjs-2';
import { ArrowRight, Clock, MessageSquare, Terminal, UsersRound } from 'lucide-react';
import { getActivity, getAnalytics, getStats, getTimeseries, fmtUptime } from '../lib/api.js';
import { useWsEvent } from '../hooks/useWsEvent.js';
import { useToast } from '../App.jsx';
import { useTheme } from '../lib/theme.jsx';
import { chartTheme } from '../lib/chartTheme.js';
import { areaGradient } from '../lib/charts.js';
import '../lib/charts.js';
import { Delta, NoTrendData, Sparkline } from '../components/charts.jsx';
import { Card, ChartTitle, Code, Empty, Loading, PageHeader, cx, ProgressBar } from '../components/ui.jsx';

function Kpi({ icon: Icon, label, value, sub, spark, delta, inverted }) {
  return (
    // `dark` re-scopes the color tokens, so an inverted card stays dark in light mode.
    <Card className={cx('flex flex-col justify-between gap-3 p-5', inverted && 'dark')}>
      <div className='flex items-center justify-between'>
        <span className='text-[0.85rem] text-muted'>{label}</span>
        <span className='grid size-9 place-items-center rounded-xl bg-s2 text-soft'>
          <Icon className='size-[18px]' />
        </span>
      </div>
      <div className='flex items-end justify-between gap-3'>
        <div>
          <strong className='block text-[2rem] font-semibold leading-none tracking-tight tabular-nums'>
            {value ?? '—'}
          </strong>
          {sub && <p className='mt-1.5 text-xs text-muted'>{sub}</p>}
        </div>
        {spark ? <Sparkline values={spark} className='h-9 w-24 text-accent' /> : delta}
      </div>
    </Card>
  );
}

const MIX_TONES = ['bg-[var(--chart-1)]', 'bg-[var(--chart-2)]', 'bg-[var(--chart-3)]', 'bg-[var(--chart-4)]', 'bg-[var(--chart-5)]'];
const MIX_LABELS = ['Text', 'Image', 'Video', 'Sticker', 'PDF'];

const ACTIVITY_META = {
  command_used: { icon: '⚙️', label: 'Command', cls: 'text-accent bg-accent/10' },
  member_blocked: { icon: '🚫', label: 'Blocked', cls: 'text-danger bg-danger/10' },
  member_unblocked: { icon: '✅', label: 'Unblocked', cls: 'text-success bg-success/10' },
  broadcast_sent: { icon: '📢', label: 'Broadcast', cls: 'text-warning bg-warning/10' },
  dm_sent: { icon: '✉️', label: 'DM Sent', cls: 'text-purple bg-purple/10' },
};

function fmtAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function ActivityDetail({ kind, detail }) {
  if (kind === 'command_used')
    return (
      <span>
        <Code className='text-accent bg-transparent p-0'>{detail.cmd}</Code> by{' '}
        {detail.name || detail.from?.split('@')[0]} in {detail.group}
      </span>
    );
  if (kind === 'member_blocked' || kind === 'member_unblocked')
    return <Code className='bg-transparent p-0 text-muted'>{detail.jid}</Code>;
  if (kind === 'broadcast_sent')
    return (
      <span>
        {detail.sent}/{detail.total} sent — "{detail.preview}"
      </span>
    );
  if (kind === 'dm_sent')
    return (
      <span>
        to <Code className='bg-transparent p-0'>{detail.to}</Code>
      </span>
    );
  return <span>{JSON.stringify(detail)}</span>;
}

export default function Dashboard() {
  useTheme(); // re-render on theme change so chart colours follow
  const t = chartTheme();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [series, setSeries] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activity, setActivity] = useState([]);

  useEffect(() => {
    Promise.all([getStats(), getTimeseries(14), getAnalytics(), getActivity()])
      .then(([s, ts, a, act]) => {
        setStats(s);
        setSeries(ts.days);
        setAnalytics(a);
        setActivity((act.activity || []).slice().reverse());
      })
      .catch(() => toast('Failed to load dashboard data', false))
      .finally(() => setLoading(false));
  }, []);

  const handleActivity = useCallback((data) => {
    const ev = data.event || data;
    if (ev?.id) setActivity((prev) => [ev, ...prev.slice(0, 19)]);
  }, []);
  const handleActivitySnapshot = useCallback((data) => {
    if (data.activity?.length) setActivity(data.activity.slice().reverse());
  }, []);
  useWsEvent('activity', handleActivity);
  useWsEvent('activity_snapshot', handleActivitySnapshot);

  if (loading) return <Loading />;

  const today = series.at(-1);
  const yesterday = series.at(-2);
  const hasTrend = series.some((d) => d.msgs || d.cmds);
  const mix = analytics ? Object.values(analytics.typeBreakdown) : [];
  const mixTotal = mix.reduce((a, b) => a + b, 0);

  const trend = {
    labels: series.map((d) => d.date.slice(5)),
    datasets: [
      {
        label: 'Messages',
        data: series.map((d) => d.msgs),
        borderColor: t.accent,
        backgroundColor: areaGradient(t.accent),
        fill: true,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2,
      },
      {
        label: 'Commands',
        data: series.map((d) => d.cmds),
        borderColor: t.warning,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2,
        borderDash: [5, 4],
      },
    ],
  };

  const shortcuts = [
    { to: '/dm', icon: MessageSquare, label: 'Send a message', sub: 'User, group or broadcast' },
    { to: '/groups', icon: UsersRound, label: 'Manage groups', sub: `${stats?.groupCount ?? '—'} groups` },
    { to: '/commands', icon: Terminal, label: 'Commands', sub: `${(stats?.disabledGlobally || []).length} disabled` },
    { to: '/logs', icon: Clock, label: 'Live logs', sub: 'Bot output' },
  ];

  return (
    <div>
      <PageHeader
        title='Overview'
        sub={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      />

      <div className='grid grid-cols-1 gap-4 lg:grid-cols-12'>
        <Card className='flex flex-col lg:col-span-8'>
          <div className='mb-5 flex flex-wrap items-start justify-between gap-3'>
            <div>
              <p className='text-[0.85rem] text-muted'>Messages today</p>
              <div className='mt-1.5 flex items-end gap-3'>
                <strong className='text-[3rem] font-semibold leading-none tracking-tight tabular-nums'>
                  {today?.msgs.toLocaleString() ?? '—'}
                </strong>
                <Delta now={today?.msgs} before={yesterday?.msgs} />
              </div>
            </div>
            <div className='flex items-center gap-4 text-xs text-soft'>
              <span className='flex items-center gap-1.5'>
                <span className='h-0.5 w-4 rounded-full' style={{ background: t.accent }} />
                Messages
              </span>
              <span className='flex items-center gap-1.5'>
                <span className='w-4 border-t-2 border-dashed' style={{ borderColor: t.warning }} />
                Commands
              </span>
              <span className='text-muted'>last 14 days</span>
            </div>
          </div>
          {hasTrend ? (
            <div className='relative min-h-[240px] flex-1'>
              <Line
                data={trend}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  interaction: { mode: 'index', intersect: false },
                  plugins: { legend: { display: false }, tooltip: t.tooltip },
                  scales: {
                    x: { grid: { display: false }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 7 }, border: { display: false } },
                    y: { beginAtZero: true, grid: { color: t.grid }, ticks: { color: t.tick, font: { size: 11 }, precision: 0, maxTicksLimit: 5 }, border: { display: false } },
                  },
                }}
              />
            </div>
          ) : (
            <NoTrendData />
          )}
        </Card>

        <div className='grid gap-4 sm:grid-cols-3 lg:col-span-4 lg:grid-cols-1'>
          <Kpi
            icon={Terminal}
            label='Commands today'
            value={today?.cmds.toLocaleString()}
            spark={series.map((d) => d.cmds)}
            sub={<Delta now={today?.cmds} before={yesterday?.cmds} />}
          />
          <Kpi
            icon={UsersRound}
            label='Active groups'
            value={analytics ? `${analytics.activeGroups} / ${analytics.totalGroups}` : null}
            sub={`${stats?.memberCount ?? '—'} members · ${analytics?.blockedMembers ?? 0} blocked`}
          />
          <Kpi inverted icon={Clock} label='Uptime' value={stats ? fmtUptime(stats.uptime) : null} sub='since last restart' />
        </div>

        <Card className='lg:col-span-7'>
          <ChartTitle>Recent activity</ChartTitle>
          {activity.length === 0 ? (
            <Empty>No activity yet. Use the bot to see live events here.</Empty>
          ) : (
            <div className='flex flex-col'>
              {activity.map((ev) => {
                const m = ACTIVITY_META[ev.kind] || { icon: '•', label: ev.kind, cls: 'text-soft bg-s2' };
                return (
                  <div
                    key={ev.id}
                    className='flex items-center gap-3 border-b border-line/70 py-3 text-[0.85rem] last:border-b-0'
                  >
                    <span className={cx('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium', m.cls)}>
                      {m.label}
                    </span>
                    <span className='min-w-0 flex-1 break-words text-soft'>
                      <ActivityDetail kind={ev.kind} detail={ev.detail || {}} />
                    </span>
                    <span className='shrink-0 whitespace-nowrap text-xs text-muted'>{fmtAgo(ev.ts)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className='lg:col-span-5'>
          <ChartTitle>Message mix</ChartTitle>
          {mixTotal ? (
            <>
              <p className='mb-4'>
                <strong className='text-2xl font-semibold tabular-nums'>{mixTotal.toLocaleString()}</strong>
                <span className='ml-2 text-xs text-muted'>all time</span>
              </p>
              <ul className='grid gap-3 text-[0.85rem]'>
                {MIX_LABELS.map((l, i) => (
                  <li key={l}>
                    <div className='mb-1.5 flex items-baseline gap-2'>
                      <span className='text-soft'>{l}</span>
                      <span className='ml-auto tabular-nums text-ink'>{mix[i].toLocaleString()}</span>
                      <span className='w-10 text-right tabular-nums text-muted'>{Math.round((mix[i] / mixTotal) * 100)}%</span>
                    </div>
                    <ProgressBar pct={(mix[i] / mixTotal) * 100} tone={MIX_TONES[i]} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty>No message data yet.</Empty>
          )}
        </Card>

        {shortcuts.map(({ to, icon: Icon, label, sub }) => (
          <Link
            key={to}
            to={to}
            className='group flex items-center gap-3.5 rounded-xl border border-line bg-s1 p-4 shadow-card transition hover:border-line-hi hover:bg-s2/50 lg:col-span-3'
          >
            <span className='grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent'>
              <Icon className='size-5' />
            </span>
            <span className='min-w-0 flex-1'>
              <span className='block text-[0.9rem] font-medium'>{label}</span>
              <span className='block truncate text-xs text-muted'>{sub}</span>
            </span>
            <ArrowRight className='size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink' />
          </Link>
        ))}
      </div>
    </div>
  );
}
