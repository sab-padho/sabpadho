// Validate the entire batch before any database write. Browser validation is only UX.
export function validateQuestionImport(items) {
  if (!Array.isArray(items) || !items.length || items.length > 500) {
    throw new Error('Import between 1 and 500 questions per batch (excluding headers).')
  }
  const ids = new Set()
  const requiredText = (value) => typeof value === 'string' && Boolean(value.trim())
  const fourOptions = (value) => Array.isArray(value) && value.length === 4 && value.every(requiredText)
  return items.map((q, index) => {
    const fail = (message) => { throw new Error(`Question ${index + 1}: ${message}`) }
    if (!q || typeof q !== 'object') fail('Invalid question.')
    if (!requiredText(q.id) || ids.has(q.id)) fail('A unique question ID is required.')
    ids.add(q.id)
    if (!requiredText(q.subjectId) || !requiredText(q.chapterId)) fail('Subject and chapter are required.')
    if (!requiredText(q.prompt)) fail('Question text is required.')
    if (!fourOptions(q.optionsEn)) fail('Exactly four non-empty options are required.')
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) fail('Correct answer must be an index from 0 to 3.')
    if (!Array.isArray(q.exams) || !q.exams.length || !q.exams.every(requiredText)) fail('Select at least one exam.')
    if (!['Easy', 'Medium', 'Hard'].includes(q.difficulty)) fail('Invalid difficulty.')
    if (!['Published', 'Draft', 'Archived'].includes(q.status)) fail('Invalid publication status.')
    const hasHindi = Boolean(q.promptHi?.trim() || (Array.isArray(q.optionsHi) && q.optionsHi.some((option) => option?.trim())))
    if (hasHindi && (!requiredText(q.promptHi) || !fourOptions(q.optionsHi))) fail('Provide the Hindi question and all four Hindi options together.')
    return {
      id: q.id,
      subject_id: q.subjectId,
      chapter_id: q.chapterId,
      exams: q.exams,
      difficulty: q.difficulty,
      question_type: 'MCQ',
      prompt_en: q.prompt.trim(),
      prompt_hi: hasHindi ? q.promptHi.trim() : '',
      options_en: q.optionsEn.map((option) => option.trim()),
      options_hi: hasHindi ? q.optionsHi.map((option) => option.trim()) : [],
      correct_index: q.correct,
      explanation_en: typeof q.explanationEn === 'string' ? q.explanationEn.trim() : '',
      explanation_hi: typeof q.explanationHi === 'string' ? q.explanationHi.trim() : '',
      status: q.status,
      source_file: typeof q.sourceFilename === 'string' ? q.sourceFilename : null,
      updated_at: new Date().toISOString(),
    }
  })
}
