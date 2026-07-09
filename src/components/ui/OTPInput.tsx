import React, { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface OTPInputProps {
  length?: number;
  onComplete: (otp: string) => void;
  className?: string;
}

export const OTPInput: React.FC<OTPInputProps> = ({ length = 6, onComplete, className }) => {
  const [values, setValues] = useState<string[]>(Array(length).fill(''));
  const inputsRef = useRef<HTMLInputElement[]>([]);

  const handleChange = (index: number, val: string) => {
    const newVal = val.replace(/\D/g, '').slice(-1); // only digits allowed, keep last character
    const newValues = [...values];
    newValues[index] = newVal;
    setValues(newValues);

    if (newVal !== '' && index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }

    const joined = newValues.join('');
    if (joined.length === length) {
      onComplete(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (values[index] === '' && index > 0) {
        const newValues = [...values];
        newValues[index - 1] = '';
        setValues(newValues);
        inputsRef.current[index - 1]?.focus();
      } else {
        const newValues = [...values];
        newValues[index] = '';
        setValues(newValues);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    const newValues = [...values];
    for (let i = 0; i < pasteData.length; i++) {
      newValues[i] = pasteData[i];
    }
    setValues(newValues);
    const targetFocusIndex = Math.min(pasteData.length, length - 1);
    inputsRef.current[targetFocusIndex]?.focus();

    if (pasteData.length === length) {
      onComplete(pasteData);
    }
  };

  return (
    <div className={cn('flex items-center gap-2 justify-center', className)}>
      {values.map((val, idx) => (
        <input
          key={idx}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          value={val}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          ref={(el) => {
            if (el) inputsRef.current[idx] = el;
          }}
          className="w-12 h-12 text-center text-lg font-bold border rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary border-slate-300 bg-white"
          aria-label={`Digit ${idx + 1}`}
        />
      ))}
    </div>
  );
};
