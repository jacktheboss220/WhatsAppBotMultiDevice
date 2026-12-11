import { useEffect, useState, useRef, useCallback } from 'react';
import { getLogs } from '../lib/api.js';
import { useWsEvent } from '../hooks/useWsEvent.js';
import { Btn, Chip, Chips, Empty, Loading, PageHeader, SearchInput } from '../components/ui.jsx';

const LEVELS = ['all', 'info', 'warn', 'error', 'telegram'];

const LEVEL_META = {
  info: { cls: 'bg-accent/10 text-accent', label: 'INFO' },
  warn: { cls: 'bg-warning/10 text-warning', label: 'WARN' },
  error: { cls: 'bg-danger/10 text-danger', label: 'ERROR' },
  telegram: { cls: 'bg-purple/10 text-purple', label: 'TG' },
};

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('en-US', { hour12: false });
}

export default function Logs() {
  const [logs, setLogs] = useState([]);
  const [level, setLevel] = useState('all');
  const [loading, setLoading] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [mode, setMode] = useState('live');
  const [q, setQ] = useState('');
  const [history, setHistory] = useState([]);
  const bottomRef = useRef(null);

  useEffect(() => {
    getLogs({ limit: 200 })
      .then((d) => setLogs(d.logs || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleLog = useCallback((data) => {
    const entry = data.entry || data;
    if (entry?.id) setLogs((prev) => [...prev.slice(-499), entry]);
  }, []);

  const handleSnapshot = useCallback((data) => {
    if (data.logs?.length) setLogs(data.logs);
  }, []);

  useWsEvent('log', handleLog);
  useWsEvent('log_snapshot', handleSnapshot);

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  // History = warn/error lines saved in Mongo (survive restarts); search runs server-side there.
  useEffect(() => {
    if (mode !== 'history') return;
    const t = setTimeout(
      () =>
        getLogs({ history: 1, limit: 500, level, q })
          .then((d) => setHistory((d.logs || []).reverse()))
          .catch(() => setHistory([])),
      300,
    );
    return () => clearTimeout(t);
  }, [mode, level, q]);

  const needle = q.toLowerCase();
  const filtered =
    mode === 'history'
      ? history
      : logs.filter(
          (e) =>
            (level === 'all' || e.level === level) && (!needle || e.msg.toLowerCase().includes(needle)),
        );

  const download = () => {
    const text = filtered
      .map((e) => `${new Date(e.ts).toISOString()} ${e.level.toUpperCase()} ${e.msg}`)
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `eva-logs-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <PageHeader title='Logs' sub={
          mode === 'live'
            ? `Live bot output — ${logs.length} entries buffered`
            : `Saved warnings and errors — ${history.length} shown`
        }>
        <label className='flex items-center gap-[7px] text-[0.8rem] text-soft cursor-pointer'>
          <input
            type='checkbox'
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
            className='size-3.5 accent-accent'
          />
          Auto-scroll
        </label>
        <SearchInput placeholder='Search logs…' value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn variant='sm' onClick={download}>
          Download
        </Btn>
        {mode === 'live' && (
          <Btn variant='sm' onClick={() => setLogs([])}>
            Clear
          </Btn>
        )}
      </PageHeader>

      <Chips>
        <Chip active={mode === 'live'} onClick={() => setMode('live')}>
          Live
        </Chip>
        <Chip active={mode === 'history'} onClick={() => setMode('history')}>
          History (errors &amp; warnings)
        </Chip>
        <span className='w-px bg-line mx-1' />
        {LEVELS.map((l) => (
          <Chip key={l} active={level === l} onClick={() => setLevel(l)}>
            {l === 'telegram' ? 'Telegram' : l.charAt(0).toUpperCase() + l.slice(1)}
          </Chip>
        ))}
      </Chips>

      <div className='bg-s1 border border-line rounded-[14px] overflow-y-auto max-h-[clamp(400px,60vh,900px)] font-mono text-xs'>
        {loading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty>No log entries yet. Interact with the bot to generate logs.</Empty>
        ) : (
          filtered.map((entry) => {
            const m = LEVEL_META[entry.level] || LEVEL_META.info;
            return (
              <div
                key={entry.id}
                className='flex items-start gap-2.5 px-3.5 py-1.5 border-b border-line last:border-b-0 hover:bg-s2 transition-colors'
              >
                <span className='text-muted whitespace-nowrap shrink-0 pt-px'>
                  {fmtTime(entry.ts)}
                </span>
                <span
                  className={`shrink-0 px-1.5 py-px rounded text-[0.65rem] font-bold tracking-wide whitespace-nowrap ${m.cls}`}
                >
                  {m.label}
                </span>
                {entry.tag && (
                  <span className='shrink-0 px-1.5 py-px rounded bg-s2 text-muted text-[0.65rem] whitespace-nowrap'>
                    {entry.tag}
                  </span>
                )}
                <span className='text-soft break-all whitespace-pre-wrap leading-relaxed'>
                  {entry.msg}
                </span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
