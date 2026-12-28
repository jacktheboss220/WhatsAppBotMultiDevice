import { useEffect, useState } from 'react';
import { CalendarClock, Check, Repeat, Trash2, X } from 'lucide-react';
import {
  addReminder,
  decideReminder,
  deleteReminder,
  getGroupMembers,
  getGroups,
  getMembers,
  getReminders,
} from '../lib/api.js';
import { useToast } from '../App.jsx';
import { Empty, Loading, PageHeader } from '../components/ui.jsx';
import RecipientPicker from '../components/RecipientPicker.jsx';
import { confirmDialog } from '../components/Confirm.jsx';
import { Select } from '@/components/ui/select';
import DateTimePicker, { toLocal } from '../components/DateTimePicker.jsx';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const needsApproval = (r) => r.command && r.approval !== 'approved';
const fmt = (d) =>
  new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', hour12: true });
const minutesFromNow = (m) => toLocal(new Date(Date.now() + m * 60_000));
const tomorrow9am = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0);
  return toLocal(d);
};
// the scheduler sends due items back to back, and a burst of DMs can get the number flagged
const MAX_RECIPIENTS = 10;
const PRESETS = [
  ['In 1 hour', () => minutesFromNow(60)],
  ['In 3 hours', () => minutesFromNow(180)],
  ['Tomorrow 9 AM', tomorrow9am],
];
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const fromNow = (d) => {
  const min = Math.round((new Date(d) - Date.now()) / 60_000);
  if (Math.abs(min) < 60) return relative.format(min, 'minute');
  if (Math.abs(min) < 1440) return relative.format(Math.round(min / 60), 'hour');
  return relative.format(Math.round(min / 1440), 'day');
};

export default function Scheduled() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [groups, setGroups] = useState([]);
  const [jid, setJid] = useState('');
  const [text, setText] = useState('');
  // starts a few minutes ahead of the page opening: "now" would already be past on submit
  const [when, setWhen] = useState(() => minutesFromNow(5));
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState([]);
  const [members, setMembers] = useState([]);
  const [to, setTo] = useState('');
  const [picked, setPicked] = useState([]); // [{ jid, name }]
  // tagging a member only makes sense when the one recipient is a group
  const groupJid = picked.length === 1 && picked[0].jid.endsWith('@g.us') ? picked[0].jid : '';

  const load = () =>
    getReminders()
      .then((d) => setItems(d.reminders))
      .catch((e) => toast(e.message, false));

  useEffect(() => {
    load();
    getGroups().then(setGroups).catch(() => {});
    // also re-renders, keeping "in 5 minutes" and the past-time check current
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  // users to DM: server-side search, since there can be far more than one page of them
  useEffect(() => {
    const t = setTimeout(() => {
      getMembers({ search: jid.includes('@') ? '' : jid.trim(), limit: 20 })
        .then((d) => setUsers(d.members || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [jid]);

  useEffect(() => {
    setTo('');
    setMembers([]);
    if (!groupJid) return;
    let stale = false;
    getGroupMembers(groupJid)
      .then((m) => !stale && setMembers(m))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [groupJid]);

  const nameOf = (j) =>
    groups.find((g) => g._id === j)?.grpName || users.find((u) => u._id === j)?.username || j;

  const future = new Date(when) > new Date();
  const ready = !busy && picked.length > 0 && text.trim() && future;

  function toggle(r) {
    if (picked.some((x) => x.jid === r.jid)) return setPicked(picked.filter((x) => x.jid !== r.jid));
    if (picked.length >= MAX_RECIPIENTS) return toast(`At most ${MAX_RECIPIENTS} recipients`, false);
    setPicked([...picked, r]);
  }

  async function submit() {
    if (!ready) return;
    setBusy(true);
    const failed = [];
    let error;
    // one item per recipient, so each can be cancelled on its own
    for (const r of picked) {
      try {
        await addReminder({
          jid: r.jid,
          text,
          to: to || undefined,
          remindAt: new Date(when).toISOString(), // datetime-local is the browser's local time
          repeat: repeat || undefined,
        });
      } catch (e) {
        failed.push(r);
        error = e.message;
      }
    }
    setPicked(failed); // the ones that failed stay, ready to retry
    if (failed.length) toast(`${failed.length} of ${picked.length} failed: ${error}`, false);
    else {
      setText('');
      setWhen(minutesFromNow(5));
      toast(picked.length > 1 ? `Scheduled for ${picked.length}` : 'Scheduled');
    }
    setBusy(false);
    load();
  }

  async function remove(id) {
    if (!(await confirmDialog('Cancel this scheduled item?'))) return;
    try {
      await deleteReminder(id);
      load();
    } catch (e) {
      toast(e.message, false);
    }
  }

  async function decide(id, action) {
    try {
      const d = await decideReminder(id, action);
      toast(d.notified ? 'Done, sender told' : 'Done, but the sender could not be notified', d.notified);
      load();
    } catch (e) {
      toast(e.message, false);
    }
  }

  return (
    <div>
      <PageHeader title='Scheduled' sub='Messages and reminders waiting to be sent.' />
      <div className='grid grid-cols-1 items-start gap-4 lg:grid-cols-[380px_1fr]'>
        <Card>
          <CardHeader>
            <CardTitle>New scheduled message</CardTitle>
            <CardDescription>Sent exactly as written, at the time you pick.</CardDescription>
          </CardHeader>
          <CardContent
            className='flex flex-col gap-4'
            onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && submit()}
          >
            <div className='flex flex-col gap-2'>
              <Label>Send to (users and groups, up to {MAX_RECIPIENTS})</Label>
              <RecipientPicker
                search={jid}
                onSearch={setJid}
                users={users}
                groups={groups}
                picked={picked}
                onToggle={toggle}
              />
            </div>
            {groupJid && (
              <div className='flex flex-col gap-2'>
                <Label htmlFor='member'>Remind member (optional)</Label>
                <Select
                  id='member'
                  value={to}
                  onChange={setTo}
                  options={[['', 'Whole group, no tag'], ...members.map((m) => [m.id, m.name || m.id.split('@')[0]])]}
                />
              </div>
            )}
            <div className='flex flex-col gap-2'>
              <Label htmlFor='text'>Message</Label>
              <Textarea id='text' rows={5} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <div className='flex flex-col gap-2'>
              <Label>When</Label>
              <DateTimePicker value={when} onChange={setWhen} />
              <div className='flex flex-wrap gap-1.5'>
                {PRESETS.map(([label, make]) => (
                  <Button key={label} type='button' variant='outline' size='sm' onClick={() => setWhen(make())}>
                    {label}
                  </Button>
                ))}
              </div>
              {!future && <p className='text-xs text-danger'>Pick a time in the future.</p>}
            </div>
            <div className='flex flex-col gap-2'>
              <Label htmlFor='rep'>Repeat</Label>
              <Select
                id='rep'
                value={repeat}
                onChange={setRepeat}
                options={[['', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly']]}
              />
            </div>
            <Button onClick={submit} disabled={!ready} title='Ctrl+Enter'>
              <CalendarClock /> {busy ? 'Scheduling…' : 'Schedule'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending {items && `(${items.length})`}</CardTitle>
            <CardDescription>Includes reminders users set with the remind command.</CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col gap-2'>
            {!items ? (
              <Loading />
            ) : items.length === 0 ? (
              <Empty>Nothing scheduled.</Empty>
            ) : (
              items.map((r) => (
                <div
                  key={r._id}
                  className='flex items-start gap-3 rounded-md border border-line bg-s2 px-3 py-2.5'
                >
                  <div className='min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-1.5 text-xs text-soft'>
                      <span className='font-medium text-ink'>{nameOf(r.from)}</span>
                      {r.to && <span>· for {members.find((m) => m.id === r.to)?.name || r.to.split('@')[0]}</span>}
                      <span>· {fmt(r.remindAt)} ({fromNow(r.remindAt)})</span>
                      {r.repeat && (
                        <Badge variant='secondary'>
                          <Repeat className='size-3' /> {r.repeat}
                        </Badge>
                      )}
                      <Badge variant={r.raw ? 'default' : 'outline'}>
                        {r.raw ? 'message' : r.command ? 'command' : 'reminder'}
                      </Badge>
                      {needsApproval(r) && <Badge variant='secondary'>needs approval</Badge>}
                    </div>
                    <p className='mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm'>{r.text}</p>
                  </div>
                  {needsApproval(r) && (
                    <>
                      <Button variant='ghost' size='icon' onClick={() => decide(r._id, 'approve')} aria-label='Approve'>
                        <Check />
                      </Button>
                      <Button variant='ghost' size='icon' onClick={() => decide(r._id, 'reject')} aria-label='Reject'>
                        <X />
                      </Button>
                    </>
                  )}
                  <Button variant='ghost' size='icon' onClick={() => remove(r._id)} aria-label='Cancel'>
                    <Trash2 />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
