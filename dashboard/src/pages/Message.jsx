import { Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AtSign, Megaphone, Search, User, Users } from 'lucide-react';
import { broadcast, getGroups, getMembers, sendDirect } from '../lib/api.js';
import { useToast } from '../App.jsx';
import ChatPane from '../components/ChatPane.jsx';
import { PageHeader } from '../components/ui.jsx';
import Avatar from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export default function Message() {
  const toast = useToast();
  const location = useLocation();
  const [mode, setMode] = useState('user'); // 'user' | 'group' | 'broadcast'
  const [scope, setScope] = useState('active'); // broadcast targets: 'active' | 'all' | 'custom'
  const [selected, setSelected] = useState(new Set());
  const [target, setTarget] = useState({ jid: '', name: '' });
  const [search, setSearch] = useState('');
  const [members, setMembers] = useState([]);
  const [groups, setGroups] = useState([]);
  const debounce = useRef(null);

  // /dm?jid=... (from Members) preselects the target and the matching mode
  useEffect(() => {
    const j = new URLSearchParams(location.search).get('jid');
    if (j) {
      setTarget({ jid: j, name: '' });
      setMode(j.endsWith('@g.us') ? 'group' : 'user');
    }
  }, [location.search]);

  useEffect(() => {
    getGroups()
      .then(setGroups)
      .catch(() => toast('Failed to load groups', false));
  }, []);

  useEffect(() => {
    if (mode !== 'user') return;
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      getMembers({ search, limit: 20, page: 1 })
        .then((d) => setMembers(d.members || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(debounce.current);
  }, [mode, search]);

  const rows = useMemo(() => {
    if (mode === 'user') return members.map((m) => ({ jid: m._id, name: m.username }));
    const q = search.toLowerCase();
    return groups
      .filter((g) => !q || (g.grpName || '').toLowerCase().includes(q) || g._id.includes(q))
      .map((g) => ({ jid: g._id, name: g.grpName }));
  }, [mode, members, groups, search]);

  const isBroadcast = mode === 'broadcast';
  const targets = useMemo(() => {
    if (scope === 'custom') return [...selected];
    return groups.filter((g) => scope === 'all' || g.isBotOn).map((g) => g._id);
  }, [scope, selected, groups]);

  const toggle = (jid) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(jid) ? next.delete(jid) : next.add(jid);
      return next;
    });

  async function handleSend(text, media) {
    if (!isBroadcast) return void (await sendDirect(target.jid, text, media));
    const res = await broadcast(text, targets);
    return `Sent ${res.sent}/${res.total}${res.failed ? `, ${res.failed} failed` : ''}`;
  }

  const raw = search.trim();
  const customJid = !isBroadcast && raw.includes('@') && !rows.some((r) => r.jid === raw) ? raw : null;

  return (
    <div>
      <PageHeader title='Message' sub='Send text or media to a user or group, or broadcast text to many groups.' />

      <Card className='grid h-[calc(100dvh-13rem)] min-h-[520px] grid-cols-1 overflow-hidden md:grid-cols-[320px_1fr]'>
        <div className='flex min-h-0 flex-col border-b border-line md:border-b-0 md:border-r'>
          <div className='flex flex-col gap-3 border-b border-line p-3'>
            <Tabs
              value={mode}
              onValueChange={(m) => {
                setMode(m);
                setSearch('');
              }}
            >
              <TabsList className='grid w-full grid-cols-3'>
                <TabsTrigger value='user'>
                  <User /> Direct
                </TabsTrigger>
                <TabsTrigger value='group'>
                  <Users /> Groups
                </TabsTrigger>
                <TabsTrigger value='broadcast'>
                  <Megaphone /> Blast
                </TabsTrigger>
              </TabsList>
            </Tabs>
            {isBroadcast && (
              <div className='grid grid-cols-3 gap-1.5'>
                {[
                  ['active', `Active (${groups.filter((g) => g.isBotOn).length})`],
                  ['all', `All (${groups.length})`],
                  ['custom', 'Custom'],
                ].map(([k, label]) => (
                  <Button
                    key={k}
                    size='sm'
                    variant={scope === k ? 'secondary' : 'outline'}
                    onClick={() => setScope(k)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            )}
            <div className={cn('relative', isBroadcast && scope !== 'custom' && 'hidden')}>
              <Search className='absolute left-3 top-2.5 size-4 text-soft' />
              <Input
                className='pl-9'
                placeholder={mode === 'user' ? 'Search members or paste JID…' : 'Search groups…'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto'>
            {customJid && (
              <button
                onClick={() => setTarget({ jid: customJid, name: '' })}
                className='flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left hover:bg-s2'
              >
                <span className='grid size-9 shrink-0 place-items-center rounded-full bg-s3 text-soft'>
                  <AtSign className='size-4' />
                </span>
                <span className='min-w-0'>
                  <span className='block text-sm font-medium'>Use this JID</span>
                  <span className='block truncate font-mono text-xs text-soft'>{customJid}</span>
                </span>
              </button>
            )}
            {isBroadcast && scope !== 'custom' && (
              <p className='p-6 text-center text-sm text-soft'>
                Sends to {targets.length} group{targets.length !== 1 && 's'}.
              </p>
            )}
            {(!isBroadcast || scope === 'custom') && rows.map((r) => (
              <button
                key={r.jid}
                onClick={() => (isBroadcast ? toggle(r.jid) : setTarget(r))}
                aria-pressed={isBroadcast ? selected.has(r.jid) : undefined}
                className={cn(
                  'flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition-colors hover:bg-s2',
                  (isBroadcast ? selected.has(r.jid) : target.jid === r.jid) && 'bg-s2',
                )}
              >
                {isBroadcast ? (
                  // the row is the button, so this box only shows the state
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-4 shrink-0 place-items-center rounded border',
                      selected.has(r.jid) ? 'border-accent bg-accent text-accent-fg' : 'border-line-hi',
                    )}
                  >
                    {selected.has(r.jid) && <Check className='size-3' />}
                  </span>
                ) : (
                  <Avatar name={r.name || r.jid} />
                )}
                <span className='min-w-0'>
                  <span className='block truncate text-sm font-medium'>{r.name || '—'}</span>
                  <span className='block truncate font-mono text-xs text-soft'>{r.jid}</span>
                </span>
              </button>
            ))}
            {!rows.length && !customJid && (!isBroadcast || scope === 'custom') && (
              <p className='p-6 text-center text-sm text-soft'>Nothing found.</p>
            )}
          </div>
        </div>

        <ChatPane
          jid={isBroadcast ? 'broadcast' : target.jid}
          name={isBroadcast ? 'Broadcast' : target.name}
          sub={isBroadcast ? `${targets.length} group${targets.length !== 1 ? 's' : ''}` : undefined}
          attach={!isBroadcast}
          disabled={isBroadcast && !targets.length}
          onSend={handleSend}
        />
      </Card>
    </div>
  );
}
