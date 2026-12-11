import { useEffect, useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { Crown, Flame, MessageSquare, Terminal, TrendingUp } from 'lucide-react';
import { useTheme } from '../lib/theme.jsx';
import { chartTheme } from '../lib/chartTheme.js';
import { areaGradient } from '../lib/charts.js';
import { Delta, Heatmap, NoTrendData } from '../components/charts.jsx';
import { getAnalytics, getCommandStats, getCommands, getGroups, getTimeseries } from '../lib/api.js';
import { Card, Chip, Chips, ChartTitle, Empty, ErrorState, Loading, PageHeader, cx } from '../components/ui.jsx';

const RANGES = [7, 14, 30, 90];
const TYPES = [
  ['texttotal', 'Text', 'accent'],
  ['imagetotal', 'Image', 'success'],
  ['videototal', 'Video', 'warning'],
  ['stickertotal', 'Sticker', 'purple'],
  ['pdftotal', 'PDF', 'danger'],
];

const axis = (t, extra = {}) => ({
  grid: { color: t.grid },
  ticks: { color: t.tick, font: { size: 10 } },
  border: { display: false },
  ...extra,
});

function Kpi({ icon: Icon, label, value, sub, delta }) {
  return (
    <Card className='flex items-center gap-3.5 p-4'>
      <span className='grid size-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent'>
        <Icon className='size-5' />
      </span>
      <div className='min-w-0'>
        <div className='flex items-center gap-2'>
          <strong className='text-[1.4rem] font-semibold leading-none tabular-nums'>{value}</strong>
          {delta}
        </div>
        <span className='mt-1 block text-[0.7rem] font-medium uppercase tracking-wider text-muted'>{label}</span>
        {sub && <span className='block text-xs text-muted'>{sub}</span>}
      </div>
    </Card>
  );
}

function BarCard({ title, labels, values, color, unit, emptyText }) {
  const t = chartTheme();
  return (
    <Card>
      <ChartTitle>{title}</ChartTitle>
      {labels.length ? (
        // height depends on the row count, so it stays inline (a dynamic Tailwind class would not be generated)
        <div style={{ height: Math.max(labels.length * 34 + 24, 220) }}>
          <Bar
            data={{ labels, datasets: [{ data: values, backgroundColor: color, borderRadius: 6, barThickness: 16 }] }}
            options={{
              indexAxis: 'y',
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { display: false },
                tooltip: { ...t.tooltip, callbacks: { label: (c) => ` ${c.parsed.x.toLocaleString()} ${unit}` } },
              },
              scales: { x: axis(t), y: axis(t, { grid: { display: false }, ticks: { color: t.label, font: { size: 11 } } }) },
            }}
          />
        </div>
      ) : (
        <Empty>{emptyText}</Empty>
      )}
    </Card>
  );
}

// Ranked list instead of another bar chart: easier to read names and compare shares.
function Leaderboard({ title, rows }) {
  const max = rows[0]?.messages || 1;
  return (
    <Card>
      <ChartTitle>{title}</ChartTitle>
      {rows.length ? (
        <ol className='flex flex-col gap-2.5'>
          {rows.map((r, i) => (
            <li key={r.name + i} className='flex items-center gap-3'>
              <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[0.7rem] font-semibold', i === 0 ? 'bg-warning/15 text-warning' : 'bg-s2 text-muted')}>
                {i === 0 ? <Crown className='size-3.5' /> : i + 1}
              </span>
              <div className='min-w-0 flex-1'>
                <div className='flex justify-between gap-2 text-[0.82rem]'>
                  <span className='truncate font-medium'>{r.name}</span>
                  <span className='tabular-nums text-soft'>{r.messages.toLocaleString()}</span>
                </div>
                <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-s3'>
                  <div className='h-full rounded-full bg-accent' style={{ width: `${(r.messages / max) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>No member data yet.</Empty>
      )}
    </Card>
  );
}

export default function Analytics() {
  useTheme(); // re-render on theme change so chartTheme() re-reads the palette
  const t = chartTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState(30);
  const [series, setSeries] = useState(null);
  const [cmds, setCmds] = useState(null); // { top: [[cmd, count]], unused: [cmd] }
  const [groups, setGroups] = useState([]);
  const [scope, setScope] = useState(''); // '' = all, 'DM', or a group JID

  useEffect(() => {
    getGroups().then(setGroups).catch(() => {});
    getAnalytics()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    getTimeseries(days)
      .then((d) => setSeries(d.days))
      .catch(() => setSeries([])); // trends are optional, the rest of the page still works
  }, [days]);

  useEffect(() => {
    Promise.all([getCommandStats(scope), getCommands()])
      .then(([{ stats }, list]) => {
        const all = [...list.publicCommands, ...list.groupCommands, ...list.adminCommands, ...list.ownerCommands];
        setCmds({
          top: Object.entries(stats).sort((a, b) => b[1] - a[1]).slice(0, 10),
          unused: all.filter((c) => !c.cmd.some((k) => stats[k])).map((c) => c.cmd[0]),
        });
      })
      .catch(() => {});
  }, [scope]);

  // Everything derived from the series: totals, peak hour, previous-half comparison.
  const sum = useMemo(() => {
    if (!series?.length) return null;
    const msgs = series.reduce((n, d) => n + d.msgs, 0);
    const cmdsN = series.reduce((n, d) => n + d.cmds, 0);
    const hours = Array.from({ length: 24 }, (_, h) => series.reduce((n, d) => n + d.hours[h], 0));
    const half = Math.floor(series.length / 2);
    const first = series.slice(0, half).reduce((n, d) => n + d.msgs, 0);
    const second = series.slice(half).reduce((n, d) => n + d.msgs, 0);
    const peak = series.reduce((b, d) => (d.msgs > b.msgs ? d : b), series[0]);
    return { msgs, cmdsN, hours, first, second, peak, peakHour: hours.indexOf(Math.max(...hours)) };
  }, [series]);

  if (loading) return <Loading />;
  if (error) return <ErrorState>{error}</ErrorState>;
  if (!data) return null;

  const { topGroups, topMembers, typeBreakdown, totalMessages, activeGroups, totalGroups, totalMembers } = data;
  const mix = Object.values(typeBreakdown);
  const hasTrend = !!sum && (sum.msgs || sum.cmdsN);
  const labels = (series || []).map((d) => d.date.slice(5));
  const line = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false } };
  const legend = { position: 'bottom', labels: { color: t.label, usePointStyle: true, boxWidth: 8, font: { size: 11 } } };

  return (
    <div>
      <PageHeader title='Analytics' sub='Trends, peak hours and leaders across all groups and members.'>
        <Chips>
          {RANGES.map((r) => (
            <Chip key={r} active={days === r} onClick={() => setDays(r)}>
              {r} days
            </Chip>
          ))}
        </Chips>
      </PageHeader>

      <div className='mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        <Kpi
          icon={MessageSquare}
          label={`Messages · ${days}d`}
          value={sum ? sum.msgs.toLocaleString() : '—'}
          delta={sum && <Delta now={sum.second} before={sum.first} />}
          sub={`${totalMessages.toLocaleString()} all time`}
        />
        <Kpi icon={Terminal} label={`Commands · ${days}d`} value={sum ? sum.cmdsN.toLocaleString() : '—'} sub={`${totalGroups} groups · ${totalMembers} members`} />
        <Kpi
          icon={Flame}
          label='Peak hour'
          value={hasTrend ? `${String(sum.peakHour).padStart(2, '0')}:00` : '—'}
          sub='IST, busiest hour of day'
        />
        <Kpi
          icon={TrendingUp}
          label='Busiest day'
          value={hasTrend ? sum.peak.date.slice(5) : '—'}
          sub={hasTrend ? `${sum.peak.msgs.toLocaleString()} messages` : `${activeGroups} active groups`}
        />
      </div>

      <Card className='mb-4'>
        <ChartTitle>Messages &amp; commands over time</ChartTitle>
        {hasTrend ? (
          <div className='h-[280px]'>
            <Line
              options={{ ...line, plugins: { legend, tooltip: t.tooltip }, scales: { x: axis(t, { grid: { display: false }, ticks: { color: t.tick, font: { size: 10 }, maxTicksLimit: 10 } }), y: axis(t, { beginAtZero: true }) } }}
              data={{
                labels,
                datasets: [
                  { label: 'Messages', data: series.map((d) => d.msgs), borderColor: t.accent, backgroundColor: areaGradient(t.accent), fill: true, tension: 0.35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 },
                  { label: 'Commands', data: series.map((d) => d.cmds), borderColor: t.warning, tension: 0.35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2, borderDash: [5, 4] },
                ],
              }}
            />
          </div>
        ) : (
          <NoTrendData />
        )}
      </Card>

      <div className='mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2'>
        <Card>
          <ChartTitle>Activity by hour (IST)</ChartTitle>
          {hasTrend ? (
            <div className='h-[240px]'>
              <Bar
                data={{
                  labels: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')),
                  datasets: [
                    {
                      data: sum.hours,
                      borderRadius: 4,
                      backgroundColor: sum.hours.map((n, h) => (h === sum.peakHour ? t.warning : t.accent)),
                    },
                  ],
                }}
                options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: t.tooltip }, scales: { x: axis(t, { grid: { display: false } }), y: axis(t, { beginAtZero: true }) } }}
              />
            </div>
          ) : (
            <NoTrendData />
          )}
        </Card>

        <Card>
          <ChartTitle>Message mix (all time)</ChartTitle>
          {totalMessages ? (
            <div className='flex flex-col items-center gap-4 sm:flex-row'>
              <div className='relative h-[200px] w-[200px] shrink-0'>
                <Doughnut
                  data={{ labels: TYPES.map((x) => x[1]), datasets: [{ data: mix, backgroundColor: TYPES.map((x) => t[x[2]]), borderColor: t.surface, borderWidth: 3 }] }}
                  options={{ responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false }, tooltip: t.tooltip } }}
                />
                <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                  <strong className='text-xl font-semibold tabular-nums'>{totalMessages.toLocaleString()}</strong>
                  <span className='text-[0.65rem] uppercase tracking-wider text-muted'>messages</span>
                </div>
              </div>
              <ul className='flex w-full flex-col gap-2'>
                {TYPES.map(([, name, color], i) => (
                  <li key={name} className='flex items-center gap-2 text-[0.82rem]'>
                    <span className='size-2.5 rounded-full' style={{ background: t[color] }} />
                    <span className='text-soft'>{name}</span>
                    <span className='ml-auto tabular-nums'>{mix[i].toLocaleString()}</span>
                    <span className='w-10 text-right text-xs text-muted'>{Math.round((mix[i] / totalMessages) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty>No message data yet.</Empty>
          )}
        </Card>
      </div>

      <Card className='mb-4'>
        <ChartTitle>Heatmap · messages by day and hour (last {Math.min(days, 14)} days)</ChartTitle>
        {hasTrend ? <Heatmap days={series.slice(-14)} /> : <NoTrendData />}
      </Card>

      {hasTrend && (
        <Card className='mb-4'>
          <ChartTitle>Content types per day</ChartTitle>
          <div className='h-[240px]'>
            <Bar
              data={{
                labels,
                datasets: TYPES.map(([key, name, color]) => ({ label: name, data: series.map((d) => d.types[key] || 0), backgroundColor: t[color], borderRadius: 2 })),
              }}
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend, tooltip: t.tooltip }, scales: { x: axis(t, { stacked: true, grid: { display: false }, ticks: { color: t.tick, font: { size: 10 }, maxTicksLimit: 10 } }), y: axis(t, { stacked: true, beginAtZero: true }) } }}
            />
          </div>
        </Card>
      )}

      <div className='mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2'>
        <BarCard title='Top 10 groups by messages' labels={topGroups.map((g) => g.name)} values={topGroups.map((g) => g.messages)} color={t.accent} unit='msgs' emptyText='No group data yet.' />
        <Leaderboard title='Top 10 members' rows={topMembers} />
      </div>

      {cmds && (
        <>
          <div className='mb-3 flex items-center gap-2 text-sm text-soft'>
            Commands for
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className='h-9 max-w-[260px] rounded-md border border-line-hi bg-s2 px-2 text-ink outline-none focus:border-accent/50'
            >
              <option value=''>All groups + DMs</option>
              <option value='DM'>DMs only</option>
              {groups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.grpName || g._id}
                </option>
              ))}
            </select>
          </div>
          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            <BarCard title='Top 10 commands' labels={cmds.top.map(([c]) => c)} values={cmds.top.map(([, n]) => n)} color={t.warning} unit='uses' emptyText='No command usage recorded yet.' />
            <Card>
              <ChartTitle>
                Never used commands{' '}
                <span className='ml-1 rounded-lg bg-s2 px-1.5 py-px text-[0.68rem] text-muted'>{cmds.unused.length}</span>
              </ChartTitle>
              {cmds.unused.length ? (
                <div className='flex flex-wrap gap-[5px]'>
                  {cmds.unused.map((c) => (
                    <span key={c} className='rounded-md border border-line bg-s2 px-2 py-[3px] font-mono text-[0.71rem] text-soft'>
                      {c}
                    </span>
                  ))}
                </div>
              ) : (
                <Empty>Every command has been used.</Empty>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
