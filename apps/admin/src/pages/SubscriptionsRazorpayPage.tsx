import { useState, type FormEvent } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldCheck,
  Ticket,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react'
import type { Plan, PlanPeriod } from '../data'
import { useAdmin } from '../store'
import {
  Badge,
  Modal,
  PageHeader,
  Progress,
  Toggle,
  formatDate,
  number,
  relativeTime,
  statusTone,
  useToast,
} from '../ui'

const WEBHOOK_EVENTS_LIST = [
  'payment.captured',
  'order.paid',
  'subscription.activated',
  'subscription.charged',
  'subscription.cancelled',
  'refund.processed',
]

export function SubscriptionsRazorpayPage() {
  const {
    data,
    razorpay,
    upsertPlan,
    setPlanStatus,
    deletePlan,
    addCoupon,
    setCouponStatus,
    saveRazorpayConfig,
    testRazorpayConnection,
  } = useAdmin()
  const notify = useToast()

  const [tab, setTab] = useState<'plans' | 'razorpay' | 'coupons'>('plans')
  const [planModal, setPlanModal] = useState<Plan | 'new' | null>(null)
  const [couponModal, setCouponModal] = useState(false)

  // Razorpay Form State
  const [enabled, setEnabled] = useState(razorpay.enabled)
  const [mode, setMode] = useState<'test' | 'live'>(razorpay.mode)
  const [keyId, setKeyId] = useState(razorpay.keyId)
  const [keySecret, setKeySecret] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [showSecrets, setShowSecrets] = useState(false)
  const [autoCapture, setAutoCapture] = useState(razorpay.autoCapture)
  const [brandName, setBrandName] = useState(razorpay.brandName)
  const [checkoutDescription, setCheckoutDescription] = useState(razorpay.checkoutDescription)
  const [themeColor, setThemeColor] = useState(razorpay.themeColor)
  const [supportEmail, setSupportEmail] = useState(razorpay.supportEmail)
  const [supportPhone, setSupportPhone] = useState(razorpay.supportPhone)
  const [methods, setMethods] = useState(razorpay.allowedMethods)
  const [webhookEvents, setWebhookEvents] = useState<string[]>(razorpay.webhookEvents)
  const [savingRzp, setSavingRzp] = useState(false)
  const [testingRzp, setTestingRzp] = useState(false)
  const [rzpFeedback, setRzpFeedback] = useState<{
    tone: 'positive' | 'negative'
    text: string
  } | null>(null)

  const totalMembers = Math.max(
    data.learners.length,
    data.plans.reduce((s, p) => s + p.learners, 0),
  )
  const paidSubscribers = data.plans
    .filter((p) => p.price > 0)
    .reduce((s, p) => s + p.learners, 0)
  const annualRunRate = data.plans
    .filter((p) => p.price > 0)
    .reduce((s, p) => {
      const m = p.period === 'month' ? 12 : p.period === 'quarter' ? 4 : 1
      return s + p.learners * p.price * m
    }, 0)

  const webhookUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://sabpadho.com'}/api/payments/razorpay/webhook`

  async function handleSaveRazorpay(e: FormEvent) {
    e.preventDefault()
    setSavingRzp(true)
    setRzpFeedback(null)
    const res = await saveRazorpayConfig({
      enabled,
      mode,
      keyId: keyId.trim(),
      keySecret: keySecret.trim() || undefined,
      webhookSecret: webhookSecret.trim() || undefined,
      autoCapture,
      brandName,
      checkoutDescription,
      themeColor,
      supportEmail,
      supportPhone,
      allowedMethods: methods,
      webhookEvents,
    })
    setSavingRzp(false)
    if (!res.ok) {
      setRzpFeedback({ tone: 'negative', text: res.error || 'Could not save Razorpay settings.' })
      return
    }
    setKeySecret('')
    setWebhookSecret('')
    setRzpFeedback({
      tone: 'positive',
      text: `Saved Razorpay ${mode.toUpperCase()} configuration. Secrets encrypted & stored server-side.`,
    })
    notify('Saved Razorpay configuration')
  }

  async function handleTestRazorpay() {
    setTestingRzp(true)
    setRzpFeedback(null)
    const res = await testRazorpayConnection()
    setTestingRzp(false)
    setRzpFeedback({
      tone: res.ok ? 'positive' : 'negative',
      text: res.message,
    })
    if (res.ok) notify('Razorpay API & HMAC signature verified!')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MONETIZATION & PAYMENT GATEWAY"
        title="Subscriptions & Razorpay Setup"
        description="Manage learner subscription tiers, promotional discount codes, and Razorpay API / Webhook credentials."
        actions={
          <>
            {tab === 'plans' ? (
              <button
                type="button"
                onClick={() => setPlanModal('new')}
                className="btn btn-primary btn-sm"
              >
                <Plus size={15} /> Create Plan
              </button>
            ) : null}
            {tab === 'coupons' ? (
              <button
                type="button"
                onClick={() => setCouponModal(true)}
                className="btn btn-primary btn-sm"
              >
                <Plus size={15} /> Create Coupon
              </button>
            ) : null}
          </>
        }
      />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <span className="label">Active Plans</span>
          <strong className="num mt-2 block font-display text-[28px] font-bold text-ink">
            {data.plans.filter((p) => p.status === 'Published').length} / {data.plans.length}
          </strong>
          <p className="mt-1 text-[12.5px] text-muted">Synced to SabPadho upgrade flow</p>
        </div>
        <div className="card p-5">
          <span className="label">Paid Subscribers</span>
          <strong className="num mt-2 block font-display text-[28px] font-bold text-ink">
            {number(paidSubscribers)}
          </strong>
          <p className="mt-1 text-[12.5px] text-muted">
            {totalMembers > 0 ? Math.round((paidSubscribers / totalMembers) * 100) : 0}% paid conversion
          </p>
        </div>
        <div className="card p-5">
          <span className="label">Annualized Run Rate</span>
          <strong className="num mt-2 block font-display text-[28px] font-bold text-ink">
            ₹{number(annualRunRate)}
          </strong>
          <p className="mt-1 text-[12.5px] text-muted">INR · GST inclusive</p>
        </div>
        <div className="card p-5">
          <span className="label">Razorpay Gateway</span>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone={razorpay.enabled ? 'positive' : 'warning'}>
              {razorpay.enabled ? `${razorpay.mode.toUpperCase()} LIVE` : 'NOT ENABLED'}
            </Badge>
            {razorpay.hasKeySecret ? <Badge tone="brand">Secret Stored</Badge> : null}
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {razorpay.lastVerifiedAt
              ? `Verified ${relativeTime(razorpay.lastVerifiedAt)}`
              : 'Configure API keys in Razorpay tab'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setTab('plans')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-medium transition ${
            tab === 'plans'
              ? 'bg-brand-soft text-brand-ink'
              : 'text-muted hover:bg-surface-2 hover:text-ink'
          }`}
        >
          <Crown size={15} /> Subscription Plans ({data.plans.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('razorpay')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-medium transition ${
            tab === 'razorpay'
              ? 'bg-brand-soft text-brand-ink'
              : 'text-muted hover:bg-surface-2 hover:text-ink'
          }`}
        >
          <CreditCard size={15} /> Razorpay API &amp; Webhook Setup
        </button>
        <button
          type="button"
          onClick={() => setTab('coupons')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-medium transition ${
            tab === 'coupons'
              ? 'bg-brand-soft text-brand-ink'
              : 'text-muted hover:bg-surface-2 hover:text-ink'
          }`}
        >
          <Ticket size={15} /> Promo Coupons ({data.coupons.length})
        </button>
      </div>

      {/* TAB 1: SUBSCRIPTION PLANS */}
      {tab === 'plans' ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {data.plans.map((plan) => (
            <section
              key={plan.id}
              className={`card flex flex-col justify-between p-5 ${
                plan.featured ? 'border-brand ring-1 ring-brand/30' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {plan.featured ? <Crown size={16} className="text-gold" /> : null}
                      <h3 className="font-display text-[18px] font-bold text-ink">{plan.name}</h3>
                      {plan.featured ? <Badge tone="brand">Featured</Badge> : null}
                    </div>
                    <p className="mt-1 text-[13px] text-muted">{plan.tagline}</p>
                  </div>
                  <Toggle
                    checked={plan.status === 'Published'}
                    label={`Publish ${plan.name}`}
                    onChange={(next) => {
                      setPlanStatus(plan.id, next ? 'Published' : 'Draft')
                      notify(next ? `${plan.name} enabled` : `${plan.name} hidden`)
                    }}
                  />
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <strong className="num font-display text-[32px] font-bold text-ink">
                    {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                  </strong>
                  {plan.mrpPrice > plan.price ? (
                    <span className="num text-[14px] text-muted line-through">
                      ₹{plan.mrpPrice}
                    </span>
                  ) : null}
                  {plan.period !== 'forever' ? (
                    <span className="text-[13.5px] text-muted">/{plan.period}</span>
                  ) : null}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                  <Badge tone="neutral">{plan.examScope}</Badge>
                  {plan.razorpayPlanId ? (
                    <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[11.5px]">
                      {plan.razorpayPlanId}
                    </span>
                  ) : null}
                </div>

                <ul className="mt-4 space-y-2 border-t border-line pt-4 text-[13.5px] text-ink-soft">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check size={14} className="mt-0.5 shrink-0 text-positive" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-t border-line pt-4">
                <div className="mb-2 flex items-center justify-between text-[12.5px] text-muted">
                  <span>{number(plan.learners)} active learners</span>
                  <span>
                    {totalMembers > 0 ? Math.round((plan.learners / totalMembers) * 100) : 0}% share
                  </span>
                </div>
                <Progress
                  value={totalMembers > 0 ? Math.round((plan.learners / totalMembers) * 100) : 0}
                  tone={plan.featured ? 'brand' : 'positive'}
                />
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPlanModal(plan)}
                    className="btn btn-secondary btn-sm"
                  >
                    <Edit3 size={13} /> Configure Plan
                  </button>
                  {plan.id !== 'free' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete subscription plan "${plan.name}"?`)) {
                          void deletePlan(plan.id)
                          notify(`Deleted ${plan.name}`)
                        }
                      }}
                      className="btn btn-ghost btn-sm text-negative"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {/* TAB 2: RAZORPAY GATEWAY & API SETUP */}
      {tab === 'razorpay' ? (
        <form onSubmit={handleSaveRazorpay} className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-5">
            <section className="card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h3 className="text-[17px] font-semibold text-ink">
                    Razorpay API Credentials &amp; Environment
                  </h3>
                  <p className="text-[13px] text-muted">
                    Key Secret &amp; Webhook Secret are stored server-side only and never sent to learner browsers.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[13.5px] font-medium text-ink">Enable Checkout</span>
                  <Toggle
                    checked={enabled}
                    label="Enable Razorpay checkout"
                    onChange={setEnabled}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">Environment Mode</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['test', 'live'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`rounded-xl border px-3 py-2 text-[13.5px] font-semibold uppercase transition ${
                          mode === m
                            ? 'border-brand bg-brand-soft text-brand-ink'
                            : 'border-line bg-surface text-muted'
                        }`}
                      >
                        {m === 'test' ? 'Test Sandbox' : 'Live Production'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[13px] font-semibold">
                    Key ID ({mode === 'live' ? 'rzp_live_…' : 'rzp_test_…'}) *
                  </label>
                  <input
                    value={keyId}
                    onChange={(e) => setKeyId(e.target.value)}
                    placeholder={`rzp_${mode}_1DP5mmOlF5G5ag`}
                    className="field font-mono text-[13.5px]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[13px] font-semibold">Key Secret</label>
                    {razorpay.hasKeySecret ? (
                      <span className="font-mono text-[11.5px] text-positive">
                        Saved: {razorpay.maskedKeySecret}
                      </span>
                    ) : null}
                  </div>
                  <div className="relative">
                    <input
                      type={showSecrets ? 'text' : 'password'}
                      value={keySecret}
                      onChange={(e) => setKeySecret(e.target.value)}
                      placeholder={
                        razorpay.hasKeySecret
                          ? 'Leave blank to keep existing secret'
                          : 'Enter Razorpay Key Secret'
                      }
                      className="field pr-10 font-mono text-[13.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecrets((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                      aria-label="Toggle secret visibility"
                    >
                      {showSecrets ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[13px] font-semibold">Webhook Secret</label>
                    {razorpay.hasWebhookSecret ? (
                      <span className="font-mono text-[11.5px] text-positive">
                        Saved: {razorpay.maskedWebhookSecret}
                      </span>
                    ) : null}
                  </div>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder={
                      razorpay.hasWebhookSecret
                        ? 'Leave blank to keep existing webhook secret'
                        : 'whsec_…'
                    }
                    className="field font-mono text-[13.5px]"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <Webhook size={14} className="text-brand" /> Razorpay Webhook Endpoint URL
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(webhookUrl)
                      notify('Copied Webhook URL to clipboard')
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    <Copy size={13} /> Copy URL
                  </button>
                </div>
                <p className="mt-1.5 break-all font-mono text-[12.5px] text-muted">{webhookUrl}</p>
              </div>

              {rzpFeedback ? (
                <div
                  className={`rounded-xl border px-4 py-3 text-[13.5px] ${
                    rzpFeedback.tone === 'positive'
                      ? 'border-positive/30 bg-positive-soft text-positive'
                      : 'border-negative/30 bg-negative-soft text-negative'
                  }`}
                >
                  {rzpFeedback.text}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <button
                  type="button"
                  disabled={testingRzp}
                  onClick={() => void handleTestRazorpay()}
                  className="btn btn-secondary"
                >
                  <Zap size={15} className="text-brand" />
                  {testingRzp ? 'Verifying HMAC…' : 'Verify API & Signature'}
                </button>
                <button type="submit" disabled={savingRzp} className="btn btn-primary">
                  <KeyRound size={15} />
                  {savingRzp ? 'Saving…' : 'Save Razorpay Configuration'}
                </button>
              </div>
            </section>
          </div>

          <div className="space-y-5">
            <section className="card space-y-4 p-5">
              <h3 className="text-[16px] font-semibold text-ink">Checkout Experience &amp; Methods</h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">Merchant Name</label>
                  <input
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">Accent Hex</label>
                  <input
                    value={themeColor}
                    onChange={(e) => setThemeColor(e.target.value)}
                    className="field font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-semibold">Checkout Subtitle</label>
                <input
                  value={checkoutDescription}
                  onChange={(e) => setCheckoutDescription(e.target.value)}
                  className="field"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">Support Email</label>
                  <input
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">Support Phone</label>
                  <input
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    className="field"
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-ink">Accepted Payment Rails</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'upi', label: 'UPI / QR (GPay, PhonePe)' },
                      { key: 'card', label: 'Debit & Credit Cards' },
                      { key: 'netbanking', label: 'Netbanking (All Banks)' },
                      { key: 'wallet', label: 'Wallets' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-[13px]"
                    >
                      <input
                        type="checkbox"
                        checked={methods[item.key]}
                        onChange={(e) =>
                          setMethods((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5 text-[13.5px]">
                <span className="font-medium text-ink">Auto-capture authorized payments</span>
                <Toggle
                  checked={autoCapture}
                  label="Auto-capture payments"
                  onChange={setAutoCapture}
                />
              </label>

              <div>
                <p className="mb-1.5 text-[13px] font-semibold text-ink">Subscribed Webhook Events</p>
                <div className="flex flex-wrap gap-1.5">
                  {WEBHOOK_EVENTS_LIST.map((ev) => {
                    const active = webhookEvents.includes(ev)
                    return (
                      <button
                        key={ev}
                        type="button"
                        onClick={() =>
                          setWebhookEvents((prev) =>
                            prev.includes(ev) ? prev.filter((i) => i !== ev) : [...prev, ev],
                          )
                        }
                        className={`rounded-md border px-2 py-1 font-mono text-[11.5px] ${
                          active
                            ? 'border-brand bg-brand-soft text-brand-ink'
                            : 'border-line text-muted'
                        }`}
                      >
                        {ev}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 p-3 text-[12.5px] text-muted">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-positive" />
                <span>
                  Order creation (<code className="text-ink">/api/payments/razorpay/create-order</code>) and HMAC-SHA256 verification (<code className="text-ink">/api/payments/razorpay/verify</code>) are live.
                </span>
              </div>
            </section>
          </div>
        </form>
      ) : null}

      {/* TAB 3: PROMO COUPONS */}
      {tab === 'coupons' ? (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Promo Code</th>
                  <th>Discount</th>
                  <th>Applicable Plan</th>
                  <th>Redemptions</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th>Active</th>
                </tr>
              </thead>
              <tbody>
                {data.coupons.map((cpn) => (
                  <tr key={cpn.id}>
                    <td>
                      <span className="rounded-md border border-line bg-surface-2 px-2.5 py-1 font-mono text-[13.5px] font-bold text-ink">
                        {cpn.code}
                      </span>
                    </td>
                    <td className="font-semibold text-ink">
                      {cpn.kind === 'percent' ? `${cpn.discount}% OFF` : `₹${cpn.discount} OFF`}
                    </td>
                    <td>{cpn.plan}</td>
                    <td className="num">
                      {cpn.redemptions} / {cpn.limit}
                    </td>
                    <td>{formatDate(cpn.expires)}</td>
                    <td>
                      <Badge tone={statusTone(cpn.status)}>{cpn.status}</Badge>
                    </td>
                    <td>
                      <Toggle
                        checked={cpn.status === 'Active'}
                        label={`Toggle coupon ${cpn.code}`}
                        onChange={(next) => {
                          setCouponStatus(cpn.id, next ? 'Active' : 'Paused')
                          notify(next ? `${cpn.code} activated` : `${cpn.code} paused`)
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* PLAN MODAL */}
      {planModal ? (
        <PlanEditorModal
          initial={planModal === 'new' ? undefined : planModal}
          exams={data.exams.map((e) => e.id)}
          onClose={() => setPlanModal(null)}
          onSave={async (plan) => {
            await upsertPlan(plan)
            setPlanModal(null)
            notify(`Saved subscription plan "${plan.name}"`)
          }}
        />
      ) : null}

      {/* COUPON MODAL */}
      {couponModal ? (
        <CouponEditorModal
          plans={data.plans.filter((p) => p.price > 0).map((p) => p.name)}
          onClose={() => setCouponModal(false)}
          onSave={(draft) => {
            addCoupon(draft)
            setCouponModal(false)
            notify(`Created promo coupon ${draft.code.toUpperCase()}`)
          }}
        />
      ) : null}
    </div>
  )
}

function PlanEditorModal({
  initial,
  exams,
  onClose,
  onSave,
}: {
  initial?: Plan
  exams: string[]
  onClose: () => void
  onSave: (plan: Plan) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [price, setPrice] = useState(initial?.price ?? 199)
  const [mrpPrice, setMrpPrice] = useState(initial?.mrpPrice ?? 499)
  const [period, setPeriod] = useState<PlanPeriod>(initial?.period ?? 'year')
  const [razorpayPlanId, setRazorpayPlanId] = useState(initial?.razorpayPlanId ?? '')
  const [examScope, setExamScope] = useState(initial?.examScope ?? 'All Exams')
  const [tagline, setTagline] = useState(initial?.tagline ?? '')
  const [featured, setFeatured] = useState(initial?.featured ?? false)
  const [gstInclusive, setGstInclusive] = useState(initial?.gstInclusive ?? true)
  const [featuresText, setFeaturesText] = useState(
    (
      initial?.features ?? [
        'Full access to all bilingual chapters & study notes',
        'Unlimited topic sprints & spaced revision queue',
        'Complete full-length & sectional mock series',
      ]
    ).join('\n'),
  )

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const id =
      initial?.id ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
    void onSave({
      id,
      name: name.trim(),
      price: Number(price) || 0,
      mrpPrice: Number(mrpPrice) || Number(price) || 0,
      period,
      razorpayPlanId: razorpayPlanId.trim(),
      examScope,
      gstInclusive,
      tagline: tagline.trim() || `${name.trim()} subscription`,
      learners: initial?.learners ?? 0,
      status: initial?.status ?? 'Published',
      featured,
      features: featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    })
  }

  return (
    <Modal
      title={initial ? `Edit Plan · ${initial.name}` : 'Create Subscription Plan'}
      subtitle="Link optional Razorpay Plan ID for recurring mandates or use one-time order checkout."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Plan Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="SabPadho Pro Annual"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Exam Access Scope</label>
            <select
              value={examScope}
              onChange={(e) => setExamScope(e.target.value)}
              className="field"
            >
              <option value="All Exams">All Exams Pass</option>
              {exams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex} Only
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Price (₹ INR)</label>
            <input
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">MRP Strikethrough (₹)</label>
            <input
              type="number"
              min={0}
              value={mrpPrice}
              onChange={(e) => setMrpPrice(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Billing Interval</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as PlanPeriod)}
              className="field"
            >
              <option value="month">Monthly</option>
              <option value="quarter">Quarterly</option>
              <option value="year">Yearly</option>
              <option value="lifetime">Lifetime</option>
              <option value="forever">Forever (Free)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Razorpay Plan ID</label>
            <input
              value={razorpayPlanId}
              onChange={(e) => setRazorpayPlanId(e.target.value)}
              placeholder="plan_P8x9kLm2Qv7R"
              className="field font-mono text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Short Tagline</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Complete 12-month exam pass"
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">
            Plan Features (One bullet per line)
          </label>
          <textarea
            rows={4}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            className="field"
          />
        </div>

        <div className="flex flex-wrap gap-5">
          <label className="inline-flex items-center gap-2 text-[13.5px] font-medium">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            Highlight as Most Popular
          </label>
          <label className="inline-flex items-center gap-2 text-[13.5px] font-medium">
            <input
              type="checkbox"
              checked={gstInclusive}
              onChange={(e) => setGstInclusive(e.target.checked)}
            />
            18% GST Inclusive
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <CheckCircle2 size={15} /> Save Plan
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CouponEditorModal({
  plans,
  onClose,
  onSave,
}: {
  plans: string[]
  onClose: () => void
  onSave: (draft: {
    code: string
    discount: number
    kind: 'percent' | 'flat'
    plan: string
    limit: number
    expires: string
  }) => void
}) {
  const [code, setCode] = useState('')
  const [kind, setKind] = useState<'percent' | 'flat'>('percent')
  const [discount, setDiscount] = useState(20)
  const [plan, setPlan] = useState(plans[0] ?? 'SabPadho Pro Annual')
  const [limit, setLimit] = useState(100)
  const [expires, setExpires] = useState('2027-06-30')

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!code.trim()) return
    onSave({
      code: code.trim().toUpperCase(),
      kind,
      discount: Number(discount) || 10,
      plan,
      limit: Number(limit) || 100,
      expires: new Date(`${expires}T23:59:59Z`).toISOString(),
    })
  }

  return (
    <Modal title="Create Promo Coupon" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Coupon Code *</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SSC2027"
              className="field font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Target Plan</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className="field">
              {plans.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Discount Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'percent' | 'flat')}
              className="field"
            >
              <option value="percent">Percentage (%)</option>
              <option value="flat">Flat INR (₹)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Value</label>
            <input
              type="number"
              min={1}
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Max Uses</label>
            <input
              type="number"
              min={1}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Expiry Date</label>
          <input
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
            className="field"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Create Coupon
          </button>
        </div>
      </form>
    </Modal>
  )
}
