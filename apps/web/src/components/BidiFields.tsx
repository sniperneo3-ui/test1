import type { InputHTMLAttributes, ReactNode } from 'react';

export function BidiText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <bdi dir="ltr" className={`bidi-isolated ${className}`}>{children}</bdi>;
}

export function OtpCodeInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'dir' | 'inputMode' | 'type'>) {
  return (
    <input
      {...props}
      dir="ltr"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      className={`tabular-bidi ${props.className ?? ''}`}
    />
  );
}
