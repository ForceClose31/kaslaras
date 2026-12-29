import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { IconClose } from './Icons';

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg'
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);

    const timer = window.setTimeout(() => {
      const firstInput = dialogRef.current?.querySelector<HTMLElement>(
        'input, select, textarea, button:not([data-close-btn])'
      );
      firstInput?.focus();
    }, 30);

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
          />
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ boxShadow: 'var(--shadow-overlay)' }}
            className={`relative z-10 w-full ${maxWidth} max-h-[90dvh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-control)] rounded-t-[6px] sm:rounded-[6px]`}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] ledger-rule-top">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
              <button
                type="button"
                data-close-btn
                onClick={onClose}
                aria-label="Tutup dialog"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-well)] hover:text-[var(--text-primary)]"
              >
                <IconClose />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function LoadingState({ label = 'Memuat catatan kas...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[6px] p-6"
    >
      <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
        <span className="inline-block w-4 h-4 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="border border-[var(--danger)] bg-[var(--danger-soft)] rounded-[6px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div>
        <p className="text-sm font-semibold text-[var(--danger)]">Gagal memuat data</p>
        <p className="text-sm text-[var(--text-primary)] mt-1">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 py-2 rounded-[4px] border border-[var(--danger)] text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-surface)] shrink-0"
        >
          Coba Lagi
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[6px] p-6 sm:p-8 ledger-rule-top">
      <h3 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-sm text-[var(--text-muted)] mt-2 max-w-xl">{description}</p>
      {action && <div className="mt-5 flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}

export function StatusTag({
  tone,
  label
}: {
  tone: 'ok' | 'warn' | 'danger' | 'neutral';
  label: string;
}) {
  const styles = {
    ok: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]',
    warn: 'bg-[var(--caution-soft)] text-[var(--caution)] border-[var(--caution)]',
    danger: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]',
    neutral: 'bg-[var(--bg-well)] text-[var(--text-muted)] border-[var(--border-subtle)]'
  }[tone];

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium border rounded-[2px] ${styles}`}>
      {label}
    </span>
  );
}

export const fieldClass =
  'w-full min-h-[44px] px-3 py-2 bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-control)] rounded-[4px] text-sm placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]';

export const btnPrimaryClass =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-sm rounded-[4px] hover:opacity-90 active:scale-[0.99] transition-transform';

export const btnSecondaryClass =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-control)] font-medium text-sm rounded-[4px] hover:bg-[var(--bg-well)] active:scale-[0.99] transition-transform';
