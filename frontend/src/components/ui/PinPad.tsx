import React, { useEffect } from 'react';
import { Delete } from 'lucide-react';

interface PinPadProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  disabled?: boolean;
}

export function PinPad({ value, onChange, onComplete, disabled = false }: PinPadProps) {
  const pushDigit = (digit: string) => {
    if (disabled || value.length >= 4) return;
    const next = value + digit;
    onChange(next);
    if (next.length === 4 && onComplete) {
      onComplete(next);
    }
  };

  const backspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  // Keyboard digit support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <div className="w-full max-w-[300px] mx-auto space-y-6">
      {/* 4 PIN dots */}
      <div className="flex items-center justify-center gap-4" aria-label={`PIN entered: ${value.length} of 4 digits`}>
        {[0, 1, 2, 3].map((i) => {
          const filled = i < value.length;
          return (
            <div
              key={i}
              className={`w-12 h-12 rounded-2xl border-[1.5px] border-[#17181a] flex items-center justify-center transition-colors ${
                filled ? 'bg-[#0b3fd9]' : 'bg-white'
              }`}
            >
              {filled && <span className="w-3.5 h-3.5 rounded-full bg-white" />}
            </div>
          );
        })}
      </div>

      {/* Big tactile keypad */}
      <div className="grid grid-cols-3 gap-3">
        {keys.map((k, idx) => {
          if (k === '') return <div key={`empty-${idx}`} />;
          if (k === 'del') {
            return (
              <button
                key="del"
                type="button"
                disabled={disabled || value.length === 0}
                onClick={backspace}
                aria-label="Delete last digit"
                className="min-h-[62px] rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] text-[#17181a] flex items-center justify-center active:scale-[0.97] transition-transform disabled:opacity-40 cursor-pointer"
              >
                <Delete className="w-6 h-6" />
              </button>
            );
          }
          return (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => pushDigit(k)}
              aria-label={`Digit ${k}`}
              className="min-h-[62px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#fffde8] text-2xl font-extrabold text-[#17181a] tabular-nums active:scale-[0.97] transition-transform disabled:opacity-40 cursor-pointer"
            >
              {k}
            </button>
          );
        })}
      </div>
    </div>
  );
}
