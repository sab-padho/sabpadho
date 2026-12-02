import { useMemo, useState } from 'react'
import { Copy, Download, Edit3, Plus, Trash2 } from 'lucide-react'
import type { MockTest } from '../data'
import { useAdmin } from '../store'
import {
  Badge,
  PageHeader,
  SearchInput,
  Select,
  Toggle,
  downloadCsv,
  number,
  statusTone,
  useToast,
} from '../ui'
import { MockEditorModal } from './ExamsCurriculumPage'

export function Mocks() {
  const { data, upsertMock, setMockStatus, duplicateMock, deleteMock } = useAdmin()
  const notify = useToast()

  const [search, setSearch] = useState('')
  const [examFilter, setExamFilter] = useState('All Exams')
  const [editing, setEditing] = useState<MockTest | 'new' | null>(null)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.mocks.filter((m) => {
      if (examFilter !== 'All Exams' && m.exam !== examFilter) return false
      if (!term) return true
      return m.title.toLowerCase().includes(term) || m.exam.toLowerCase().includes(term)
    })
  }, [data.mocks, examFilter, search])

  function exportCsv() {
    downloadCsv('sabpadho-mocks.csv', [
      ['ID', 'Title', 'Exam', 'Format', 'Questions', 'Marks', 'Minutes', 'Attempts', 'Status'],
      ...filtered.map((m) => [
        m.id,
        m.title,
        m.exam,
        m.kind,
        m.questions,
        m.totalMarks,
        m.minutes,
        m.attempts,
        m.status,
      ]),
    ])
    notify('Exported mock papers CSV')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Mock tests"
        title="Mock tests"
        description={`${data.mocks.filter((m) => m.status === 'Published').length} published of ${data.mocks.length} papers across ${data.exams.length} exam tracks.`}
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn btn-secondary btn-sm">
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="btn btn-primary btn-sm"
            >
              <Plus size={15} /> Create Mock Paper
            </button>
          </>
        }
      />

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search mock paper title…" />
          <Select
            value={examFilter}
            onChange={setExamFilter}
            options={['All Exams', ...data.exams.map((e) => e.id)]}
            label="Filter by exam"
          />
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Mock Paper</th>
                <th>Exam</th>
                <th>Format</th>
                <th>Pattern</th>
                <th>Learner Window</th>
                <th>Sits</th>
                <th>Live</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="px-4 py-10 text-center">
                      <p className="text-[14.5px] font-medium text-ink">
                        {data.mocks.length === 0 ? 'No mock papers yet' : 'No papers match these filters'}
                      </p>
                      <p className="mt-1 text-[13px] text-muted">
                        {data.mocks.length === 0
                          ? 'Create a paper once the question bank has questions for this exam.'
                          : 'Clear the search or reset the exam filter.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : null}
              {filtered.map((mock) => (
                <tr key={mock.id}>
                  <td>
                    <div className="font-semibold text-ink">{mock.title}</div>
                    <div className="line-clamp-1 max-w-xs text-[12.5px] text-muted">
                      {mock.descriptionEn}
                    </div>
                  </td>
                  <td>
                    <Badge tone="brand">{mock.exam}</Badge>
                  </td>
                  <td>{mock.kind}</td>
                  <td className="num text-[13.5px]">
                    {mock.questions}Q · {mock.totalMarks}M · {mock.minutes}m
                  </td>
                  <td>
                    <Badge tone={statusTone(mock.learnerStatus)}>
                      {mock.learnerStatus === 'scheduled' && mock.opensOn
                        ? `Opens ${mock.opensOn}`
                        : mock.learnerStatus}
                    </Badge>
                  </td>
                  <td className="num">{number(mock.attempts)}</td>
                  <td>
                    <Toggle
                      checked={mock.status === 'Published'}
                      label={`Publish ${mock.title}`}
                      onChange={(next) => {
                        setMockStatus(mock.id, next ? 'Published' : 'Draft')
                        notify(next ? `${mock.title} published` : `${mock.title} moved to draft`)
                      }}
                    />
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditing(mock)}
                        className="btn btn-ghost btn-sm"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          duplicateMock(mock.id)
                          notify('Duplicated mock as draft')
                        }}
                        className="btn btn-ghost btn-sm"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete mock paper "${mock.title}"?`)) {
                            void deleteMock(mock.id)
                            notify(`Deleted ${mock.title}`)
                          }
                        }}
                        className="btn btn-ghost btn-sm text-negative"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing ? (
        <MockEditorModal
          initial={editing === 'new' ? undefined : editing}
          defaultExamId={data.exams[0]?.id ?? ''}
          allExams={data.exams.map((e) => e.id)}
          subjects={data.subjects}
          questions={data.questions}
          onClose={() => setEditing(null)}
          onSave={async (paper) => {
            try {
              await upsertMock(paper)
              setEditing(null)
              notify(`Saved mock paper "${paper.title}"`)
            } catch (error) {
              notify(`Mock paper was not saved: ${error instanceof Error ? error.message : 'database sync failed'}`)
            }
          }}
        />
      ) : null}
    </div>
  )
}
