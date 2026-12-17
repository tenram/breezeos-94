import { Activity, HardDrive, Image, Users, Sliders, Terminal, Music } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// Presentation mapping from the registry's icon key to a rendered component.
const ICONS: Record<string, LucideIcon> = {
  activity: Activity,
  'hard-drive': HardDrive,
  image: Image,
  users: Users,
  sliders: Sliders,
  terminal: Terminal,
  music: Music,
};

export function appIcon(key: string): LucideIcon {
  return ICONS[key] ?? Activity;
}