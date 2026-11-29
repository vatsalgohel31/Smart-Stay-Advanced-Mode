import { useRef } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  label: string;
  idPrefix?: string;
  disabled?: boolean;
}

export function OtpCodeInput({
  value,
  onChange,
  length = 6,
  label,
  idPrefix = 'code-box',
  disabled = false,
}: OtpCodeInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const clean = value.replace(/\D/g, '').slice(0, length);
  const digits = Array.from({ length }, (_, idx) => clean[idx] ?? '');

  const setCharAt = (idx: number, char: string) => {
    const arr = [...digits];
    arr[idx] = char;
    onChange(arr.join('').replace(/\D/g, ''));
  };

  const handleChange = (idx: number, raw: string) => {
    const numeric = raw.replace(/\D/g, '');
    if (!numeric) {
      setCharAt(idx, '');
      return;
    }

    if (numeric.length > 1) {
      // Handle autofill or pasting multiple digits
      const merged = (clean.slice(0, idx) + numeric).slice(0, length);
      onChange(merged);
      const nextIndex = Math.min(idx + numeric.length, length - 1);
      inputRefs.current[nextIndex]?.focus();
      return;
    }

    setCharAt(idx, numeric);
    if (idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        e.preventDefault();
        setCharAt(idx, '');
      } else if (idx > 0) {
        e.preventDefault();
        setCharAt(idx - 1, '');
        inputRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      e.preventDefault();
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      const target = Math.min(pasted.length, length - 1);
      inputRefs.current[target]?.focus();
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </legend>
      <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            id={`${idPrefix}-${idx}`}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            disabled={disabled}
            aria-label={`${label} digit ${idx + 1}`}
            value={digit}
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono h-13 w-full rounded-xl border border-slate-200 bg-white/95 text-center text-xl font-bold text-slate-900 shadow-xs transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/25 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/90 dark:text-white dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25 sm:h-14 sm:text-2xl"
          />
        ))}
      </div>
    </fieldset>
  );
}
