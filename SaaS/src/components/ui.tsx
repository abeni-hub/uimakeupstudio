import { useState, type ReactNode } from 'react';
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
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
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
