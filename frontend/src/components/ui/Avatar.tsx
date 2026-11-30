import React from 'react';
import {
  Sprout,
  Rocket,
  Sun,
  Flower2,
  Bird,
  Cat,
  Leaf,
  Calculator,
  BookOpen,
  FlaskConical,
  Globe,
  Landmark,
  Atom,
  Languages,
  HeartPulse,
  Compass,
  Briefcase,
  Cpu,
} from 'lucide-react';
import type { AvatarKey, LanguageCode } from '../../types.ts';
import { LANGUAGES } from '../../lib/i18n.ts';

export const AVATAR_OPTIONS: Array<{
  key: AvatarKey;
  label: string;
  bg: string;
  iconColor: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'sprout', label: 'Sprout', bg: 'bg-emerald-200', iconColor: 'text-emerald-900', Icon: Sprout },
  { key: 'rocket', label: 'Rocket', bg: 'bg-[#e0e9ff]', iconColor: 'text-[#0b3fd9]', Icon: Rocket },
  { key: 'sun', label: 'Sun', bg: 'bg-amber-200', iconColor: 'text-amber-900', Icon: Sun },
  { key: 'flower', label: 'Flower', bg: 'bg-rose-200', iconColor: 'text-rose-900', Icon: Flower2 },
  { key: 'bird', label: 'Bird', bg: 'bg-sky-200', iconColor: 'text-sky-900', Icon: Bird },
  { key: 'cat', label: 'Cat', bg: 'bg-violet-200', iconColor: 'text-violet-900', Icon: Cat },
];

export function Avatar({
  avatar,
  size = 'md',
}: {
  avatar: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const found = AVATAR_OPTIONS.find((a) => a.key === avatar) ?? AVATAR_OPTIONS[0];
  const Icon = found.Icon;
  const dims =
    size === 'sm'
      ? 'w-10 h-10'
      : size === 'md'
        ? 'w-14 h-14'
        : size === 'lg'
          ? 'w-16 h-16'
          : 'w-20 h-20';
  const iconDims =
    size === 'sm'
      ? 'w-5 h-5'
      : size === 'md'
        ? 'w-7 h-7'
        : size === 'lg'
          ? 'w-8 h-8'
          : 'w-10 h-10';

  return (
    <div
      className={`${dims} rounded-full border-[1.5px] border-[#17181a] ${found.bg} ${found.iconColor} flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Icon className={iconDims} />
    </div>
  );
}

export const SUBJECT_ICONS: Array<{
  name: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { name: 'Leaf', Icon: Leaf },
  { name: 'Calculator', Icon: Calculator },
  { name: 'BookOpen', Icon: BookOpen },
  { name: 'FlaskConical', Icon: FlaskConical },
  { name: 'Globe', Icon: Globe },
  { name: 'Landmark', Icon: Landmark },
  { name: 'Atom', Icon: Atom },
  { name: 'Languages', Icon: Languages },
  { name: 'HeartPulse', Icon: HeartPulse },
  { name: 'Compass', Icon: Compass },
  { name: 'Briefcase', Icon: Briefcase },
  { name: 'Cpu', Icon: Cpu },
];

export const SUBJECT_COLORS: Array<{
  name: string;
  bg: string;
  text: string;
}> = [
  { name: 'emerald', bg: 'bg-emerald-100', text: 'text-emerald-900' },
  { name: 'blue', bg: 'bg-[#e0e9ff]', text: 'text-[#0b3fd9]' },
  { name: 'amber', bg: 'bg-amber-100', text: 'text-amber-900' },
  { name: 'rose', bg: 'bg-rose-100', text: 'text-rose-900' },
  { name: 'violet', bg: 'bg-violet-100', text: 'text-violet-900' },
  { name: 'teal', bg: 'bg-teal-100', text: 'text-teal-900' },
  { name: 'orange', bg: 'bg-orange-100', text: 'text-orange-900' },
  { name: 'indigo', bg: 'bg-indigo-100', text: 'text-indigo-900' },
];

export function SubjectIconBadge({
  icon,
  color,
  size = 'md',
}: {
  icon: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconEntry = SUBJECT_ICONS.find((i) => i.name === icon) ?? SUBJECT_ICONS[2];
  const colorEntry = SUBJECT_COLORS.find((c) => c.name === color) ?? SUBJECT_COLORS[1];
  const Icon = iconEntry.Icon;
  const dims = size === 'sm' ? 'w-10 h-10 rounded-xl' : size === 'lg' ? 'w-16 h-16 rounded-2xl' : 'w-12 h-12 rounded-2xl';
  const iconSize = size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  return (
    <div
      className={`${dims} ${colorEntry.bg} ${colorEntry.text} border-[1.5px] border-[#17181a] flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Icon className={iconSize} />
    </div>
  );
}

export function LanguagePills({
  value,
  onChange,
  compact = false,
}: {
  value: LanguageCode;
  onChange: (lang: LanguageCode) => void;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Language selector">
      {LANGUAGES.map((l) => {
        const active = value === l.code;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => onChange(l.code)}
            aria-pressed={active}
            className={`rounded-full border-[1.5px] border-[#17181a] font-bold transition-transform active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9] ${
              compact ? 'min-h-[42px] px-4 text-sm' : 'min-h-[48px] px-5 text-base'
            } ${active ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'}`}
          >
            {l.native}
          </button>
        );
      })}
    </div>
  );
}
