import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Doughnut, Line } from 'react-chartjs-2';
import { ArrowRight, Clock, MessageSquare, Terminal, UsersRound } from 'lucide-react';
import { getActivity, getAnalytics, getStats, getTimeseries, fmtUptime } from '../lib/api.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import { useWsEvent } from '../hooks/useWsEvent.js';
import { useToast } from '../App.jsx';
import { useTheme } from '../lib/theme.jsx';
import { chartTheme } from '../lib/chartTheme.js';
import { areaGradient } from '../lib/charts.js';
import '../lib/charts.js';
import { Delta, NoTrendData, Sparkline } from '../components/charts.jsx';
import { Card, ChartTitle, Code, Empty, Loading, PageHeader, cx } from '../components/ui.jsx';

function Kpi({ icon: Icon, label, value, sub, spark, delta }) {
  return (
    <Card className='flex flex-col gap-2 p-4'>
      <div className='flex items-center justify-between text-muted'>
        <span className='text-[0.7rem] font-medium uppercase tracking-wider'>{label}</span>
        <Icon className='size-4' />
      </div>
      <div className='flex items-end justify-between gap-2'>
        <strong className='text-[1.7rem] font-semibold leading-none tabular-nums'>{value ?? '—'}</strong>
        {delta}
      </div>
      {spark ? <Sparkline values={spark} className='text-accent' /> : <div className='h-7' />}
      {sub && <p className='-mt-1 text-xs text-muted'>{sub}</p>}
    </Card>
  );
}

const MIX_COLORS = ['accent', 'success', 'warning', 'purple', 'danger'];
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
  const wsStatus = useWebSocket();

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

  const connected = wsStatus === 'connected';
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
      <PageHeader title='Dashboard' sub="Today at a glance — activity, trends and what the bot is doing.">
        <span
          className={cx(
            'flex items-center gap-[7px] rounded-full border border-line bg-s1 px-3 py-1 text-[0.8rem]',
            connected ? 'text-success' : 'text-muted',
          )}
        >
          <span className={cx('size-1.5 rounded-full', connected ? 'animate-glow bg-success' : 'bg-danger')} />
          {connected ? 'Bot online' : wsStatus === 'connecting' ? 'Connecting…' : 'Bot offline'}
        </span>
      </PageHeader>

      <div className='mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        <Kpi
          icon={MessageSquare}
          label='Messages today'
          value={today?.msgs.toLocaleString()}
          spark={series.map((d) => d.msgs)}
          delta={<Delta now={today?.msgs} before={yesterday?.msgs} />}
          sub='vs yesterday'
        />
        <Kpi
          icon={Terminal}
          label='Commands today'
          value={today?.cmds.toLocaleString()}
          spark={series.map((d) => d.cmds)}
          delta={<Delta now={today?.cmds} before={yesterday?.cmds} />}
          sub='vs yesterday'
        />
        <Kpi
          icon={UsersRound}
          label='Active groups'
          value={analytics ? `${analytics.activeGroups} / ${analytics.totalGroups}` : null}
          sub={`${stats?.memberCount ?? '—'} members · ${analytics?.blockedMembers ?? 0} blocked`}
        />
        <Kpi icon={Clock} label='Uptime' value={stats ? fmtUptime(stats.uptime) : null} sub='since last restart' />
      </div>

      <div className='mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]'>
        <Card>
          <ChartTitle>Messages &amp; commands · last 14 days</ChartTitle>
          {hasTrend ? (
            <div className='h-[260px]'>
              <Line
                data={trend}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  interaction: { mode: 'index', intersect: false },
                  plugins: {
                    legend: { position: 'bottom', labels: { color: t.label, usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
                    tooltip: t.tooltip,
                  },
                  scales: {
                    x: { grid: { display: false }, ticks: { color: t.tick, font: { size: 10 }, maxTicksLimit: 7 }, border: { display: false } },
                    y: { beginAtZero: true, grid: { color: t.grid }, ticks: { color: t.tick, font: { size: 10 }, precision: 0 }, border: { display: false } },
                  },
                }}
              />
            </div>
          ) : (
            <NoTrendData />
          )}
        </Card>

        <Card>
          <ChartTitle>Message mix</ChartTitle>
          {mixTotal ? (
            <div className='relative mx-auto h-[220px] max-w-[260px]'>
              <Doughnut
                data={{
                  labels: MIX_LABELS,
                  datasets: [
                    {
                      data: mix,
                      backgroundColor: MIX_COLORS.map((c) => t[c]),
                      borderColor: t.surface,
                      borderWidth: 3,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '68%',
                  plugins: { legend: { display: false }, tooltip: t.tooltip },
                }}
              />
              <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                <strong className='text-2xl font-semibold tabular-nums'>{mixTotal.toLocaleString()}</strong>
                <span className='text-[0.68rem] uppercase tracking-wider text-muted'>all time</span>
              </div>
            </div>
          ) : (
            <Empty>No message data yet.</Empty>
          )}
          {mixTotal > 0 && (
            <div className='mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-soft'>
              {MIX_LABELS.map((l, i) => (
                <span key={l} className='flex items-center gap-1.5'>
                  <span className='size-2 rounded-full' style={{ background: t[MIX_COLORS[i]] }} />
                  {l} {mixTotal ? Math.round((mix[i] / mixTotal) * 100) : 0}%
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className='grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]'>
        <Card>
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
                    className='flex items-center gap-2.5 border-b border-line py-[9px] text-[0.82rem] last:border-b-0'
                  >
                    <span className='w-5 shrink-0 text-center text-base'>{m.icon}</span>
                    <span
                      className={cx(
                        'shrink-0 rounded-full px-2 py-0.5 text-[0.66rem] font-semibold uppercase tracking-wide',
                        m.cls,
                      )}
                    >
                      {m.label}
                    </span>
                    <span className='min-w-0 flex-1 break-words text-soft'>
                      <ActivityDetail kind={ev.kind} detail={ev.detail || {}} />
                    </span>
                    <span className='shrink-0 whitespace-nowrap text-[0.72rem] text-muted'>{fmtAgo(ev.ts)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <ChartTitle>Quick actions</ChartTitle>
          <div className='flex flex-col gap-1'>
            {shortcuts.map(({ to, icon: Icon, label, sub }) => (
              <Link
                key={to}
                to={to}
                className='group flex items-center gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-s2'
              >
                <span className='grid size-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent'>
                  <Icon className='size-4' />
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='block text-[0.85rem] font-medium'>{label}</span>
                  <span className='block text-xs text-muted'>{sub}</span>
                </span>
                <ArrowRight className='size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100' />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
