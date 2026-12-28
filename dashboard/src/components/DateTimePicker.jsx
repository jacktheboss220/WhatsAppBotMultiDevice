// A calendar (react-day-picker) and a clock face, each in a popup.
import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { CalendarDays, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import ClockDial from './ClockDial.jsx';

const pad = (n) => String(n).padStart(2, '0');

// Local time in the datetime-local format, 'YYYY-MM-DDTHH:mm'.
export const toLocal = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

function Toggle({ on, className, ...props }) {
  return (
    <button
      type='button'
      aria-pressed={on}
      className={cn('rounded-lg px-3 py-1 font-semibold', on ? 'bg-accent text-accent-fg' : 'bg-s2 text-soft', className)}
      {...props}
    />
  );
}

export default function DateTimePicker({ value, onChange }) {
  const [open, setOpen] = useState(null); // 'date' | 'time'
  const [mode, setMode] = useState('hour');
  const date = new Date(value);
  const h = date.getHours();
  const pm = h >= 12;
  const hour = h % 12 || 12;
  const minute = date.getMinutes();

  const change = (edit) => {
    const next = new Date(date);
    edit(next);
    onChange(toLocal(next));
  };
  const setHour = (n, isPm) => change((d) => d.setHours((n % 12) + (isPm ? 12 : 0)));

  return (
    <div className='flex gap-2' role='group' aria-label='When'>
      <Button type='button' variant='outline' className='flex-1' onClick={() => setOpen('date')}>
        <CalendarDays /> {date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
      </Button>
      <Button
        type='button'
        variant='outline'
        onClick={() => {
          setMode('hour');
          setOpen('time');
        }}
      >
        <Clock /> {hour}:{pad(minute)} {pm ? 'PM' : 'AM'}
      </Button>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent centered className='max-h-[80vh] w-fit overflow-y-auto p-5'>
          <DialogTitle className='sr-only'>{open === 'date' ? 'Pick a date' : 'Pick a time'}</DialogTitle>
          {open === 'date' && (
            <DayPicker
              mode='single'
              required
              autoFocus
              selected={date}
              defaultMonth={date}
              disabled={{ before: new Date() }}
              style={{ '--rdp-accent-color': 'var(--accent)', '--rdp-accent-background-color': 'var(--s2)' }}
              onSelect={(day) => {
                change((d) => d.setFullYear(day.getFullYear(), day.getMonth(), day.getDate()));
                setOpen(null);
              }}
            />
          )}
          {open === 'time' && (
            <div className='flex w-64 flex-col gap-4'>
              <div className='flex items-center justify-center gap-1.5 text-2xl tabular-nums'>
                <Toggle on={mode === 'hour'} onClick={() => setMode('hour')}>{hour}</Toggle>
                <span>:</span>
                <Toggle on={mode === 'minute'} onClick={() => setMode('minute')}>{pad(minute)}</Toggle>
                <div className='ml-3 flex flex-col gap-1 text-xs'>
                  <Toggle on={!pm} onClick={() => setHour(hour, false)}>AM</Toggle>
                  <Toggle on={pm} onClick={() => setHour(hour, true)}>PM</Toggle>
                </div>
              </div>
              <ClockDial
                mode={mode}
                value={mode === 'hour' ? hour : minute}
                onChange={(n) => (mode === 'hour' ? setHour(n, pm) : change((d) => d.setMinutes(n)))}
                // after the hour, move on to minutes
                onDone={() => (mode === 'hour' ? setMode('minute') : setOpen(null))}
              />
              <Button type='button' onClick={() => setOpen(null)}>Done</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
