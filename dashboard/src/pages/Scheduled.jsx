import { useEffect, useState } from 'react';
import { CalendarClock, Check, Repeat, Trash2, X } from 'lucide-react';
import { addReminder, decideReminder, deleteReminder, getGroups, getReminders } from '../lib/api.js';
import { useToast } from '../App.jsx';
import { Empty, Loading, PageHeader } from '../components/ui.jsx';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const needsApproval = (r) => r.command && r.approval !== 'approved';
const fmt = (d) => new Date(d).toLocaleString();

export default function Scheduled() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [groups, setGroups] = useState([]);
  const [jid, setJid] = useState('');
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    getReminders()
      .then((d) => setItems(d.reminders))
      .catch((e) => toast(e.message, false));

  useEffect(() => {
    load();
    getGroups().then(setGroups).catch(() => {});
  }, []);

  const nameOf = (j) => groups.find((g) => g._id === j)?.grpName || j;

  async function submit() {
    setBusy(true);
    try {
      await addReminder({
        jid: jid.trim(),
        text,
        remindAt: new Date(when).toISOString(), // datetime-local is the browser's local time
        repeat: repeat || undefined,
      });
      setText('');
      toast('Scheduled');
      load();
    } catch (e) {
      toast(e.message, false);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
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
          <CardContent className='flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              <Label htmlFor='to'>Send to (user or group JID)</Label>
              <Input
                id='to'
                list='targets'
                placeholder='1203630…@g.us'
                value={jid}
                onChange={(e) => setJid(e.target.value)}
              />
              <datalist id='targets'>
                {groups.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.grpName}
                  </option>
                ))}
              </datalist>
            </div>
            <div className='flex flex-col gap-2'>
              <Label htmlFor='text'>Message</Label>
              <Textarea id='text' rows={5} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div className='flex flex-col gap-2'>
                <Label htmlFor='when'>When</Label>
                <Input
                  id='when'
                  type='datetime-local'
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </div>
              <div className='flex flex-col gap-2'>
                <Label htmlFor='rep'>Repeat</Label>
                <select
                  id='rep'
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  className='h-9 rounded-md border border-line-hi bg-s2 px-2 text-sm text-ink outline-none focus:border-accent/50'
                >
                  <option value=''>Once</option>
                  <option value='daily'>Daily</option>
                  <option value='weekly'>Weekly</option>
                </select>
              </div>
            </div>
            <Button onClick={submit} disabled={busy || !jid.trim() || !text.trim() || !when}>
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
                      <span>· {fmt(r.remindAt)}</span>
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
