import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './primitives.css';

/* ---- Card ---------------------------------------------------------------- */

export function Card({
  title,
  action,
  children,
  padded = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  padded?: boolean;
}) {
  return (
    <section className="card" data-padded={padded ? '' : undefined}>
      {(title || action) && (
        <header className="card__head">
          {title && <h2 className="card__title">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/* ---- Button -------------------------------------------------------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
  block?: boolean;
};

export function Button({
  variant = 'secondary',
  size = 'md',
  block = false,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={['btn', `btn--${variant}`, `btn--${size}`, block ? 'btn--block' : '', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  );
}

/** A square button carrying only an icon. Always needs an accessible label. */
export function IconButton({
  label,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      className={['icon-btn', className].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ---- Stat ---------------------------------------------------------------- */

/**
 * A number with its label.
 *
 * Figures are tabular so digits never shift as a rating ticks, and the delta is
 * coloured by direction rather than needing a sign to be read.
 */
export function Stat({
  label,
  value,
  delta,
  size = 'md',
}: {
  label: ReactNode;
  value: number | string;
  delta?: number | undefined;
  size?: 'md' | 'lg';
}) {
  const formatted = typeof value === 'number' ? new Intl.NumberFormat().format(value) : value;
  return (
    <div className="stat" data-size={size}>
      <span className="stat__label">{label}</span>
      <span className="stat__row">
        <span className="stat__value tabular">{formatted}</span>
        {delta !== undefined && delta !== 0 && (
          <span className="stat__delta tabular" data-dir={delta > 0 ? 'up' : 'down'}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}
          </span>
        )}
      </span>
    </div>
  );
}

/* ---- Segmented ----------------------------------------------------------- */

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="segmented__option"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ---- Chip ---------------------------------------------------------------- */

export function Chip({ children, tone }: { children: ReactNode; tone?: 'accent' | 'bad' }) {
  return (
    <span className="chip" data-tone={tone}>
      {children}
    </span>
  );
}

/* ---- Toggle -------------------------------------------------------------- */

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toggle">
      <span className="toggle__label">{label}</span>
      <input
        type="checkbox"
        className="toggle__input"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
    </label>
  );
}
