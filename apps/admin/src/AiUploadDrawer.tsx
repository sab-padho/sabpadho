import { useState, type ChangeEvent } from 'react'
import {
  Check,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  convertFileWithOpenAI,
  getOpenAIApiKey,
  setOpenAIApiKey,
  type ExtractedNotes,
  type ExtractedQuestion,
} from './aiImport'
import { DEFAULT_EXAM_TARGETS, type Difficulty, type ExamTarget } from './data'
import { useAdmin } from './store'
import { Badge, Drawer, useToast } from './ui'

export function AiUploadDrawer({
  defaultMode = 'both',
  defaultSubjectId,
  defaultChapterId,
  defaultExamId,
  onClose,
}: {
  defaultMode?: 'questions' | 'notes' | 'both'
  defaultSubjectId?: string
  defaultChapterId?: string
  defaultExamId?: string
  onClose: () => void
}) {
  const { data, importQuestions, importChapterNote, source } = useAdmin()
  const notify = useToast()

  const examIds = data.exams.length > 0 ? data.exams.map((e) => e.id) : DEFAULT_EXAM_TARGETS
  const initialSubject =
    data.subjects.find((s) => s.id === defaultSubjectId) ?? data.subjects[0]
  const [subjectId, setSubjectId] = useState(initialSubject?.id ?? 'maths')
  const activeSubject = data.subjects.find((s) => s.id === subjectId) ?? data.subjects[0]
  const [chapterId, setChapterId] = useState(
    defaultChapterId ?? activeSubject?.chapters[0]?.id ?? '',
  )
  const [mode, setMode] = useState<'questions' | 'notes' | 'both'>(defaultMode)
  const [selectedExams, setSelectedExams] = useState<ExamTarget[]>(
    defaultExamId ? [defaultExamId] : examIds.slice(0, 2),
  )
  const [markNoteFree, setMarkNoteFree] = useState(true)
  const [apiKey, setApiKey] = useState(getOpenAIApiKey)
  const [showKeyField, setShowKeyField] = useState(() => !getOpenAIApiKey())
  const [file, setFile] = useState<File | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [questions, setQuestions] = useState<ExtractedQuestion[]>([])
  const [notes, setNotes] = useState<ExtractedNotes | null>(null)

  const activeChapter =
    activeSubject?.chapters.find((c) => c.id === chapterId) ?? activeSubject?.chapters[0]

  function onSubjectChange(nextSubjectId: string) {
    setSubjectId(nextSubjectId)
    const subj = data.subjects.find((s) => s.id === nextSubjectId)
    if (subj?.chapters[0]) {
      setChapterId(subj.chapters[0].id)
    }
  }

  function toggleExam(exam: ExamTarget) {
    setSelectedExams((prev) =>
      prev.includes(exam)
        ? prev.length > 1
          ? prev.filter((item) => item !== exam)
          : prev
        : [...prev, exam],
    )
  }

  function handleFilePick(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    setFile(picked)
    setError(null)
  }

  async function runExtraction() {
    if (!file) {
      setError('Select a PDF or image file first.')
      return
    }
    if (!activeSubject || !activeChapter) {
      setError('Select a target subject and chapter.')
      return
    }
    setError(null)
    setExtracting(true)
    try {
      if (apiKey.trim()) {
        setOpenAIApiKey(apiKey.trim())
      }
      const result = await convertFileWithOpenAI({
        file,
        mode,
        subjectName: activeSubject.name,
        chapterTitle: activeChapter.title,
        exams: selectedExams,
        apiKey: apiKey.trim(),
      })
      setQuestions(result.questions)
      setNotes(result.notes ?? null)
      if (!result.questions.length && !result.notes) {
        setError('OpenAI processed the file, but no structured questions or notes were detected.')
      } else {
        notify(
          `Extracted ${result.questions.length} question${result.questions.length === 1 ? '' : 's'}${result.notes ? ' + structured chapter notes' : ''}`,
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OpenAI extraction failed.')
    } finally {
      setExtracting(false)
    }
  }

  function updateQuestion(index: number, patch: Partial<ExtractedQuestion>) {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q)))
  }

  function removeQuestion(index: number) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function saveAllToCatalog() {
    if (!activeSubject || !activeChapter) return
    if (!questions.length && !notes) return

    setSaving(true)
    setError(null)
    try {
      let savedCount = 0
      if (questions.length > 0) {
        savedCount = await importQuestions(
          questions.map((q) => ({
            subjectId: activeSubject.id,
            subjectName: activeSubject.name,
            chapterId: activeChapter.id,
            chapterTitle: activeChapter.title,
            promptEn: q.promptEn,
            promptHi: q.promptHi,
            optionsEn: q.optionsEn,
            optionsHi: q.optionsHi,
            correct: q.correct,
            explanationEn: q.explanationEn,
            explanationHi: q.explanationHi,
            difficulty: q.difficulty,
            exams: selectedExams,
            status: 'Published',
            sourceFilename: file?.name,
          })),
        )
      }

      if (notes) {
        await importChapterNote({
          subjectId: activeSubject.id,
          chapterId: activeChapter.id,
          titleEn: notes.titleEn,
          titleHi: notes.titleHi,
          contentEn: notes.contentEn,
          contentHi: notes.contentHi,
          keyPointsEn: notes.keyPointsEn,
          keyPointsHi: notes.keyPointsHi,
          formulas: notes.formulas,
          isFree: markNoteFree,
          exams: selectedExams,
          status: 'Published',
          sourceFilename: file?.name,
        })
      }

      notify(
        `Saved ${savedCount ? `${savedCount} questions` : ''}${savedCount && notes ? ' and ' : ''}${notes ? 'chapter notes' : ''} & synced live`,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save extracted items.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      title="AI PDF & Image Curriculum Importer"
      subtitle="Convert question papers, textbook scans, or coaching sheets into bilingual MCQs & structured chapter notes."
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone="brand">OpenAI GPT-4o Vision + JSON</Badge>
          <Badge tone="positive">
            {source === 'supabase' ? 'Supabase + SabPadho Live Sync' : 'SabPadho Live Sync'}
          </Badge>
        </div>

        <section className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
          <h3 className="text-[14.5px] font-semibold text-ink">1. Target Chapter &amp; Exams</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold">Subject</label>
              <select
                value={subjectId}
                onChange={(e) => onSubjectChange(e.target.value)}
                className="field"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold">Chapter</label>
              <select
                value={activeChapter?.id ?? ''}
                onChange={(e) => setChapterId(e.target.value)}
                className="field"
              >
                {(activeSubject?.chapters ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Extraction Mode</label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'both', label: 'Questions + Study Notes' },
                  { id: 'questions', label: 'Questions Only' },
                  { id: 'notes', label: 'Study Notes Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`btn btn-sm ${mode === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Tag Target Exams</label>
            <div className="flex flex-wrap gap-1.5">
              {examIds.map((exam) => {
                const active = selectedExams.includes(exam)
                return (
                  <button
                    key={exam}
                    type="button"
                    onClick={() => toggleExam(exam)}
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {active ? <Check size={13} /> : null}
                    {exam}
                  </button>
                )
              })}
            </div>
          </div>

          {mode !== 'questions' ? (
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-soft">
              <input
                type="checkbox"
                checked={markNoteFree}
                onChange={(e) => setMarkNoteFree(e.target.checked)}
              />
              Allow free preview on SabPadho chapter primer
            </label>
          ) : null}
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold text-ink">2. Upload PDF or Image</h3>
            <button
              type="button"
              onClick={() => setShowKeyField((v) => !v)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline"
            >
              <KeyRound size={13} />
              {apiKey ? 'OpenAI Key Configured' : 'Set OpenAI API Key'}
            </button>
          </div>

          {showKeyField ? (
            <div>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                autoComplete="off"
                className="field font-mono text-[13px]"
              />
              <p className="mt-1 text-[11.5px] text-muted">
                Stored locally in this browser or read from <code>VITE_OPENAI_API_KEY</code>.
              </p>
            </div>
          ) : null}

          <label
            htmlFor="ai-file-upload"
            className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-surface p-5 text-center transition hover:border-brand"
          >
            {file ? (
              <>
                {file.type.includes('pdf') ? (
                  <FileText size={22} className="text-brand" />
                ) : (
                  <ImageIcon size={22} className="text-brand" />
                )}
                <strong className="text-[13.5px] text-ink">{file.name}</strong>
                <span className="text-[12px] text-muted">
                  {(file.size / 1024).toFixed(1)} KB · Click to replace
                </span>
              </>
            ) : (
              <>
                <Upload size={22} className="text-muted" />
                <strong className="text-[13.5px] text-ink">
                  Choose a PDF or Image (PNG, JPG, WEBP)
                </strong>
                <span className="text-[12px] text-muted">
                  Supports digital PDFs, scanned question papers &amp; handwritten notes
                </span>
              </>
            )}
            <input
              id="ai-file-upload"
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          {error ? (
            <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={!file || extracting}
            onClick={() => void runExtraction()}
            className="btn btn-primary w-full"
          >
            {extracting ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Converting with OpenAI…
              </>
            ) : (
              <>
                <Sparkles size={15} /> Convert with OpenAI
              </>
            )}
          </button>
        </section>

        {(questions.length > 0 || notes) && (
          <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <h3 className="text-[14.5px] font-semibold text-ink">
              3. Review &amp; Publish ({questions.length} MCQs{notes ? ' + 1 Note' : ''})
            </h3>

            {notes ? (
              <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3">
                <Badge tone="brand">Extracted Chapter Notes</Badge>
                <input
                  value={notes.titleEn}
                  onChange={(e) => setNotes({ ...notes, titleEn: e.target.value })}
                  className="field"
                />
                <textarea
                  rows={3}
                  value={notes.contentEn}
                  onChange={(e) => setNotes({ ...notes, contentEn: e.target.value })}
                  className="field"
                />
              </div>
            ) : null}

            {questions.map((q, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-3"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-[13px]">Question #{idx + 1}</strong>
                  <div className="flex items-center gap-2">
                    <select
                      value={q.difficulty}
                      onChange={(e) =>
                        updateQuestion(idx, { difficulty: e.target.value as Difficulty })
                      }
                      className="rounded-md border border-line bg-surface px-2 py-1 text-[12px]"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeQuestion(idx)}
                      className="text-negative"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={q.promptEn}
                  onChange={(e) => updateQuestion(idx, { promptEn: e.target.value })}
                  className="field text-[13px]"
                />
              </div>
            ))}

            <button
              type="button"
              disabled={saving}
              onClick={() => void saveAllToCatalog()}
              className="btn btn-primary w-full"
            >
              {saving ? 'Publishing…' : 'Save & Publish to SabPadho'}
            </button>
          </section>
        )}
      </div>
    </Drawer>
  )
}
