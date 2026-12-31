import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        className={`relative bg-white rounded-xl shadow-xl w-full ${
          wide ? 'max-w-2xl' : 'max-w-md'
        } max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 sticky top-0 bg-white rounded-t-xl">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            title="Close"
            className="p-1 rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700 focus:outline-none focus-visible:ring-2"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="rounded-full bg-gray-100 p-4 text-gray-400">{icon}</div>
      <h3 className="mt-4 text-sm font-semibold text-gray-900">{title}</h3>
      {hint && <p className="mt-1 text-sm text-gray-500 max-w-sm">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-gray-700" />
      {label && <p className="text-sm text-gray-500">{label}</p>}
    </div>
  );
}

export function useToast() {
  const [message, setMessage] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const show = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setMessage({ text, kind });
    window.setTimeout(() => setMessage(null), 4000);
  };
  const node = message ? (
    <div
      className={`fixed bottom-4 right-4 z-[60] rounded-lg px-4 py-3 text-sm shadow-lg ${
        message.kind === 'ok'
          ? 'bg-gray-900 text-white'
          : 'bg-red-600 text-white'
      }`}
    >
      {message.text}
    </div>
  ) : null;
  return { show, node };
}

export interface SegmentedTabItem<T extends string> {
  key: T;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  items: SegmentedTabItem<T>[];
  value: T;
  onChange: (key: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const enabled = items.map((item, i) => ({ item, i })).filter(({ item }) => !item.disabled);
    if (enabled.length === 0) return;
    const pos = enabled.findIndex(({ i }) => i === idx);
    let targetPos = -1;
    if (e.key === 'ArrowRight') targetPos = (pos + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') targetPos = (pos - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') targetPos = 0;
    else if (e.key === 'End') targetPos = enabled.length - 1;
    if (targetPos < 0) return;
    e.preventDefault();
    const target = enabled[targetPos];
    onChange(target.item.key);
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[target.i]?.focus();
  };

  return (
    <div ref={listRef} role="tablist" aria-label={ariaLabel} className={`segmented-tabs ${className}`}>
      {items.map((item, idx) => {
        const selected = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.key)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="segmented-tab"
          >
            {item.icon}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="segmented-tab-count" aria-label={`${item.count} items`}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function FilterChip({
  label,
  count,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  count?: number;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className="filter-chip"
    >
      <span>{label}</span>
      {count !== undefined && <span className="filter-chip-count">{count}</span>}
    </button>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={busy ? () => undefined : onCancel} title={title}>
      <div className="space-y-5">
        <p className="text-sm leading-relaxed text-stone-600">{message}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={destructive ? 'btn-danger' : 'btn-primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
