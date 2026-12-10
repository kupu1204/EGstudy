import { ChevronLeft } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function PageHeader({ title, sub, back, right }: { title: string; sub?: string; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-20 bg-canvas/90 backdrop-blur dark:bg-night/90">
      <div className="mx-auto flex min-h-[56px] max-w-2xl items-center gap-1 px-3">
        {back && (
          <button
            aria-label="뒤로"
            className="-ml-1 flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
            onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <div className={cx('min-w-0 flex-1', !back && 'pl-1')}>
          <h1 className="truncate text-lg font-bold">{title}</h1>
          {sub && <p className="-mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{sub}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('mx-auto max-w-2xl px-4 pb-6', className)}>{children}</main>;
}

export function Bar({ value, color = 'bg-brand', className }: { value: number; color?: string; className?: string }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-brand-100 dark:bg-white/10', className)}>
      <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cx('flex rounded-xl bg-gray-100 p-1 dark:bg-white/5', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-[38px] flex-1 rounded-lg px-2 text-sm font-semibold transition',
            o.value === value ? 'bg-white text-brand shadow-sm dark:bg-night-card dark:text-brand-400' : 'text-gray-500',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center gap-3 py-2 text-left">
      <div className="flex-1">
        <div className="text-[15px] font-medium">{label}</div>
        {desc && <div className="text-xs text-gray-500 dark:text-gray-400">{desc}</div>}
      </div>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-brand' : 'bg-gray-300 dark:bg-white/15')}>
        <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function Chip({ on, onClick, children, className }: { on?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button aria-pressed={on} onClick={onClick} className={cx('chip', on && 'chip-on', className)}>
      {children}
    </button>
  );
}

export function Empty({ icon, title, desc, action }: { icon?: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand dark:bg-brand/20">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {desc && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pb-safe max-h-[85vh] w-full max-w-md animate-fadeup overflow-y-auto rounded-t-3xl bg-white p-5 dark:bg-night-card sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-3 text-lg font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Confirm({
  open,
  title,
  message,
  confirmLabel = '확인',
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-sm text-gray-600 dark:text-gray-300">{message}</div>
      <div className="mt-5 flex gap-2">
        <button className="btn-ghost flex-1" onClick={onClose}>
          취소
        </button>
        <button
          className={cx(danger ? 'btn bg-bad text-white' : 'btn-primary', 'flex-1')}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Section({ title, children, right, className }: { title: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-6', className)}>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[15px] font-bold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Tag({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'ok' | 'bad' | 'gray' }) {
  const c = {
    brand: 'bg-brand-100 text-brand-700 dark:bg-brand/20 dark:text-brand-400',
    ok: 'bg-ok/15 text-green-700 dark:text-green-400',
    bad: 'bg-bad/10 text-bad',
    gray: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300',
  }[tone];
  return <span className={cx('inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold', c)}>{children}</span>;
}

export function Toast({ msg, onDone }: { msg: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <div className="animate-fadeup rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg dark:bg-white dark:text-ink">{msg}</div>
    </div>
  );
}
