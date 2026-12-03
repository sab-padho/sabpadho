import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Clock, Languages, Sparkles, Target } from 'lucide-react'
import { Badge, Button, SectionLabel } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { usePrepSetupComplete } from '../../lib/onboarding'
import { useToast } from '../../lib/toast'
import { cn } from '../../lib/utils'

const STAGE_OPTIONS = [
  {
    id: 'beginner',
    label: 'Just starting out',
    labelHi: 'अभी शुरुआत कर रहे हैं',
    desc: 'Building fundamentals chapter by chapter',
    descHi: 'अध्याय-दर-अध्याय बुनियादी अवधारणाएँ सीख रहे हैं',
  },
  {
    id: 'practicing',
    label: 'Completed basics, practicing',
    labelHi: 'बेसिक्स पूरे, अब अभ्यास',
    desc: 'Solving topic-wise questions for speed',
    descHi: 'गति बढ़ाने के लिए विषयवार प्रश्न हल कर रहे हैं',
  },
  {
    id: 'revision',
    label: 'Revision & mock tests',
    labelHi: 'रिवीजन और मॉक टेस्ट',
    desc: 'Taking full-length mocks & fixing weak areas',
    descHi: 'फुल-लेंथ मॉक देकर कमजोर हिस्से सुधार रहे हैं',
  },
  {
    id: 'reattempt',
    label: 'Re-attempting to boost score',
    labelHi: 'स्कोर बढ़ाने के लिए पुनः प्रयास',
    desc: 'Targeting top percentile & accuracy',
    descHi: 'टॉप पर्सेंटाइल और सटीकता का लक्ष्य',
  },
] as const

const TIME_OPTIONS = [
  { id: '30m', label: '30 mins / day', labelHi: '30 मिनट / दिन', desc: 'Quick daily tests' },
  { id: '1-2h', label: '1–2 hours / day', labelHi: '1–2 घंटे / दिन', desc: 'Steady balanced prep' },
  { id: '3-4h', label: '3–4 hours / day', labelHi: '3–4 घंटे / दिन', desc: 'Focused exam track' },
  { id: '5h+', label: '5+ hours / day', labelHi: '5+ घंटे / दिन', desc: 'Intensive full-time prep' },
] as const

const LANG_OPTIONS = [
  { id: 'en', label: 'English', desc: 'Questions & explanations in English' },
  { id: 'hi', label: 'हिन्दी (Hindi)', desc: 'प्रश्न और व्याख्या हिन्दी में' },
  { id: 'bilingual', label: 'Bilingual (EN + HI)', desc: 'Switch anytime between English & Hindi' },
] as const

export function Onboarding() {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { user, preferredExam, completeOnboarding } = useAuth()
  const { lang, setLang } = useLang()
  const setupDone = usePrepSetupComplete(user?.username, user?.email, user?.onboardingCompleted)

  usePageTitle(lang === 'hi' ? 'अपना अध्ययन डेस्क सेटअप करें' : 'Personalize your study desk')

  useEffect(() => {
    if (setupDone) {
      navigate('/app', { replace: true })
    }
  }, [setupDone, navigate])

  const [step, setStep] = useState(0)
  const [stage, setStage] = useState<string>('practicing')
  const [dailyTime, setDailyTime] = useState<string>('1-2h')
  const [studyLang, setStudyLang] = useState<string>(lang === 'hi' ? 'hi' : 'bilingual')
  const [saving, setSaving] = useState(false)

  const totalSteps = 3

  async function finishOnboarding() {
    setSaving(true)
    try {
      if (studyLang === 'en' || studyLang === 'hi') {
        setLang(studyLang)
      }
      await completeOnboarding({
        exam: preferredExam,
        stage,
        dailyTime,
        studyLang,
      })
      notify(
        lang === 'hi'
          ? preferredExam
            ? `आपका ${preferredExam} अध्ययन डेस्क तैयार है!`
            : 'आपका अध्ययन डेस्क तैयार है!'
          : preferredExam
            ? `Your ${preferredExam} study desk is ready!`
            : 'Your study desk is ready!',
        'success',
      )
      navigate('/app', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-[680px] px-4 py-8 sm:py-12">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <SectionLabel>
              {lang === 'hi' ? 'सेटअप' : 'Setup'} · {step + 1}/{totalSteps}
            </SectionLabel>
            {preferredExam ? <Badge tone="brand">{preferredExam}</Badge> : null}
          </div>
          <h1 className="mt-1 font-display text-[24px] font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">
            {lang === 'hi'
              ? `नमस्ते ${user?.firstName ?? ''}, आइए आपकी तैयारी सेट करें`
              : `Welcome${user?.firstName ? `, ${user.firstName}` : ''}! Let’s personalize your prep`}
          </h1>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mb-6 flex gap-1.5" aria-hidden="true">
        {Array.from({ length: totalSteps }).map((_, idx) => (
          <div
            key={idx}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              idx <= step ? 'bg-brand' : 'bg-surface-2',
            )}
          />
        ))}
      </div>

      <div
        key={step}
        className="animate-tab-in rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-7"
      >
        {step === 0 ? (
          <div>
            <div className="mb-4 flex items-center gap-2 text-[15.5px] font-semibold text-ink">
              <Target size={18} className="text-brand" />
              <span>
                {lang === 'hi'
                  ? '1. आपकी तैयारी का वर्तमान स्तर क्या है?'
                  : '1. What is your current preparation stage?'}
              </span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Preparation stage">
              {STAGE_OPTIONS.map((opt) => {
                const active = opt.id === stage
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setStage(opt.id)}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition',
                      active
                        ? 'border-brand bg-brand-soft/70 shadow-[0_0_0_1px_var(--brand)]'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                        active ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface',
                      )}
                    >
                      {active ? <Check size={10} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">
                        {lang === 'hi' ? opt.labelHi : opt.label}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">
                        {lang === 'hi' ? opt.descHi : opt.desc}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div>
            <div className="mb-4 flex items-center gap-2 text-[15.5px] font-semibold text-ink">
              <Clock size={18} className="text-brand" />
              <span>
                {lang === 'hi'
                  ? '2. आप प्रतिदिन कितना समय अध्ययन कर सकते हैं?'
                  : '2. How much time can you study daily?'}
              </span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Daily study time">
              {TIME_OPTIONS.map((opt) => {
                const active = opt.id === dailyTime
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDailyTime(opt.id)}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition',
                      active
                        ? 'border-brand bg-brand-soft/70 shadow-[0_0_0_1px_var(--brand)]'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                        active ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface',
                      )}
                    >
                      {active ? <Check size={10} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">
                        {lang === 'hi' ? opt.labelHi : opt.label}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{opt.desc}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <div className="mb-4 flex items-center gap-2 text-[15.5px] font-semibold text-ink">
              <Languages size={18} className="text-brand" />
              <span>
                {lang === 'hi'
                  ? '3. आपकी पसंदीदा अध्ययन भाषा क्या है?'
                  : '3. What is your preferred study language?'}
              </span>
            </div>
            <div className="grid gap-2.5" role="radiogroup" aria-label="Preferred study language">
              {LANG_OPTIONS.map((opt) => {
                const active = opt.id === studyLang
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setStudyLang(opt.id)}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition',
                      active
                        ? 'border-brand bg-brand-soft/70 shadow-[0_0_0_1px_var(--brand)]'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                        active ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface',
                      )}
                    >
                      {active ? <Check size={10} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">{opt.label}</span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{opt.desc}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft size={15} />
            {lang === 'hi' ? 'पीछे' : 'Back'}
          </Button>

          {step < totalSteps - 1 ? (
            <Button type="button" onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}>
              {lang === 'hi' ? 'आगे बढ़ें' : 'Continue'}
              <ArrowRight size={15} />
            </Button>
          ) : (
            <Button type="button" disabled={saving} onClick={finishOnboarding}>
              <Sparkles size={15} />
              {saving
                ? lang === 'hi'
                  ? 'सहेजा जा रहा है…'
                  : 'Setting up…'
                : lang === 'hi'
                  ? 'अध्ययन शुरू करें'
                  : 'Launch my study desk'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
