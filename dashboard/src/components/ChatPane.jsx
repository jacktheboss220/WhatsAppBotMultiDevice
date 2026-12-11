import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, MessageSquare, Paperclip, SendHorizontal, X } from 'lucide-react';
import { useToast } from '../App.jsx';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import Avatar from '@/components/Avatar';

const MAX_BYTES = 7 * 1024 * 1024; // server cap; request body limit is 10 MB JSON

const readBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = () => reject(new Error('Could not read file'));
    r.readAsDataURL(file);
  });

const fmtTime = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

// Chat-style pane: header, messages sent this session, composer bar.
// `jid` only keys the thread. `onSend(text, media)` does the sending and may return a note
// (e.g. broadcast result) shown under the bubble.
export default function ChatPane({ jid, name, sub, onSend, attach = true, disabled = false }) {
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const fileInput = useRef(null);
  const thread = useRef(null);

  const preview = useMemo(
    () => (file?.type.startsWith('image/') ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const sent = useMemo(() => history.filter((h) => h.jid === jid), [history, jid]);
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: 'smooth' });
  }, [sent.length]);

  function clearFile() {
    setFile(null);
    if (fileInput.current) fileInput.current.value = '';
  }

  function pick(e) {
    const f = e.target.files[0];
    if (f && f.size > MAX_BYTES) {
      toast('File too large (max 7 MB)', false);
      return clearFile();
    }
    setFile(f || null);
  }

  const text = message.trim();
  const canSend = !sending && !disabled && jid && (text || file);

  async function handleSend() {
    if (!canSend) return;
    setSending(true);
    try {
      const media = file && {
        data: await readBase64(file),
        mimetype: file.type || 'application/octet-stream',
        filename: file.name,
      };
      const note = await onSend(text, media);
      setHistory((prev) => [
        ...prev,
        { jid, msg: text, file: file?.name, image: preview, note, ts: Date.now() },
      ]);
      setMessage('');
      setFile(null); // keep the object URL alive: the sent bubble still shows it
      if (fileInput.current) fileInput.current.value = '';
    } catch (err) {
      toast(err.message, false);
    } finally {
      setSending(false);
    }
  }

  if (!jid)
    return (
      <div className='flex h-full flex-col items-center justify-center gap-2 text-soft'>
        <MessageSquare className='size-10 opacity-40' />
        <p className='text-sm'>Select a recipient to start</p>
      </div>
    );

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='flex items-center gap-3 border-b border-line px-4 py-3'>
        <Avatar name={name || jid} />
        <div className='min-w-0'>
          <p className='truncate text-sm font-semibold'>{name || jid}</p>
          <p className='truncate font-mono text-xs text-soft'>{sub ?? jid}</p>
        </div>
      </div>

      <div ref={thread} className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4'>
        {sent.length === 0 && (
          <p className='m-auto text-sm text-soft'>Messages you send this session appear here.</p>
        )}
        {sent.map((h, i) => (
          <div
            key={i}
            className='ml-auto flex max-w-[80%] flex-col gap-1 rounded-2xl rounded-br-sm bg-accent/15 px-3 py-2'
          >
            {h.image ? (
              <img src={h.image} alt='' className='max-h-48 rounded-lg object-cover' />
            ) : (
              h.file && (
                <span className='flex items-center gap-1.5 text-xs text-accent'>
                  <FileText className='size-3.5' /> {h.file}
                </span>
              )
            )}
            {h.msg && <p className='whitespace-pre-wrap break-words text-sm'>{h.msg}</p>}
            <span className='self-end text-[0.65rem] text-soft'>
              {h.note && `${h.note} · `}
              {fmtTime(h.ts)}
            </span>
          </div>
        ))}
      </div>

      <div className='border-t border-line p-3'>
        {file && (
          <div className='mb-2 flex items-center gap-3 rounded-lg border border-line-hi bg-s2 p-2'>
            {preview ? (
              <img src={preview} alt='' className='size-10 rounded object-cover' />
            ) : (
              <span className='grid size-10 place-items-center rounded bg-s3 text-soft'>
                <FileText className='size-5' />
              </span>
            )}
            <div className='min-w-0 flex-1'>
              <p className='truncate text-sm'>{file.name}</p>
              <p className='text-xs text-soft'>{(file.size / 1024).toFixed(0)} KB</p>
            </div>
            <Button variant='ghost' size='icon' onClick={clearFile} aria-label='Remove file'>
              <X />
            </Button>
          </div>
        )}
        <div className='flex items-end gap-2'>
          <input ref={fileInput} type='file' onChange={pick} className='hidden' />
          {attach && (
            <Button
              variant='ghost'
              size='icon'
              onClick={() => fileInput.current.click()}
              aria-label='Attach file'
            >
              <Paperclip />
            </Button>
          )}
          <Textarea
            rows={1}
            className='max-h-32 min-h-9 flex-1 resize-none'
            placeholder={file ? 'Add a caption…' : 'Type a message…  (Ctrl+Enter to send)'}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && handleSend()}
          />
          <Button size='icon' onClick={handleSend} disabled={!canSend} aria-label='Send'>
            <SendHorizontal />
          </Button>
        </div>
      </div>
    </div>
  );
}
