import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useTheme } from '../lib/theme.jsx';

// Ctrl/Cmd+K: jump to any page or run a quick action. `groups` is Layout's NAV.
export default function CommandPalette({ open, setOpen, groups, onLogout }) {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const run = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder='Go to a page or run an action…' />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {groups.map((g) => (
          <CommandGroup key={g.label} heading={g.label}>
            {g.items.map(({ to, icon: Icon, label }) => (
              <CommandItem key={to} value={`${g.label} ${label}`} onSelect={run(() => navigate(to))}>
                <Icon /> {label}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        <CommandGroup heading='Actions'>
          <CommandItem onSelect={run(toggle)}>
            {theme === 'dark' ? <Sun /> : <Moon />} Switch to {theme === 'dark' ? 'light' : 'dark'} theme
          </CommandItem>
          <CommandItem onSelect={run(onLogout)}>
            <LogOut /> Sign out
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
