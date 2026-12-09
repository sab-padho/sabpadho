import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { ExtractedQuestion } from './aiImport'
import { questionValidationError } from './questionImport'
import { questionAssignmentError } from './questionClassification'
import type { Subject } from './data'

export function QuestionImportReview({ questions, onChange, subjects, disabled = false }: {
  questions: ExtractedQuestion[]
  onChange: (questions: ExtractedQuestion[]) => void
  subjects?: Subject[]
  disabled?: boolean
}) {
  const [page, setPage] = useState(0)
  const pageSize = 10
  const currentPage = Math.min(page, Math.max(0, Math.ceil(questions.length / pageSize) - 1))
  function update(index: number, patch: Partial<ExtractedQuestion>) {
    onChange(questions.map((question, i) => i === index ? { ...question, ...patch } : question))
  }
  return <fieldset disabled={disabled} className="space-y-3">
    <p className="text-[12px] text-muted">Review every question, option and answer before publishing. You can edit or remove items. Nothing is inserted until you confirm below.</p>
    {questions.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((q, offset) => {
      const index = currentPage * pageSize + offset
      const error = questionValidationError(q) || (subjects ? questionAssignmentError(q, subjects) : null)
      const subject = subjects?.find((item) => item.id === q.subjectId)
      return <article key={index} className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[13px]">Question #{index + 1}</strong>
          <button type="button" aria-label={`Remove question ${index + 1}`} onClick={() => onChange(questions.filter((_, i) => i !== index))} className="btn btn-ghost btn-sm text-negative"><Trash2 size={14} /> Remove</button>
        </div>
        {subjects && (q.subjectName || q.chapterTitle) ? <p className="text-[12px] text-muted">Excel categories: {q.subjectName || q.subjectId || 'No subject'} / {q.chapterTitle || q.chapterId || 'No chapter'}</p> : null}
        {subjects ? <div className="grid gap-2 rounded-lg border border-line p-2 sm:grid-cols-2">
          <label className="block text-[12px]">Assigned subject<select className="field mt-1" value={subject?.id ?? ''} onChange={(e) => update(index, { subjectId: e.target.value, chapterId: '' })}>
            <option value="">Needs review — choose subject</option>
            {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="block text-[12px]">Assigned chapter<select className="field mt-1" value={subject?.chapters.some((chapter) => chapter.id === q.chapterId) ? q.chapterId : ''} onChange={(e) => update(index, { chapterId: e.target.value })} disabled={!subject || disabled}>
            <option value="">Needs review — choose chapter</option>
            {subject?.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
          </select></label>
        </div> : null}
        <label className="block text-[12px]">Question<textarea rows={2} value={q.promptEn} onChange={(e) => update(index, { promptEn: e.target.value })} className="field mt-1" /></label>
        <div className="grid gap-2 sm:grid-cols-2">
          {q.optionsEn.map((option, optionIndex) => <label key={optionIndex} className="block text-[12px]">Option {String.fromCharCode(65 + optionIndex)}<input className="field mt-1" value={option} onChange={(e) => {
            const optionsEn = [...q.optionsEn] as ExtractedQuestion['optionsEn']
            optionsEn[optionIndex] = e.target.value
            update(index, { optionsEn })
          }} /></label>)}
          <label className="block text-[12px]">Correct answer<select className="field mt-1" value={q.correct} onChange={(e) => update(index, { correct: Number(e.target.value) as ExtractedQuestion['correct'] })}>
            <option value={-1}>Choose an answer</option>
            {['A', 'B', 'C', 'D'].map((letter, i) => <option key={letter} value={i}>{letter}</option>)}
          </select></label>
          <label className="block text-[12px]">Difficulty<select className="field mt-1" value={q.difficulty} onChange={(e) => update(index, { difficulty: e.target.value as ExtractedQuestion['difficulty'] })}>{['Easy', 'Medium', 'Hard'].map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <label className="block text-[12px]">Explanation (optional)<textarea className="field mt-1" rows={2} value={q.explanationEn} onChange={(e) => update(index, { explanationEn: e.target.value })} /></label>
        <details className="text-[12px]">
          <summary className="cursor-pointer font-medium">Hindi translation (optional){q.promptHi ? ' · included' : ''}</summary>
          <div className="mt-2 space-y-2">
            <label className="block">Question (Hindi)<textarea className="field mt-1" value={q.promptHi} onChange={(e) => update(index, { promptHi: e.target.value })} /></label>
            {q.optionsHi.map((option, optionIndex) => <label key={optionIndex} className="block">Option {String.fromCharCode(65 + optionIndex)} (Hindi)<input className="field mt-1" value={option} onChange={(e) => {
              const optionsHi = [...q.optionsHi] as ExtractedQuestion['optionsHi']
              optionsHi[optionIndex] = e.target.value
              update(index, { optionsHi })
            }} /></label>)}
            <label className="block">Explanation (Hindi, optional)<textarea className="field mt-1" value={q.explanationHi} onChange={(e) => update(index, { explanationHi: e.target.value })} /></label>
          </div>
        </details>
        {error ? <p role="alert" className="text-[12px] text-negative">{error}</p> : null}
      </article>
    })}
    {questions.length > pageSize ? <div className="flex items-center justify-between gap-2 text-[12px]">
      <button className="btn btn-secondary btn-sm" type="button" disabled={disabled || currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <span>Page {currentPage + 1} of {Math.ceil(questions.length / pageSize)} · {questions.length} questions</span>
      <button className="btn btn-secondary btn-sm" type="button" disabled={disabled || (currentPage + 1) * pageSize >= questions.length} onClick={() => setPage(currentPage + 1)}>Next</button>
    </div> : null}
  </fieldset>
}
