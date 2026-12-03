import { useState } from 'react'
import { cn } from '../lib/utils'
import { useLang } from '../lib/lang'
import { useCopy, weekdayShort } from '../lib/ui-copy'
import type { TestPerformancePoint } from '../lib/attempt'

export function WeeklyActivityChart({
  data,
  className,
}: {
  data: Array<{ label: string; date?: string; questions: number }>
  className?: string
}) {
  const { lang } = useLang()
  const copy = useCopy()
  if (data.length === 0) {
    return (
      <div className={cn('grid h-[152px] place-items-center rounded-lg bg-surface-2/50', className)}>
        <p className="px-4 text-center text-[12.5px] text-muted">{copy.progress.noActivityYet}</p>
      </div>
    )
  }
  const max = Math.max(...data.map((d) => d.questions), 1)
  const ceiling = Math.max(10, Math.ceil((max * 1.2) / 10) * 10)
  const activeIndex = data.reduce(
    (best, item, index) => (item.questions > data[best].questions ? index : best),
    0,
  )

  return (
    <div className={cn('flex gap-3', className)}>
      <div className="flex h-[152px] flex-col justify-between pb-6 text-[12px] text-muted">
        <span className="num">{ceiling}</span>
        <span className="num">{Math.round(ceiling / 2)}</span>
        <span className="num">0</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-[152px]">
          {[0, 0.5, 1].map((at) => (
            <div
              key={at}
              className="absolute inset-x-0 border-t border-dashed border-line"
              style={{ top: `${at * 100}%` }}
              aria-hidden
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-1.5 sm:gap-2.5">
            {data.map((item, index) => {
              const height = Math.max(3, (item.questions / ceiling) * 100)
              const active = index === activeIndex && item.questions > 0
              return (
                <div key={item.label} className="group relative flex h-full flex-1 items-end">
                  {item.questions > 0 ? (
                    <div
                      className={cn(
                        'chart-bar relative w-full rounded-t-[4px] rounded-b-[3px] transition-colors',
                        active ? 'bg-brand' : 'bar-hatch group-hover:bg-brand-soft',
                      )}
                      style={{ height: `${height}%`, animationDelay: `${index * 45}ms` }}
                    >
                      <span
                        className={cn(
                          'pointer-events-none absolute bottom-full z-10 mb-1.5 whitespace-nowrap rounded-md bg-ink px-1.5 py-1 text-[11.5px] font-medium text-canvas opacity-0 shadow-md transition-opacity',
                          index === 0
                            ? 'left-0'
                            : index === data.length - 1
                              ? 'right-0'
                              : 'left-1/2 -translate-x-1/2',
                          active ? 'opacity-100' : 'group-hover:opacity-100',
                        )}
                      >
                        {copy.practice.questions(item.questions)}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full rounded-[3px] bg-surface-3" style={{ height: 3 }} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="mt-2 flex gap-1.5 sm:gap-2.5">
          {data.map((item, index) => (
            <div
              key={item.label}
              className={cn(
                'flex-1 text-center text-[12px] leading-tight',
                index === activeIndex ? 'font-semibold text-ink' : 'text-muted',
              )}
            >
              {weekdayShort(lang, item.label)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AccuracyRing({
  value,
  label = 'accuracy',
  size = 148,
  tone = 'brand',
}: {
  value: number
  label?: string
  size?: number
  tone?: 'brand' | 'positive'
}) {
  const stroke = size >= 120 ? 10 : 8
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone === 'positive' ? 'var(--positive)' : 'var(--brand)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            'num font-display font-semibold leading-none text-ink',
            size < 80 ? 'text-[14.5px]' : 'text-[30px]',
          )}
        >
          {value}%
        </span>
        {label && size >= 80 ? <span className="mt-1 text-[12.5px] text-muted">{label}</span> : null}
      </div>
      <span className="sr-only">
        {value} percent {label}
      </span>
    </div>
  )
}

export function TrendChart({ data }: { data: Array<{ label: string; value: number }> }) {
  const copy = useCopy()
  if (data.length === 0) {
    return (
      <div className="grid h-[152px] place-items-center rounded-lg bg-surface-2/50">
        <p className="px-4 text-center text-[12.5px] text-muted">{copy.progress.noActivityYet}</p>
      </div>
    )
  }
  const width = 100
  const height = 40
  const min = Math.min(...data.map((d) => d.value)) - 6
  const max = Math.max(...data.map((d) => d.value)) + 4
  const points = data.map((d, i) => {
    const x = (i / Math.max(1, data.length - 1)) * width
    const y = height - ((d.value - min) / (max - min)) * height
    return { x, y, ...d }
  })
  const line = points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
  const area = `0,${height} ${line} ${width},${height}`
  const last = points[points.length - 1]
  const id = 'trend-grad'

  return (
    <div>
      <div className="relative h-[120px] w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={width}
              y1={height * fraction}
              y2={height * fraction}
              stroke="var(--line)"
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon points={area} fill={`url(#${id})`} />
          <polyline
            points={line}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={last.x}
            x2={last.x}
            y1={last.y}
            y2={height}
            stroke="var(--brand)"
            strokeOpacity="0.35"
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand"
          style={{ left: `${last.x}%`, top: `${(last.y / height) * 100}%` }}
          aria-hidden
        />
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-muted">
        {data.map((d, i) => (
          <span key={d.label} className={i === data.length - 1 ? 'font-semibold text-ink' : undefined}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function SectionScoreBars({
  sections,
}: {
  sections: Array<{ name: string; correct: number; total: number }>
}) {
  return (
    <ul className="space-y-3.5">
      {sections.map((section) => {
        const value = section.total > 0 ? Math.round((section.correct / section.total) * 100) : 0
        return (
          <li key={section.name}>
            <div className="flex items-baseline justify-between gap-3 text-[14.5px]">
              <span className="truncate text-ink-soft">{section.name}</span>
              <span className="num shrink-0 font-medium text-ink">
                {section.correct}
                <span className="text-muted"> / {section.total}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-700"
                style={{ width: `${value}%` }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function ScoreSplitBar({
  correct,
  wrong,
  unattempted,
}: {
  correct: number
  wrong: number
  unattempted: number
}) {
  const copy = useCopy()
  const total = Math.max(1, correct + wrong + unattempted)
  return (
    <div>
      <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
        <div className="bg-positive" style={{ width: `${(correct / total) * 100}%` }} />
        <div className="bg-negative/70" style={{ width: `${(wrong / total) * 100}%` }} />
        <div className="bg-surface-3" style={{ width: `${(unattempted / total) * 100}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-[2px] bg-positive" /> {correct} {copy.result.correct.toLowerCase()}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-[2px] bg-negative/70" /> {wrong} {copy.result.wrong.toLowerCase()}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-[2px] bg-surface-3 ring-1 ring-inset ring-line-strong" />{' '}
          {unattempted} {copy.result.unattempted.toLowerCase()}
        </span>
      </div>
    </div>
  )
}

export function AccuracySpeedChart({
  data,
  highlightId,
  className,
}: {
  data: TestPerformancePoint[]
  highlightId?: string
  className?: string
}) {
  const { lang } = useLang()
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)

  if (!data.length) {
    return (
      <div
        className={cn(
          'grid min-h-[196px] place-items-center rounded-xl border border-dashed border-line bg-surface-2/40 p-6 text-center',
          className,
        )}
      >
        <div className="max-w-xs space-y-1.5">
          <p className="text-[14px] font-medium text-ink">
            {lang === 'hi'
              ? 'अभी कोई पूर्ण टेस्ट नहीं है'
              : 'No completed tests to compare yet'}
          </p>
          <p className="text-[12.5px] leading-relaxed text-muted">
            {lang === 'hi'
              ? 'पिछले टेस्ट के साथ अपनी सटीकता (Accuracy) और गति (Speed) की तुलना देखने के लिए पहला मॉक या टॉपिक टेस्ट पूरा करें।'
              : 'Finish a mock or topic test to track how your accuracy and speed improve across tests.'}
          </p>
        </div>
      </div>
    )
  }

  const defaultIdx = (() => {
    if (highlightId) {
      const idx = data.findIndex((d) => d.id === highlightId)
      if (idx >= 0) return idx
    }
    return data.length - 1
  })()

  const activeIdx =
    selectedIndex !== null && selectedIndex < data.length ? selectedIndex : defaultIdx
  const active = data[activeIdx]

  const pastPoints = data.filter((_, i) => i !== activeIdx)
  const avgPastAcc = pastPoints.length
    ? Math.round(pastPoints.reduce((s, p) => s + p.accuracy, 0) / pastPoints.length)
    : null
  const avgPastSpeed = pastPoints.length
    ? Number(
        (pastPoints.reduce((s, p) => s + p.speedQpm, 0) / pastPoints.length).toFixed(1),
      )
    : null

  const accDelta = avgPastAcc !== null ? active.accuracy - avgPastAcc : null
  const speedDelta =
    avgPastSpeed !== null ? Number((active.speedQpm - avgPastSpeed).toFixed(1)) : null

  const maxSpeed = Math.max(2, ...data.map((d) => d.speedQpm))
  const speedCeiling = Math.ceil(maxSpeed * 1.25 * 2) / 2

  const viewW = 600
  const viewH = 200
  const padL = 38
  const padR = 44
  const padT = 18
  const padB = 28
  const plotW = viewW - padL - padR
  const plotH = viewH - padT - padB

  const xFor = (i: number) =>
    data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW
  const yAcc = (acc: number) => padT + plotH - (Math.max(0, Math.min(100, acc)) / 100) * plotH
  const ySpeed = (qpm: number) =>
    padT + plotH - (Math.max(0, Math.min(speedCeiling, qpm)) / speedCeiling) * plotH

  const accPoints = data.map((d, i) => ({ x: xFor(i), y: yAcc(d.accuracy) }))
  const speedPoints = data.map((d, i) => ({ x: xFor(i), y: ySpeed(d.speedQpm) }))

  const accLine = accPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const speedLine = speedPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const accArea =
    data.length > 1
      ? `${accPoints[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${accLine} ${accPoints[accPoints.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`
      : ''

  const gradId = `acc-speed-grad-${data.length}`

  return (
    <div className={cn('space-y-3.5', className)}>
      {/* Legend + active comparison pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-brand" />
            {lang === 'hi' ? 'सटीकता (%)' : 'Accuracy (%)'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            {lang === 'hi' ? 'गति (प्रश्न/मिनट)' : 'Speed (Q/min)'}
          </span>
        </div>
        <span className="text-[11.5px] text-muted">
          {lang === 'hi'
            ? 'विवरण देखने के लिए किसी टेस्ट पर टैप करें'
            : 'Tap any test point to compare'}
        </span>
      </div>

      {/* Selected test summary banner */}
      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-line bg-surface-2/60 p-3 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
            {active.kind === 'mock'
              ? lang === 'hi'
                ? 'मॉक टेस्ट'
                : 'Mock test'
              : lang === 'hi'
                ? 'टॉपिक टेस्ट'
                : 'Topic test'}
          </p>
          <p className="mt-0.5 truncate text-[13.5px] font-semibold text-ink" title={active.title}>
            {active.title}
          </p>
          <p className="text-[11.5px] text-muted">{active.date}</p>
        </div>

        <div>
          <p className="text-[11px] text-muted">{lang === 'hi' ? 'सटीकता' : 'Accuracy'}</p>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="num text-[18px] font-semibold text-brand">{active.accuracy}%</span>
            {accDelta !== null ? (
              <span
                className={cn(
                  'num rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold',
                  accDelta >= 0
                    ? 'bg-positive-soft text-positive'
                    : 'bg-negative-soft text-negative',
                )}
              >
                {accDelta >= 0 ? `+${accDelta}%` : `${accDelta}%`}
              </span>
            ) : null}
          </div>
          {avgPastAcc !== null ? (
            <p className="text-[11px] text-muted">
              {lang === 'hi' ? `औसत: ${avgPastAcc}%` : `Past avg: ${avgPastAcc}%`}
            </p>
          ) : null}
        </div>

        <div>
          <p className="text-[11px] text-muted">{lang === 'hi' ? 'गति' : 'Speed'}</p>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="num text-[18px] font-semibold text-amber-600 dark:text-amber-400">
              {active.speedQpm}
            </span>
            <span className="text-[11.5px] text-muted">Q/m</span>
            {speedDelta !== null ? (
              <span
                className={cn(
                  'num rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold',
                  speedDelta >= 0
                    ? 'bg-positive-soft text-positive'
                    : 'bg-negative-soft text-negative',
                )}
              >
                {speedDelta >= 0 ? `+${speedDelta}` : `${speedDelta}`}
              </span>
            ) : null}
          </div>
          {avgPastSpeed !== null ? (
            <p className="text-[11px] text-muted">
              {lang === 'hi' ? `औसत: ${avgPastSpeed} Q/m` : `Past avg: ${avgPastSpeed} Q/m`}
            </p>
          ) : null}
        </div>

        <div>
          <p className="text-[11px] text-muted">{lang === 'hi' ? 'औसत समय / प्रश्न' : 'Avg pace'}</p>
          <p className="num mt-0.5 text-[18px] font-semibold text-ink">
            {active.secPerQuestion > 0 ? `${active.secPerQuestion}s` : '—'}
          </p>
          <p className="num text-[11px] text-muted">
            {active.attempted}/{active.total}{' '}
            {lang === 'hi' ? 'हल किए' : 'attempted'}
          </p>
        </div>
      </div>

      {/* Responsive dual-axis SVG chart */}
      <div className="overflow-x-auto no-scrollbar">
        <div className="min-w-[260px]">
          <svg
            viewBox={`0 0 ${viewW} ${viewH}`}
            className="h-[200px] w-full select-none"
            role="img"
            aria-label={
              lang === 'hi'
                ? 'पिछले टेस्ट की सटीकता और गति तुलना चार्ट'
                : 'Accuracy and speed comparison across past tests'
            }
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + left (%) and right (Q/m) axis ticks */}
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = yAcc(pct)
              const speedTick = Number(((pct / 100) * speedCeiling).toFixed(1))
              return (
                <g key={pct}>
                  <line
                    x1={padL}
                    x2={viewW - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--line)"
                    strokeDasharray={pct === 0 ? undefined : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="var(--muted)"
                  >
                    {pct}%
                  </text>
                  <text
                    x={viewW - padR + 8}
                    y={y + 3.5}
                    textAnchor="start"
                    fontSize="10.5"
                    fill="#d97706"
                  >
                    {speedTick}
                  </text>
                </g>
              )
            })}

            {/* Active vertical guide */}
            <line
              x1={xFor(activeIdx)}
              x2={xFor(activeIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="var(--brand)"
              strokeOpacity="0.28"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />

            {/* Accuracy area + line */}
            {accArea ? <polygon points={accArea} fill={`url(#${gradId})`} /> : null}
            {data.length > 1 ? (
              <polyline
                points={accLine}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}

            {/* Speed line */}
            {data.length > 1 ? (
              <polyline
                points={speedLine}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.4"
                strokeDasharray="6 3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}

            {/* Interactive data points & X labels */}
            {data.map((d, i) => {
              const x = xFor(i)
              const ya = yAcc(d.accuracy)
              const ys = ySpeed(d.speedQpm)
              const isSelected = i === activeIdx
              const showLabel =
                data.length <= 6 || i === 0 || i === data.length - 1 || i % 2 === 0 || isSelected
              return (
                <g
                  key={d.id}
                  onClick={() => setSelectedIndex(i)}
                  onMouseEnter={() => setSelectedIndex(i)}
                  className="cursor-pointer"
                >
                  {/* Wide invisible hit column for easy phone tapping */}
                  <rect
                    x={x - 18}
                    y={padT}
                    width={36}
                    height={plotH + padB}
                    fill="transparent"
                  />
                  {/* Accuracy dot */}
                  <circle
                    cx={x}
                    cy={ya}
                    r={isSelected ? 5.5 : 3.8}
                    fill={isSelected ? 'var(--brand)' : 'var(--surface)'}
                    stroke="var(--brand)"
                    strokeWidth="2.2"
                  />
                  {/* Speed dot */}
                  <circle
                    cx={x}
                    cy={ys}
                    r={isSelected ? 5 : 3.5}
                    fill={isSelected ? '#f59e0b' : 'var(--surface)'}
                    stroke="#f59e0b"
                    strokeWidth="2.2"
                  />
                  {showLabel ? (
                    <text
                      x={x}
                      y={viewH - 6}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isSelected ? '600' : '400'}
                      fill={isSelected ? 'var(--ink)' : 'var(--muted)'}
                    >
                      T{i + 1}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      {/* Scrollable quick-select test pills for phone usability */}
      {data.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {data.map((d, i) => {
            const isSelected = i === activeIdx
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedIndex(i)}
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition',
                  isSelected
                    ? 'border-brand bg-brand-soft text-brand-ink'
                    : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                )}
              >
                T{i + 1} · {d.shortLabel}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
