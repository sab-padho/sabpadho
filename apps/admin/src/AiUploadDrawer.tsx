import { useEffect, useState, type ChangeEvent } from 'react'
import {
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  convertFileWithOpenAI,
  MAX_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_BYTES,
  type ExtractedNotes,
  type ExtractedQuestion,
  type ImportProgress,
} from './aiImport'
import { type ExamTarget } from './data'
import { QuestionImportReview } from './QuestionImportReview'
import { QUESTION_COLUMNS, OPTIONAL_QUESTION_COLUMNS, QUESTION_ASSIGNMENT_COLUMNS, QUESTION_EXCEL_PROMPT, EXAM_QUESTION_EXCEL_PROMPT, readQuestionWorkbook, questionValidationError } from './questionImport'
import { classifyQuestionsForExam, curriculumForExam, questionAssignmentError } from './questionClassification'
import { useAdmin } from './store'
import { Badge, Drawer, useToast } from './ui'

export function AiUploadDrawer({
  defaultMode = 'both',
  defaultSubjectId,
  defaultChapterId,
  defaultExamId,
  importType = 'ai',
  showPrompt = false,
  onClose,
}: {
  defaultMode?: 'questions' | 'notes' | 'both'
  defaultSubjectId?: string
  defaultChapterId?: string
  defaultExamId?: string
  importType?: 'ai' | 'excel'
  showPrompt?: boolean
  onClose: () => void
}) {
  const { data, token, importQuestions, importChapterNote, recordAiUploadUsage, source } = useAdmin()
  const notify = useToast()

  const isExcel = importType === 'excel'
  const [promptOpen, setPromptOpen] = useState(showPrompt)
  const examIds = data.exams.map((e) => e.id)
  const initialSubject =
    data.subjects.find((s) => s.id === defaultSubjectId) ?? data.subjects[0]
  const [subjectId, setSubjectId] = useState(initialSubject?.id ?? '')
  const activeSubject = data.subjects.find((s) => s.id === subjectId) ?? data.subjects[0]
  const [chapterId, setChapterId] = useState(
    defaultChapterId ?? activeSubject?.chapters[0]?.id ?? '',
  )
  const [scope, setScope] = useState<'chapter' | 'exam'>(defaultMode === 'questions' && !defaultSubjectId ? 'exam' : 'chapter')
  const [mode, setMode] = useState<'questions' | 'notes' | 'both'>(defaultMode)
  const [selectedExams, setSelectedExams] = useState<ExamTarget[]>(
    defaultExamId ? [defaultExamId] : [],
  )
  const examScope = scope === 'exam' && mode === 'questions'
  const eligibleSubjects = curriculumForExam(data.subjects, selectedExams[0] ?? '')
  const excelPrompt = examScope ? EXAM_QUESTION_EXCEL_PROMPT : QUESTION_EXCEL_PROMPT
  const [classificationWarning, setClassificationWarning] = useState('')
  const [classificationProgress, setClassificationProgress] = useState<string | null>(null)
  const [markNoteFree, setMarkNoteFree] = useState(true)
  const [serverKeyConfigured, setServerKeyConfigured] = useState<boolean | null>(null)
  const [serverModel, setServerModel] = useState('gpt-4o-mini')
  const [pageProgress, setPageProgress] = useState<ImportProgress>({ stage: 'reading', currentPage: 0, totalPages: 0 })
  const [file, setFile] = useState<File | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [questions, setQuestions] = useState<ExtractedQuestion[]>([])
  const [notes, setNotes] = useState<ExtractedNotes | null>(null)
  const [notesReviewMode, setNotesReviewMode] = useState<'edit' | 'preview'>('edit')
  const [previewLanguage, setPreviewLanguage] = useState<'en' | 'hi'>('en')
  const [documentInfo, setDocumentInfo] = useState<{ pageCount: number; pagesProcessed: number; truncated: boolean } | null>(null)
  const [tokenUsage, setTokenUsage] = useState<{ promptTokens: number; completionTokens: number; totalTokens: number } | null>(null)
  const [usageLogWarning, setUsageLogWarning] = useState('')

  const activeChapter =
    activeSubject?.chapters.find((c) => c.id === chapterId) ?? activeSubject?.chapters[0]

  useEffect(() => {
    if (isExcel && !examScope) return
    let cancelled = false
    void fetch('/api/admin/ai-import/config', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Could not check OpenAI configuration.')
        if (!cancelled) {
          setServerKeyConfigured(Boolean(payload.configured))
          setServerModel(String(payload.model || 'gpt-4o-mini'))
        }
      })
      .catch(() => { if (!cancelled) setServerKeyConfigured(false) })
    return () => { cancelled = true }
  }, [token, isExcel, examScope])

  function clearPreview() {
    setClassificationWarning('')
    setClassificationProgress(null)
    setQuestions([])
    setNotes(null)
    setDocumentInfo(null)
    setTokenUsage(null)
    setError(null)
  }

  function onSubjectChange(nextSubjectId: string) {
    clearPreview()
    setSubjectId(nextSubjectId)
    const subj = data.subjects.find((s) => s.id === nextSubjectId)
    setChapterId(subj?.chapters[0]?.id ?? '')
  }

  function toggleExam(exam: ExamTarget) {
    clearPreview()
    setSelectedExams((prev) => examScope ? [exam] : prev.includes(exam) ? prev.filter((item) => item !== exam) : [...prev, exam])
  }

  function handleFilePick(e: ChangeEvent<HTMLInputElement>) {
    clearPreview()
    const picked = e.target.files?.[0] ?? null
    const acceptedType = picked && (isExcel ? /\.xlsx$/i.test(picked.name) : (
      picked.type === 'application/pdf' ||
      picked.type === 'image/png' ||
      picked.type === 'image/jpeg' ||
      picked.type === 'image/webp' ||
      /\.(pdf|png|jpe?g|webp)$/i.test(picked.name)
    ))
    const isPdf = !isExcel && picked && (picked.type === 'application/pdf' || /\.pdf$/i.test(picked.name))
    const uploadLimit = isPdf ? MAX_PDF_UPLOAD_BYTES : MAX_UPLOAD_BYTES
    const sizeError = picked && picked.size > uploadLimit
    setFile(sizeError || !acceptedType ? null : picked)
    setDocumentInfo(null)
    setPageProgress({ stage: 'reading', currentPage: 0, totalPages: 0 })
    setTokenUsage(null)
    setUsageLogWarning('')
    setQuestions([])
    setNotes(null)
    setNotesReviewMode('edit')
    setError(
      sizeError
        ? `File is larger than the ${uploadLimit / (1024 * 1024)} MB upload limit. Choose a smaller file.`
        : picked && !acceptedType
          ? isExcel ? 'Upload an Excel .xlsx file.' : 'Unsupported file format. Upload a PDF, PNG, JPG, or WEBP image.'
          : null,
    )
  }

  async function assignToExam(items: ExtractedQuestion[]): Promise<ExtractedQuestion[]> {
    if (!examScope || !items.length) return items
    setClassificationProgress('Checking supplied categories; classifying missing assignments…')
    try {
      const result = await classifyQuestionsForExam({
        questions: items, subjects: eligibleSubjects, examId: selectedExams[0], token, allowAI: serverKeyConfigured === true,
        onProgress: (completed, total) => setClassificationProgress(`Classifying missing assignments: ${completed} of ${total} questions…`),
        onUsage: async (usage) => {
          await recordAiUploadUsage({ sourceFilename: file?.name || 'exam-upload', model: usage.model, extractionMode: 'questions', promptTokens: usage.promptTokens, completionTokens: usage.completionTokens, totalTokens: usage.totalTokens, pageCount: 0, pagesProcessed: 0 })
        },
      })
      setClassificationWarning(result.warning)
      return result.questions
    } finally {
      setClassificationProgress(null)
    }
  }

  async function runExtraction() {
    if (!file) {
      setError(isExcel ? 'Select an Excel workbook first.' : 'Select a PDF or image file first.')
      return
    }
    if (!examScope && (!activeSubject || !activeChapter)) {
      setError('Select a target subject and chapter.')
      return
    }
    if (!selectedExams.length || selectedExams.some((exam) => !examIds.includes(exam))) {
      setError('Select at least one exam related to this document.')
      return
    }
    if (examScope && (selectedExams.length !== 1 || !eligibleSubjects.length)) {
      setError('Select one exam with an existing subject/chapter curriculum for AI classification.')
      return
    }
    if (!isExcel && !serverKeyConfigured) {
      setError('Server OpenAI key is not configured. Set OPENAI_API_KEY in your Vercel project environment variables and redeploy.')
      return
    }
    clearPreview()
    setExtracting(true)
    setPageProgress({ stage: 'reading', currentPage: 0, totalPages: 0 })
    try {
      if (isExcel) {
        const imported = await readQuestionWorkbook(file)
        setQuestions(await assignToExam(imported))
        notify(`Preview ready: ${imported.length} questions. Review before publishing.`)
        return
      }
      const result = await convertFileWithOpenAI({
        file,
        mode,
        subjectName: examScope ? 'Mixed subjects from this exam' : activeSubject!.name,
        chapterTitle: examScope ? 'Mixed chapters; extract all source MCQs for classification' : activeChapter!.title,
        exams: selectedExams,
        token,
        onProgress: setPageProgress,
      })
      setQuestions(await assignToExam(result.questions))
      setNotes(result.notes ?? null)
      setDocumentInfo(result.documentInfo ?? null)
      setTokenUsage(result.usage)
      try {
        await recordAiUploadUsage({
          sourceFilename: file.name,
          model: result.model,
          extractionMode: mode,
          promptTokens: result.usage.promptTokens,
          completionTokens: result.usage.completionTokens,
          totalTokens: result.usage.totalTokens,
          pageCount: result.documentInfo?.pageCount ?? 0,
          pagesProcessed: result.documentInfo?.pagesProcessed ?? 0,
        })
        setUsageLogWarning('')
      } catch (usageError) {
        setUsageLogWarning(usageError instanceof Error ? usageError.message : 'Token usage could not be recorded.')
      }
      if (!result.questions.length && !result.notes) {
        setError('OpenAI processed the file, but no structured questions or notes were detected.')
      } else {
        notify(
          `Extracted ${result.questions.length} question${result.questions.length === 1 ? '' : 's'}${result.notes ? ' + structured chapter notes' : ''} · ${result.usage.totalTokens.toLocaleString()} tokens`,
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OpenAI extraction failed.')
    } finally {
      setExtracting(false)
    }
  }

  async function saveAllToCatalog() {
    if (!examScope && (!activeSubject || !activeChapter)) return
    if (!questions.length && !notes) return

    if (!selectedExams.length || selectedExams.some((exam) => !examIds.includes(exam))) {
      setError('Select at least one exam related to this document.')
      return
    }
    const invalidIndex = questions.findIndex((q) => questionValidationError(q) || (examScope && questionAssignmentError(q, eligibleSubjects)))
    if (invalidIndex !== -1) {
      setError(`Question ${invalidIndex + 1}: ${questionValidationError(questions[invalidIndex]) || questionAssignmentError(questions[invalidIndex], eligibleSubjects)}`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      let savedCount = 0
      if (questions.length > 0) {
        savedCount = await importQuestions(
          questions.map((q) => {
            const subject = examScope ? eligibleSubjects.find((item) => item.id === q.subjectId)! : activeSubject!
            const chapter = examScope ? subject.chapters.find((item) => item.id === q.chapterId)! : activeChapter!
            return {
              subjectId: subject.id,
              subjectName: subject.name,
              chapterId: chapter.id,
              chapterTitle: chapter.title,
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
            }
          }),
          examScope ? selectedExams[0] : undefined,
        )
        setQuestions([])
      }

      if (notes && activeSubject && activeChapter) {
        await importChapterNote({
          subjectId: activeSubject.id,
          chapterId: activeChapter.id,
          titleEn: notes.titleEn,
          titleHi: notes.titleHi,
          contentEn: notes.contentEn,
          contentHi: notes.contentHi,
          sections: notes.sections,
          keyPointsEn: notes.keyPointsEn,
          keyPointsHi: notes.keyPointsHi,
          shortcuts: notes.shortcuts,
          formulas: notes.formulas,
          isFree: markNoteFree,
          exams: selectedExams,
          status: 'Published',
          sourceFilename: file?.name,
        })
      }

      notify(
        `Saved ${savedCount ? `${savedCount} questions` : ''}${savedCount && notes ? ' and ' : ''}${notes ? 'chapter notes' : ''}`,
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
      title={isExcel ? 'Excel Question Importer' : 'AI PDF & Image Curriculum Importer'}
      subtitle={isExcel ? 'Upload up to 500 question rows, review, then insert into the question bank.' : 'Extract questions or notes from your document, review, then publish.'}
      onClose={() => { if (!extracting && !saving) onClose() }}
    >
      <fieldset disabled={extracting || saving} className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone="brand">{isExcel ? 'Excel .xlsx · maximum 500 questions' : `${serverModel} · PDF up to 10 MB / image up to 20 MB`}</Badge>
          <Badge tone="positive">
            {source === 'supabase' ? 'Supabase' : source === 'api' ? 'Local server' : 'Not connected'}
          </Badge>
        </div>

        {isExcel ? <section className="space-y-3 rounded-xl border border-line p-4">
          <h3 className="text-[14px] font-semibold">Required Excel format</h3>
          <p className="text-[12px] text-muted">One non-empty worksheet; row 1 is the header. Required: <code>{QUESTION_COLUMNS.join(', ')}</code>. Store options_en as a JSON array of four strings in one cell. correct_index is zero-based: 0, 1, 2 or 3.</p>
          <p className="text-[12px] text-muted">Example options_en cell: <code>{JSON.stringify(['wrack, rack', 'rack, rack', 'rack, wrack', 'wrack, wrack'])}</code>. Commas within an option are preserved. The first option has correct_index 0.</p>
          <p className="text-[12px] text-muted">Earlier spreadsheets with question, option_a–option_d and correct_answer (A–D) are also supported. Do not mix the two formats.</p>
          <p className="text-[12px] text-muted">Optional: <code>{OPTIONAL_QUESTION_COLUMNS.join(', ')}</code>. Explanation may be blank; difficulty defaults to Medium. Hindi question and options must be supplied together.</p>
          {examScope ? <p className="text-[12px] text-muted">Optional category columns: <code>{QUESTION_ASSIGNMENT_COLUMNS.join(', ')}</code>. Use existing IDs or unambiguous names. Known chapters determine their subject without AI. Supplied subjects are kept; AI only fills missing chapters. Invalid or ambiguous values are flagged for manual review.</p> : null}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPromptOpen(!promptOpen)}>{promptOpen ? 'Hide AI Prompt' : 'Show AI Prompt'}</button>
          {promptOpen ? <div className="space-y-2">
            <p className="text-[12px] text-muted">Attach your PDF/images in any AI tool and use this prompt. Review its output before upload.</p>
            <textarea aria-label="AI prompt for question Excel" readOnly rows={12} className="field text-[12px]" value={excelPrompt} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void navigator.clipboard.writeText(excelPrompt).then(() => notify('AI prompt copied')).catch(() => setError('Could not copy automatically. Select and copy the prompt text above.')) }}>Copy AI Prompt</button>
          </div> : null}
        </section> : null}

        <section className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
          <h3 className="text-[14.5px] font-semibold text-ink">1. Target {examScope ? 'Exam' : 'Chapter & Exams'}</h3>
          <div className="flex flex-wrap gap-2" aria-label="Import scope">
            <button type="button" aria-pressed={examScope} className={`btn btn-sm ${examScope ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { clearPreview(); setScope('exam'); setMode('questions'); setSelectedExams((exams) => exams.slice(0, 1)) }}>Entire exam · AI auto-classify</button>
            <button type="button" aria-pressed={!examScope} className={`btn btn-sm ${!examScope ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { clearPreview(); setScope('chapter') }}>Single subject / chapter</button>
          </div>
          {examScope ? <p className="text-[12px] text-muted">Select one exam and upload a full question paper or workbook with mixed subjects. Supplied Excel subjects/chapters are preserved; AI fills only missing assignments using this exam’s existing curriculum. Review and correct assignments before saving. AI is not needed when every row already has valid categories.</p> : null}
          {examScope && selectedExams.length > 0 && !eligibleSubjects.length ? <p role="alert" className="text-[12px] text-negative">This exam needs subjects with chapters before auto-classification is available. Configure its curriculum first.</p> : null}
          {!examScope && (!data.subjects.length || !activeSubject?.chapters.length || !examIds.length) ? <p role="alert" className="text-[12px] text-negative">Create at least one exam, subject and chapter before importing.</p> : null}
          {!examScope && <div className="grid gap-3 sm:grid-cols-2">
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
                onChange={(e) => { clearPreview(); setChapterId(e.target.value) }}
                className="field"
              >
                {(activeSubject?.chapters ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>}

          {!isExcel && !examScope && <div>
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
                  onClick={() => { clearPreview(); setMode(opt.id); setScope('chapter') }}
                  className={`btn btn-sm ${mode === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>}

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Which {examScope ? 'exam is' : 'exam(s) is'} this document for? (required)</label>
            <p className="mb-2 text-[12px] text-muted">{examScope ? 'Select exactly one exam. No subject or chapter selection is needed before uploading.' : 'Select at least one related exam. All imported questions will use these exams and the selected subject/chapter.'}</p>
            <div className="flex flex-wrap gap-1.5">
              {examIds.map((exam) => {
                const active = selectedExams.includes(exam)
                return (
                  <button
                    key={exam}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleExam(exam)}
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {active ? <Check size={13} /> : null}
                    {data.exams.find((item) => item.id === exam)?.label || exam}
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14.5px] font-semibold text-ink">2. Upload {isExcel ? 'Excel workbook' : 'PDF or Image'}</h3>
            {(!isExcel || examScope) && <Badge tone={serverKeyConfigured ? 'positive' : serverKeyConfigured === false ? 'warning' : 'neutral'}>
              {serverKeyConfigured === null ? 'Checking server key…' : serverKeyConfigured ? `${serverModel} server key ready` : isExcel && examScope ? 'No AI key · categorized Excel still works' : 'Set OPENAI_API_KEY in Vercel'}
            </Badge>}
          </div>
          {!isExcel ? <p className="text-[12px] text-muted">Analysis per request: up to 50 PDF pages / 45,000 text characters, 2 scanned page images and 50 MCQs. Split larger documents; check the preview for partial-coverage warnings.</p> : null}
          {(!isExcel || examScope) && <p className="text-[11.5px] text-muted">Your secret stays on the server and is never sent to this browser. Configure <code>OPENAI_API_KEY</code> in Vercel → Project Settings → Environment Variables, then redeploy.</p>}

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
                  {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to replace
                </span>
              </>
            ) : (
              <>
                <Upload size={22} className="text-muted" />
                <strong className="text-[13.5px] text-ink">
                  {isExcel ? 'Choose an Excel .xlsx workbook' : 'Choose a PDF or Image (PNG, JPG, WEBP)'}
                </strong>
                <span className="text-[12px] text-muted">
                  {isExcel ? 'Maximum 500 question rows excluding headers · .xlsx only · up to 20 MB' : 'PDF up to 10 MB · PNG, JPG, WEBP up to 20 MB · Images are optimized before processing'}
                </span>
              </>
            )}
            <input
              id="ai-file-upload"
              type="file"
              accept={isExcel ? '.xlsx' : '.pdf,image/png,image/jpeg,image/webp'}
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          {classificationProgress ? <p role="status" className="text-[13px] font-medium text-brand">{classificationProgress}</p> : null}
          {extracting && !isExcel && !classificationProgress ? (
            <div className="space-y-1.5 rounded-lg border border-line bg-surface p-3" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="font-medium text-ink">{pageProgress.stage === 'reading' ? pageProgress.totalPages ? `Reading PDF page ${pageProgress.currentPage} of ${pageProgress.totalPages}` : 'Opening PDF…' : `All pages read · waiting for ${serverModel}`}</span>
                {pageProgress.stage === 'reading' && pageProgress.totalPages ? <span className="num text-muted">{Math.round((pageProgress.currentPage / pageProgress.totalPages) * 100)}%</span> : null}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className={`h-full rounded-full bg-brand transition-[width] duration-200 ${pageProgress.stage === 'model' ? 'w-full animate-pulse' : ''}`} style={pageProgress.stage === 'reading' ? { width: `${pageProgress.totalPages ? (pageProgress.currentPage / pageProgress.totalPages) * 100 : 4}%` } : undefined} />
              </div>
              {pageProgress.stage === 'model' ? <p className="text-[11px] text-muted">Page extraction is complete. The model is structuring and rewriting the content.</p> : null}
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="rounded-xl border border-negative/30 bg-negative-soft whitespace-pre-line px-3.5 py-2.5 text-[13px] text-negative">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={!file || extracting || saving || (!isExcel && !serverKeyConfigured) || !selectedExams.length || (examScope ? selectedExams.length !== 1 || !eligibleSubjects.length : !activeChapter)}
            onClick={() => void runExtraction()}
            className="btn btn-primary w-full"
          >
            {extracting ? (
              <>
                <Loader2 size={15} className="animate-spin" /> {classificationProgress || (isExcel ? 'Reading workbook…' : 'Converting with OpenAI…')}
              </>
            ) : (
              <>
                <Sparkles size={15} /> {isExcel ? examScope ? 'Validate, AI Classify & Preview Excel' : 'Validate & Preview Excel' : 'Extract & Preview with AI'}
              </>
            )}
          </button>
        </section>

        {(questions.length > 0 || notes) && (
          <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <h3 className="text-[14.5px] font-semibold text-ink">
              3. Review &amp; Publish ({questions.length} MCQs{notes ? ' + 1 Note' : ''})
            </h3>
            <p className="text-[12px] text-muted">Target: {selectedExams.join(', ')} · {examScope ? 'Entire exam · per-question AI assignments' : `${activeSubject?.name} · ${activeChapter?.title}`}</p>
            {documentInfo ? <p className={`text-[12px] ${documentInfo.truncated ? 'text-warning' : 'text-muted'}`}>
              PDF pages processed: {documentInfo.pagesProcessed} of {documentInfo.pageCount}.{documentInfo.truncated ? ' The upload exceeded the current analysis limit; review coverage and split the source into smaller files before publishing.' : ''}
            </p> : null}
            {tokenUsage ? <p className="text-[12px] text-muted">OpenAI tokens: {tokenUsage.promptTokens.toLocaleString()} input + {tokenUsage.completionTokens.toLocaleString()} output = <strong className="text-ink">{tokenUsage.totalTokens.toLocaleString()} total</strong></p> : null}
            {usageLogWarning ? <p role="alert" className="text-[12px] text-negative">{usageLogWarning}</p> : null}

            {notes ? (
              <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge tone="brand">Rewritten study note · {notes.sections.length} sections</Badge>
                    <p className="mt-1 text-[11.5px] text-muted">Choose preview to see how learners will read this note, or edit to adjust it before publishing.</p>
                  </div>
                  <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
                    {(['edit', 'preview'] as const).map((view) => <button key={view} type="button" onClick={() => setNotesReviewMode(view)} className={`rounded-md px-3 py-1.5 text-[12px] font-semibold ${notesReviewMode === view ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}>{view === 'edit' ? 'Edit' : 'Learner preview'}</button>)}
                  </div>
                </div>

                {notesReviewMode === 'edit' ? (
                  <div className="space-y-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input aria-label="Note title in English" value={notes.titleEn} onChange={(e) => setNotes({ ...notes, titleEn: e.target.value })} className="field" placeholder="Note title (EN)" />
                      <input aria-label="Note title in Hindi" value={notes.titleHi} onChange={(e) => setNotes({ ...notes, titleHi: e.target.value })} className="field" placeholder="शीर्षक (हिंदी)" />
                      <textarea aria-label="Overview in English" rows={3} value={notes.contentEn} onChange={(e) => setNotes({ ...notes, contentEn: e.target.value })} className="field" placeholder="Overview (English)" />
                      <textarea aria-label="Overview in Hindi" rows={3} value={notes.contentHi} onChange={(e) => setNotes({ ...notes, contentHi: e.target.value })} className="field" placeholder="सारांश (हिंदी)" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[12.5px]">Topic sections</strong>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNotes({ ...notes, sections: [...notes.sections, { headingEn: '', headingHi: '', contentEn: '', contentHi: '', bulletsEn: [], bulletsHi: [] }] })}>Add section</button>
                    </div>
                    {notes.sections.map((section, index) => (
                      <article key={index} className="space-y-2 rounded-lg border border-line bg-surface p-3">
                        <div className="flex items-center justify-between">
                          <strong className="text-[12.5px] text-ink">Section {index + 1}</strong>
                          <button type="button" aria-label={`Remove section ${index + 1}`} onClick={() => setNotes({ ...notes, sections: notes.sections.filter((_, i) => i !== index) })} className="text-negative"><Trash2 size={14} /></button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input aria-label={`Section ${index + 1} heading English`} value={section.headingEn} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, headingEn: e.target.value } : item) })} className="field" placeholder="Section heading (EN)" />
                          <input aria-label={`Section ${index + 1} heading Hindi`} value={section.headingHi} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, headingHi: e.target.value } : item) })} className="field" placeholder="खंड शीर्षक (हिंदी)" />
                          <textarea aria-label={`Section ${index + 1} content English`} rows={4} value={section.contentEn} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, contentEn: e.target.value } : item) })} className="field" placeholder="Explanation (EN)" />
                          <textarea aria-label={`Section ${index + 1} content Hindi`} rows={4} value={section.contentHi} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, contentHi: e.target.value } : item) })} className="field" placeholder="व्याख्या (हिंदी)" />
                          <textarea aria-label={`Section ${index + 1} takeaways English`} rows={2} value={section.bulletsEn.join('\n')} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, bulletsEn: e.target.value.split('\n').map((bullet) => bullet.trim()).filter(Boolean) } : item) })} className="field" placeholder="One takeaway per line (EN)" />
                          <textarea aria-label={`Section ${index + 1} takeaways Hindi`} rows={2} value={section.bulletsHi.join('\n')} onChange={(e) => setNotes({ ...notes, sections: notes.sections.map((item, i) => i === index ? { ...item, bulletsHi: e.target.value.split('\n').map((bullet) => bullet.trim()).filter(Boolean) } : item) })} className="field" placeholder="एक मुख्य बात प्रति पंक्ति (हिंदी)" />
                        </div>
                      </article>
                    ))}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <textarea rows={3} className="field" placeholder="Key revision points (one per line, EN)" value={notes.keyPointsEn.join('\n')} onChange={(e) => setNotes({ ...notes, keyPointsEn: e.target.value.split('\n').map((line) => line.trim()).filter(Boolean) })} />
                      <textarea rows={3} className="field" placeholder="मुख्य पुनरावृत्ति बिंदु (प्रति पंक्ति एक, हिंदी)" value={notes.keyPointsHi.join('\n')} onChange={(e) => setNotes({ ...notes, keyPointsHi: e.target.value.split('\n').map((line) => line.trim()).filter(Boolean) })} />
                    </div>
                    <div className="space-y-2 rounded-lg border border-amber-300/60 bg-amber-50/60 p-3">
                      <div className="flex items-center justify-between"><strong className="text-[12.5px]">Memory shortcuts (optional)</strong><button type="button" className="text-[12px] font-medium text-brand-ink" onClick={() => setNotes({ ...notes, shortcuts: [...notes.shortcuts, { titleEn: '', titleHi: '', tipEn: '', tipHi: '' }] })}>Add shortcut</button></div>
                      {notes.shortcuts.map((shortcut, index) => <div key={index} className="grid gap-2 rounded-lg border border-amber-300/50 bg-white/80 p-2 sm:grid-cols-2"><div className="flex items-center justify-between sm:col-span-2"><strong className="text-[11.5px]">Shortcut {index + 1}</strong><button type="button" aria-label={`Remove shortcut ${index + 1}`} onClick={() => setNotes({ ...notes, shortcuts: notes.shortcuts.filter((_, i) => i !== index) })} className="text-negative"><Trash2 size={13} /></button></div><input className="field" aria-label={`Shortcut ${index + 1} title English`} placeholder="Trick name (EN)" value={shortcut.titleEn} onChange={(e) => setNotes({ ...notes, shortcuts: notes.shortcuts.map((item, i) => i === index ? { ...item, titleEn: e.target.value } : item) })} /><input className="field" aria-label={`Shortcut ${index + 1} title Hindi`} placeholder="ट्रिक का नाम" value={shortcut.titleHi} onChange={(e) => setNotes({ ...notes, shortcuts: notes.shortcuts.map((item, i) => i === index ? { ...item, titleHi: e.target.value } : item) })} /><textarea className="field" rows={2} aria-label={`Shortcut ${index + 1} tip English`} placeholder="How it helps (EN)" value={shortcut.tipEn} onChange={(e) => setNotes({ ...notes, shortcuts: notes.shortcuts.map((item, i) => i === index ? { ...item, tipEn: e.target.value } : item) })} /><textarea className="field" rows={2} aria-label={`Shortcut ${index + 1} tip Hindi`} placeholder="कैसे याद रखें / हल करें" value={shortcut.tipHi} onChange={(e) => setNotes({ ...notes, shortcuts: notes.shortcuts.map((item, i) => i === index ? { ...item, tipHi: e.target.value } : item) })} /></div>)}
                    </div>
                    <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
                      <div className="flex items-center justify-between"><strong className="text-[12.5px]">Formulas &amp; rules</strong><button type="button" className="text-[12px] font-medium text-brand-ink" onClick={() => setNotes({ ...notes, formulas: [...notes.formulas, { label: '', expr: '' }] })}>Add formula</button></div>
                      {notes.formulas.map((formula, index) => <div key={index} className="flex gap-2"><input className="field" aria-label={`Formula ${index + 1} label`} placeholder="Label" value={formula.label} onChange={(e) => setNotes({ ...notes, formulas: notes.formulas.map((item, i) => i === index ? { ...item, label: e.target.value } : item) })} /><input className="field font-mono" aria-label={`Formula ${index + 1} expression`} placeholder="Expression" value={formula.expr} onChange={(e) => setNotes({ ...notes, formulas: notes.formulas.map((item, i) => i === index ? { ...item, expr: e.target.value } : item) })} /><button type="button" aria-label={`Remove formula ${index + 1}`} onClick={() => setNotes({ ...notes, formulas: notes.formulas.filter((_, i) => i !== index) })} className="shrink-0 text-negative"><Trash2 size={14} /></button></div>)}
                    </div>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-line bg-surface">
                    <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2/50 px-4 py-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Learner view</span>
                      <div className="flex gap-1"><button type="button" onClick={() => setPreviewLanguage('en')} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${previewLanguage === 'en' ? 'bg-brand text-white' : 'text-muted'}`}>EN</button><button type="button" onClick={() => setPreviewLanguage('hi')} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${previewLanguage === 'hi' ? 'bg-brand text-white' : 'text-muted'}`}>हिंदी</button></div>
                    </div>
                    <div className="space-y-4 p-4">
                      <div><h4 className="font-display text-[19px] font-semibold text-ink">{previewLanguage === 'hi' ? notes.titleHi || notes.titleEn : notes.titleEn}</h4>{(previewLanguage === 'hi' ? notes.contentHi || notes.contentEn : notes.contentEn) ? <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-muted">{previewLanguage === 'hi' ? notes.contentHi || notes.contentEn : notes.contentEn}</p> : null}</div>
                      {notes.sections.map((section, index) => {
                        const heading = previewLanguage === 'hi' ? section.headingHi || section.headingEn : section.headingEn
                        const content = previewLanguage === 'hi' ? section.contentHi || section.contentEn : section.contentEn
                        const bullets = previewLanguage === 'hi' && section.bulletsHi.length ? section.bulletsHi : section.bulletsEn
                        return <article key={index} className="rounded-xl border border-line bg-surface-2/40 p-3"><div className="flex gap-2.5"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{index + 1}</span><div className="min-w-0 flex-1"><h5 className="text-[13.5px] font-semibold text-ink">{heading}</h5>{content ? <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">{content}</p> : null}{bullets.length ? <ul className="mt-2 space-y-1">{bullets.map((bullet, bulletIndex) => <li key={bulletIndex} className="flex gap-2 text-[12.5px] text-ink-soft"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand" />{bullet}</li>)}</ul> : null}</div></div></article>
                      })}
                      {notes.shortcuts.length ? <div className="grid gap-2 sm:grid-cols-2">{notes.shortcuts.map((shortcut, index) => <details key={index} className="group rounded-xl border border-amber-300/60 bg-gradient-to-br from-amber-50 to-orange-50 p-3 text-amber-950 dark:border-amber-400/40 dark:from-amber-950/70 dark:to-orange-950/50 dark:text-amber-100"><summary className="cursor-pointer list-none text-[12.5px] font-semibold text-amber-950 dark:text-amber-100">⚡ {previewLanguage === 'hi' ? shortcut.titleHi || shortcut.titleEn : shortcut.titleEn}<span className="ml-2 text-[10px] font-medium text-amber-800/70 dark:text-amber-300/80">{previewLanguage === 'hi' ? 'टैप करके देखें' : 'tap to reveal'}</span></summary><p className="mt-2 text-[12px] leading-relaxed text-amber-950 dark:text-amber-100">{previewLanguage === 'hi' ? shortcut.tipHi || shortcut.tipEn : shortcut.tipEn}</p></details>)}</div> : null}
                      {(previewLanguage === 'hi' ? notes.keyPointsHi : notes.keyPointsEn).length ? <div><h5 className="text-[11px] font-semibold uppercase tracking-wider text-muted">{previewLanguage === 'hi' ? 'मुख्य पुनरावृत्ति बिंदु' : 'Quick revision'}</h5><ul className="mt-2 space-y-1.5">{(previewLanguage === 'hi' ? notes.keyPointsHi : notes.keyPointsEn).map((point, index) => <li key={index} className="flex gap-2 text-[12.5px] text-ink-soft"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand" />{point}</li>)}</ul></div> : null}
                      {notes.formulas.length ? <div className="grid gap-2 sm:grid-cols-2">{notes.formulas.map((formula, index) => <div key={index} className="rounded-lg border border-line bg-surface p-3"><p className="text-[11px] text-muted">{formula.label}</p><p className="mt-1 font-mono text-[13px] font-semibold text-ink">{formula.expr}</p></div>)}</div> : null}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {classificationWarning ? <p role="alert" className="whitespace-pre-line text-[12px] text-warning">{classificationWarning}</p> : null}
            {examScope ? <p className="text-[12px] text-muted">Supplied and AI-assigned subjects/chapters are editable below. {questions.filter((q) => questionAssignmentError(q, eligibleSubjects)).length} questions need assignment review. Unassigned or invalid assignments cannot be saved.</p> : null}
            <QuestionImportReview questions={questions} onChange={setQuestions} subjects={examScope ? eligibleSubjects : undefined} disabled={saving || extracting} />

            {error ? <p role="alert" className="whitespace-pre-line text-[13px] text-negative">{error}</p> : null}
            <button
              type="button"
              disabled={saving || extracting || !selectedExams.length || questions.some((q) => Boolean(questionValidationError(q) || (examScope && questionAssignmentError(q, eligibleSubjects))))}
              onClick={() => void saveAllToCatalog()}
              className="btn btn-primary w-full"
            >
              {saving ? 'Publishing…' : 'Save & Publish to SabPadho'}
            </button>
          </section>
        )}
      </fieldset>
    </Drawer>
  )
}
