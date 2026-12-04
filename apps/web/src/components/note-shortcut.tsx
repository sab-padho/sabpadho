import { ChevronDown, Lightbulb, Sparkles } from 'lucide-react'

export function NoteShortcut({
  title,
  tip,
  language,
  index = 0,
}: {
  title: string
  tip: string
  language: 'en' | 'hi'
  index?: number
}) {
  const colors = [
    'border-amber-300/70 from-amber-50 to-orange-50 text-amber-950 dark:border-amber-400/40 dark:from-amber-950/70 dark:to-orange-950/50 dark:text-amber-100',
    'border-violet-300/70 from-violet-50 to-fuchsia-50 text-violet-950 dark:border-violet-400/40 dark:from-violet-950/70 dark:to-fuchsia-950/50 dark:text-violet-100',
    'border-teal-300/70 from-teal-50 to-cyan-50 text-teal-950 dark:border-teal-400/40 dark:from-teal-950/70 dark:to-cyan-950/50 dark:text-teal-100',
  ]
  const tone = colors[index % colors.length]

  return (
    <details className={`group rounded-2xl border bg-gradient-to-br p-3.5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm ${tone}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/80 shadow-xs dark:bg-surface/80">
          <Lightbulb size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-[0.12em] opacity-65">
            {language === 'hi' ? 'स्मार्ट ट्रिक' : 'Quick shortcut'}
          </span>
          <span className="mt-0.5 block text-[13.5px] font-bold leading-snug">{title}</span>
        </span>
        <span className="text-[10px] font-semibold opacity-65 group-open:hidden">
          {language === 'hi' ? 'देखें' : 'Reveal'}
        </span>
        <ChevronDown size={15} className="shrink-0 transition group-open:rotate-180" />
      </summary>
      <div className="ml-10 mt-2 border-t border-current/15 pt-2.5 text-[13px] leading-relaxed">
        <p>{tip}</p>
        <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-60">
          <Sparkles size={11} /> {language === 'hi' ? 'याद रखें' : 'Remember'}
        </span>
      </div>
    </details>
  )
}
