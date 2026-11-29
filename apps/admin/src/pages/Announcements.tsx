import { useState, type FormEvent } from 'react'
import { Megaphone, Send, Trash2 } from 'lucide-react'
import { useAdmin } from '../store'
import { Badge, Modal, PageHeader, relativeTime, useToast } from '../ui'

export function Announcements() {
  const { data, addAnnouncement, deleteAnnouncement } = useAdmin()
  const notify = useToast()

  const [composeOpen, setComposeOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState('All learners')

  function handleSend(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    addAnnouncement({ title, body, audience })
    setTitle('')
    setBody('')
    setComposeOpen(false)
    notify(`Broadcast sent to ${audience}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LEARNER COMMUNICATIONS"
        title="Announcements"
        description="Publish mock test schedules, syllabus updates, and exam alerts targeted to all learners or a specific exam track."
        actions={
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="btn btn-primary btn-sm"
          >
            <Send size={14} /> New Broadcast
          </button>
        }
      />

      <div className="grid gap-4">
        {data.announcements.map((item) => (
          <article key={item.id} className="card flex items-start justify-between gap-4 p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Megaphone size={15} className="text-brand" />
                <h3 className="text-[16px] font-semibold text-ink">{item.title}</h3>
                <Badge tone="brand">{item.audience}</Badge>
                <span className="text-[12.5px] text-muted">{relativeTime(item.sentAt)}</span>
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{item.body}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                deleteAnnouncement(item.id)
                notify('Removed announcement')
              }}
              className="btn btn-ghost btn-sm text-negative"
              aria-label="Delete announcement"
            >
              <Trash2 size={14} />
            </button>
          </article>
        ))}
      </div>

      {composeOpen ? (
        <Modal
          title="Broadcast Learner Announcement"
          subtitle="Delivered immediately to the SabPadho learner study desk."
          onClose={() => setComposeOpen(false)}
        >
          <form onSubmit={handleSend} className="space-y-4">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Target Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="field"
              >
                <option value="All learners">All Learners</option>
                {data.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.label} Aspirants
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Headline *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="SSC CGL Full-Length Mock 06 Opens Tomorrow"
                className="field"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Message Body *</label>
              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write announcement details…"
                className="field"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <Send size={14} /> Send Broadcast
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
