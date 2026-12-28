// Searchable multi-select of users and groups, on the shadcn Command component.
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

// picked: [{ jid, name }]. users arrive already filtered by the server; groups are filtered here.
export default function RecipientPicker({ search, onSearch, users, groups, picked, onToggle }) {
  const [open, setOpen] = useState(false);
  const q = search.trim().toLowerCase();
  const found = groups
    .filter((g) => !q || (g.grpName || '').toLowerCase().includes(q) || g._id.includes(q))
    .slice(0, 20);
  const custom = q.includes('@') && !found.some((g) => g._id === q) && !users.some((u) => u._id === q);

  const item = (jid, name) => (
    <CommandItem key={jid} value={jid} onSelect={() => onToggle({ jid, name })}>
      <span className='truncate'>{name}</span>
      {picked.some((r) => r.jid === jid) && <Check className='ml-auto shrink-0' />}
    </CommandItem>
  );

  return (
    <div className='flex flex-col gap-2'>
      <Command
        shouldFilter={false}
        className='rounded-lg border border-line-hi [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted [&_input]:h-9'
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <CommandInput
          aria-label='Search users and groups'
          placeholder='Search name, or paste a JID'
          value={search}
          onValueChange={(v) => {
            onSearch(v);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
        />
        {open && (
          // keeps focus in the input, so picking several does not close the list
          <div onMouseDown={(e) => e.preventDefault()}>
            <CommandList>
              <CommandEmpty>Nothing found.</CommandEmpty>
              {custom && <CommandGroup>{item(q, `Use ${q}`)}</CommandGroup>}
              {users.length > 0 && (
                <CommandGroup heading='Users (DM)'>{users.map((u) => item(u._id, u.username || u._id))}</CommandGroup>
              )}
              {found.length > 0 && (
                <CommandGroup heading='Groups'>{found.map((g) => item(g._id, g.grpName || g._id))}</CommandGroup>
              )}
            </CommandList>
          </div>
        )}
      </Command>
      {picked.length > 0 && (
        <div className='flex flex-wrap gap-1.5'>
          {picked.map((r) => (
            <Badge key={r.jid} variant='secondary'>
              {r.name}
              <button type='button' aria-label={`Remove ${r.name}`} onClick={() => onToggle(r)}>
                <X className='size-3' />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
