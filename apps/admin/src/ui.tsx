import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { Search, X } from 'lucide-react'
import type { DayPoint } from './data'

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

export const formatDate = (iso: string) => {
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? iso : dateFormat.format(parsed)
}

export function relativeTime(iso: string) {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return iso
  const minutes = Math.round((Date.now() - then) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  const weeks = Math.round(days / 7)
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'} ago`
  const months = Math.round(days / 30)
  return `${months} month${months === 1 ? '' : 's'} ago`
}

export const number = (value: number) => Number(value || 0).toLocaleString('en-IN')

export function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const escape = (cell: string | number) => `"${String(cell).replace(/"/g, '""')}"`
  const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

type Toast = { id: number; message: string }
const ToastContext = createContext<(message: string) => void>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const notify = useCallback((message: string) => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { id, message }])
    window.setTimeout(
      () => setToasts((current) => current.filter((item) => item.id !== id)),
      3400,
    )
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[80] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="animate-pop pointer-events-auto max-w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-[14px] font-medium text-ink shadow-[var(--shadow-pop)]"
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div>
        <p className="label">{eyebrow}</p>
        <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-[14.5px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

export type BadgeTone = 'brand' | 'positive' | 'warning' | 'negative' | 'neutral'

const badgeToneClass: Record<BadgeTone, string> = {
  brand: 'border-brand/25 bg-brand-soft text-brand-ink',
  positive: 'border-positive/20 bg-positive-soft text-positive',
  warning: 'border-warning/25 bg-warning-soft text-warning',
  negative: 'border-negative/25 bg-negative-soft text-negative',
  neutral: 'border-line bg-surface-2 text-ink-soft',
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold leading-5 whitespace-nowrap ${badgeToneClass[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export const statusTone = (status: string): BadgeTone =>
  status === 'Published' || status === 'Active' || status === 'Sent' || status === 'available'
    ? 'positive'
    : status === 'Draft' || status === 'Invited' || status === 'Paused' || status === 'scheduled'
      ? 'warning'
      : status === 'Suspended' || status === 'Archived' || status === 'Expired'
        ? 'negative'
        : 'neutral'

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
        checked ? 'border-brand bg-brand' : 'border-line-strong bg-surface-3'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
}) {
  return (
    <div className="relative w-full min-w-0 flex-1 sm:min-w-[210px] sm:max-w-xs">
      <Search
        size={15}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field h-10 pl-9 pr-3 text-[14px]"
      />
    </div>
  )
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (next: T) => void
  options: readonly T[] | readonly { value: T; label: string }[]
  label: string
}) {
  const items = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option } : option,
  )
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className="field h-10 w-full min-w-0 py-0 pr-8 text-[14px] sm:w-auto sm:min-w-[140px]"
    >
      {items.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </select>
  )
}

export function Progress({
  value,
  tone = 'brand',
}: {
  value: number
  tone?: 'brand' | 'positive' | 'warning'
}) {
  const barTone =
    tone === 'positive' ? 'bg-positive' : tone === 'warning' ? 'bg-warning' : 'bg-brand'
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${barTone}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}

export function Sparkline({
  values,
  tone = 'brand',
}: {
  values: number[]
  tone?: 'brand' | 'positive' | 'warning'
}) {
  if (!values.length) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const points = values
    .map((val, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 100
      const y = 26 - ((val - min) / span) * 22
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  const stroke =
    tone === 'positive'
      ? 'var(--positive)'
      : tone === 'warning'
        ? 'var(--warning)'
        : 'var(--brand)'
  return (
    <svg viewBox="0 0 100 28" className="h-7 w-full overflow-visible" aria-hidden>
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  )
}

export function Bars({ points }: { points: DayPoint[] }) {
  if (!points.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-line bg-surface-2/40 text-[13px] text-muted">
        No daily practice metrics recorded in database yet.
      </div>
    )
  }
  const max = Math.max(1, ...points.map((p) => p.attempts))
  return (
    <div
      className="flex h-44 items-end gap-1.5 pt-4"
      role="img"
      aria-label="Daily practice attempts chart"
    >
      {points.map((point) => {
        const pct = Math.max(8, Math.round((point.attempts / max) * 100))
        return (
          <div
            key={point.date}
            className="group relative flex h-full flex-1 flex-col justify-end"
            title={`${formatDate(point.date)}: ${number(point.attempts)} attempts · ${point.learners} active learners`}
          >
            <div
              className="w-full rounded-t-md bg-brand/80 transition group-hover:bg-brand"
              style={{ height: `${pct}%` }}
            />
          </div>
        )
      })}
    </div>
  )
}

export function Drawer({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button
        type="button"
        className="animate-fade fixed inset-0 bg-black/60 backdrop-blur-[2px]"
        aria-label="Close panel"
        onClick={onClose}
      />
      <div
        className={`animate-pop relative z-10 flex h-dvh w-full flex-col border-l border-line bg-surface shadow-[var(--shadow-pop)] ${
          wide ? 'max-w-3xl' : 'max-w-xl'
        }`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-[19px] font-semibold text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[13.5px] text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-4 py-3 sm:px-6 sm:py-3.5 [&>*]:min-w-0">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  maxWidth = 'max-w-xl',
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  maxWidth?: string
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        className="animate-fade fixed inset-0 bg-black/60 backdrop-blur-[2px]"
        aria-label="Close modal"
        onClick={onClose}
      />
      <div
        className={`animate-pop relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-pop)] ${maxWidth}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-[19px] font-semibold text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[13.5px] text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-4 py-3 sm:px-6 sm:py-3.5 [&>*]:min-w-0">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  )
}
