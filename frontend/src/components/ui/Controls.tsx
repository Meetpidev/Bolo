import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
}

export function Select({ label, options, placeholder, className = '', id, ...rest }: SelectProps) {
  const selectId = id || (label ? `sel-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs font-bold uppercase tracking-widest text-[#0b3fd9]">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 py-2 text-sm font-semibold text-[#17181a] focus:outline-none focus:ring-2 focus:ring-[#0b3fd9] ${className}`}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function Switch({ checked, onChange, label, disabled = false, ariaLabel }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || 'Toggle'}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9] rounded-full"
    >
      <span
        className={`relative inline-flex h-7 w-12 items-center rounded-full border-[1.5px] border-[#17181a] transition-colors ${
          checked ? 'bg-emerald-500' : 'bg-[#fbf8ef]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white border-[1.5px] border-[#17181a] transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
      {label && <span className="text-sm font-semibold text-[#17181a]">{label}</span>}
    </button>
  );
}

interface ChipInputProps {
  label?: string;
  value: string; // comma-separated string
  onChange: (next: string) => void;
  placeholder?: string;
}

export function ChipInput({ label, value, onChange, placeholder = 'Add idea and press Enter...' }: ChipInputProps) {
  const [draft, setDraft] = useState('');
  const chips = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const commitDraft = () => {
    const clean = draft.trim().replace(/,+$/, '');
    if (!clean) return;
    const next = [...chips, ...clean.split(',').map((s) => s.trim()).filter(Boolean)];
    onChange(next.join(', '));
    setDraft('');
  };

  const removeAt = (idx: number) => {
    const next = chips.filter((_, i) => i !== idx);
    onChange(next.join(', '));
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-bold uppercase tracking-widest text-[#0b3fd9]">{label}</label>}
      <div className="min-h-[48px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3 py-2 flex flex-wrap items-center gap-2 focus-within:ring-2 focus-within:ring-[#0b3fd9]">
        {chips.map((chip, idx) => (
          <span
            key={`${chip}-${idx}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#e0e9ff] border border-[#17181a] px-3 py-1 text-xs font-bold text-[#17181a]"
          >
            {chip}
            <button
              type="button"
              onClick={() => removeAt(idx)}
              aria-label={`Remove ${chip}`}
              className="hover:text-rose-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Backspace' && !draft && chips.length > 0) {
              removeAt(chips.length - 1);
            }
          }}
          onBlur={commitDraft}
          placeholder={chips.length === 0 ? placeholder : 'Add another...'}
          className="flex-1 min-w-[140px] bg-transparent text-sm text-[#17181a] focus:outline-none py-1"
        />
      </div>
    </div>
  );
}

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, onPageChange }: PaginationProps) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-4 pt-4 flex-wrap">
      <p className="text-xs font-semibold text-[#17181a]/70 tabular-nums">
        Page {page} of {totalPages} · {total} total
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="min-h-[38px] px-3.5 rounded-full border-[1.5px] border-[#17181a] bg-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[#e0e9ff] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="min-h-[38px] px-3.5 rounded-full border-[1.5px] border-[#17181a] bg-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[#e0e9ff] cursor-pointer"
        >
          Next <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
      <div className="divide-y divide-[#17181a]/10">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-5 py-4 flex items-center gap-4 animate-pulse">
            {Array.from({ length: cols }).map((__, c) => (
              <div
                key={c}
                className={`h-4 rounded-full bg-[#e0e9ff]/70 ${c === 0 ? 'w-10' : c === 1 ? 'flex-1' : 'w-20'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
