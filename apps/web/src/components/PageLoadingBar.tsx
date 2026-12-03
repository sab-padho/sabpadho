import { useEffect, useRef, useState } from 'react'
import { LogoMark } from './brand'
import { useLang } from '../lib/lang'
import { cn } from '../lib/utils'

function useSmoothProgress(active: boolean, routeKey?: string) {
  const [progress, setProgress] = useState<number>(active ? 14 : 0)
  const [visible, setVisible] = useState<boolean>(active)
  const prevRouteRef = useRef<string | undefined>(routeKey)

  useEffect(() => {
    if (active) {
      setVisible(true)
      setProgress((prev) => (prev < 14 || prev >= 100 ? 14 : prev))
      const timer = window.setInterval(() => {
        setProgress((prev) => {
          if (prev >= 92) return prev
          const step = Math.max(1.2, (92 - prev) * 0.14)
          return Math.min(92, prev + step)
        })
      }, 90)
      return () => window.clearInterval(timer)
    }

    // Active finished -> snap to 100% then fade out smoothly
    setProgress(100)
    const hideTimer = window.setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 260)
    return () => window.clearTimeout(hideTimer)
  }, [active])

  // Subtle top bar sweep on route changes when content is already loaded
  useEffect(() => {
    if (routeKey === undefined) return
    if (prevRouteRef.current === routeKey) return
    prevRouteRef.current = routeKey
    if (active) return

    setVisible(true)
    setProgress(35)
    const raf = window.requestAnimationFrame(() => {
      setProgress(100)
    })
    const hideTimer = window.setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 280)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(hideTimer)
    }
  }, [routeKey, active])

  return { progress, visible }
}

export function TopProgressBar({
  active,
  routeKey,
}: {
  active: boolean
  routeKey?: string
}) {
  const { progress, visible } = useSmoothProgress(active, routeKey)

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px] overflow-hidden transition-opacity duration-200',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div
        className="h-full bg-gradient-to-r from-brand via-brand-strong to-brand transition-[width] duration-150 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
      />
    </div>
  )
}

export function PageLoadingScreen({
  label,
  fullScreen = false,
}: {
  label?: string
  fullScreen?: boolean
}) {
  const { lang } = useLang()
  const { progress } = useSmoothProgress(true)
  const displayPercent = Math.round(progress)

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'flex flex-col items-center justify-center px-6 text-center',
        fullScreen ? 'min-h-dvh bg-canvas' : 'min-h-[60dvh]',
      )}
    >
      <div className="flex w-full max-w-[280px] flex-col items-center">
        <div className="animate-pulse">
          <LogoMark size={38} />
        </div>
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand via-brand-strong to-brand transition-[width] duration-150 ease-out"
            style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
          />
        </div>
        <div className="mt-2.5 flex w-full items-center justify-between text-[12px] text-muted">
          <span>{label ?? (lang === 'hi' ? 'लोड हो रहा है…' : 'Loading…')}</span>
          <span className="num font-medium text-ink-soft">{displayPercent}%</span>
        </div>
      </div>
    </div>
  )
}
