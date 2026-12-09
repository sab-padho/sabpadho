import assert from 'node:assert/strict'
import test from 'node:test'
import { validateQuestionImport } from './questionImport.mjs'

function question(patch = {}) {
  return {
    id: 'Q-IMPORT-1', subjectId: 'math', chapterId: 'arithmetic', prompt: '2 + 2?',
    promptHi: '', optionsEn: ['3', '4', '5', '6'], optionsHi: ['', '', '', ''],
    correct: 1, exams: ['SSC CGL'], difficulty: 'Medium', status: 'Published',
    sourceFilename: 'paper.xlsx', ...patch,
  }
}

test('maps reviewed data to public.questions schema with optional explanation', () => {
  const [row] = validateQuestionImport([question()])
  assert.equal(row.prompt_en, '2 + 2?')
  assert.equal(row.correct_index, 1)
  assert.equal(row.subject_id, 'math')
  assert.equal(row.chapter_id, 'arithmetic')
  assert.deepEqual(row.exams, ['SSC CGL'])
  assert.deepEqual(row.options_hi, [])
  assert.equal(row.question_type, 'MCQ')
  assert.equal(row.explanation_en, '')
  assert.equal(row.source_file, 'paper.xlsx')
})

test('server rejects invalid batches before any writes', () => {
  for (const invalid of [null, [], Array.from({ length: 501 }, (_, i) => question({ id: String(i) }))]) {
    assert.throws(() => validateQuestionImport(invalid), /1 and 500/)
  }
  assert.equal(validateQuestionImport(Array.from({ length: 500 }, (_, i) => question({ id: String(i) }))).length, 500)
  assert.throws(() => validateQuestionImport([question(), question()]), /unique question ID/)
  for (const patch of [
    { prompt: '' }, { optionsEn: ['a', 'b', 'c'] }, { optionsEn: ['a', 'b', 'c', ''] },
    { correct: -1 }, { correct: 4 }, { correct: 0.5 }, { exams: [] },
    { subjectId: '' }, { chapterId: '' }, { difficulty: 'Unknown' }, { status: 'Public' },
    { promptHi: 'प्रश्न' },
  ]) assert.throws(() => validateQuestionImport([question(patch)]), /Question 1:/)
})

test('preserves complete Hindi content and optional explanations', () => {
  const [row] = validateQuestionImport([question({ promptHi: 'दो और दो?', optionsHi: ['तीन', 'चार', 'पाँच', 'छह'], explanationEn: ' Sum is 4. ', explanationHi: 'चार' })])
  assert.equal(row.prompt_hi, 'दो और दो?')
  assert.equal(row.options_hi[1], 'चार')
  assert.equal(row.explanation_en, 'Sum is 4.')
})

test('persists only the validated batch with one transactional question-table insert', async () => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY }
  const originalFetch = globalThis.fetch
  process.env.SUPABASE_URL = 'https://supabase.invalid'
  process.env.SUPABASE_SECRET_KEY = 'test-only-key'
  try {
    const { insertImportedQuestions } = await import(`./stateStore.mjs?question-import-test=${Date.now()}`)
    const rows = validateQuestionImport([question()])
    const requests = []
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options })
      return new Response(null, { status: 201 })
    }
    assert.deepEqual(await insertImportedQuestions(rows), { synced: true, count: 1 })
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, 'https://supabase.invalid/rest/v1/questions')
    assert.equal(requests[0].options.method, 'POST')
    assert.deepEqual(JSON.parse(requests[0].options.body), rows)
    globalThis.fetch = async () => new Response('foreign key violation', { status: 409 })
    await assert.rejects(insertImportedQuestions(rows), /foreign key violation/)
  } finally {
    globalThis.fetch = originalFetch
    for (const [name, value] of [['SUPABASE_URL', previous.url], ['SUPABASE_SECRET_KEY', previous.key]]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})

test('server taxonomy only includes existing subject/chapter pairs for the selected exam', async () => {
  const { examClassificationCurriculum, validateExamQuestionAssignments } = await import('./questionImport.mjs')
  const subjects = [
    { id: 'math', name_en: 'Math', exams: ['SSC CGL'], status: 'Published' },
    { id: 'english', name_en: 'English', exams: ['SSC CGL'], status: 'Draft' },
    { id: 'other', exams: ['Banking'] },
  ]
  const chapters = [
    { id: 'arithmetic', subject_id: 'math', exams: ['SSC CGL'], title_en: 'Arithmetic' },
    { id: 'grammar', subject_id: 'english', exams: ['SSC CGL'], title_en: 'Grammar' },
    { id: 'other-exam', subject_id: 'math', exams: ['Banking'] },
    { id: 'old', subject_id: 'math', exams: ['SSC CGL'], status: 'Archived' },
  ]
  const curriculum = examClassificationCurriculum(subjects, chapters, 'SSC CGL')
  assert.deepEqual(curriculum[0].chapters, [{ id: 'arithmetic', title: 'Arithmetic' }])
  const rows = validateQuestionImport([question()])
  assert.doesNotThrow(() => validateExamQuestionAssignments(rows, curriculum, 'SSC CGL'))
  assert.throws(() => validateExamQuestionAssignments([{ ...rows[0], chapter_id: 'grammar' }], curriculum, 'SSC CGL'), /subject\/chapter/)
  assert.throws(() => validateExamQuestionAssignments([{ ...rows[0], chapter_id: 'invented' }], curriculum, 'SSC CGL'), /subject\/chapter/)
  assert.throws(() => validateExamQuestionAssignments([{ ...rows[0], exams: ['SSC CGL', 'Banking'] }], curriculum, 'SSC CGL'), /exam must match/)
})

test('AI classification rejects invented, mismatched, duplicate and missing assignments', async () => {
  const { normalizeClassificationAssignments } = await import('./questionImport.mjs')
  const curriculum = [{ id: 'math', chapters: [{ id: 'arithmetic' }] }, { id: 'english', chapters: [{ id: 'grammar' }] }]
  const result = normalizeClassificationAssignments([
    { index: 0, subjectId: 'math', chapterId: 'arithmetic' },
    { index: 1, subjectId: 'math', chapterId: 'grammar' },
    { index: 2, subjectId: 'invented', chapterId: 'arithmetic' },
    { index: 3, subjectId: 'math', chapterId: 'arithmetic' },
    { index: 3, subjectId: 'english', chapterId: 'grammar' },
    { index: 99, subjectId: 'math', chapterId: 'arithmetic' },
  ], 5, curriculum)
  assert.deepEqual(result[0], { index: 0, subjectId: 'math', chapterId: 'arithmetic' })
  assert.ok(result.slice(1).every((row) => row.subjectId === '' && row.chapterId === ''))
})

test('classification uses server-only AI credentials and structured reference data without writing questions', async () => {
  const { classifyExamQuestions } = await import('./questionImport.mjs')
  let captured
  const config = {
    questions: [{ prompt: '2+2?', options: ['1', '2', '3', '4'] }],
    curriculum: [{ id: 'math', chapters: [{ id: 'arithmetic', title: 'Arithmetic' }] }],
    examId: 'SSC CGL', apiKey: 'test-only-key', model: 'test-model',
    request: async (url, options) => {
      captured = { url, options }
      return Response.json({ choices: [{ message: { content: JSON.stringify({ assignments: [{ index: 0, subjectId: 'math', chapterId: 'arithmetic' }] }) } }], usage: { total_tokens: 42 } })
    },
  }
  const result = await classifyExamQuestions(config)
  assert.equal(captured.url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(captured.options.headers.Authorization, 'Bearer test-only-key')
  const body = JSON.parse(captured.options.body)
  assert.deepEqual(JSON.parse(body.messages[1].content).curriculum, config.curriculum)
  assert.equal(result.assignments[0].chapterId, 'arithmetic')
  assert.equal(result.usage.totalTokens, 42)
  await assert.rejects(classifyExamQuestions({ ...config, questions: [] }), /1 and 50/)
  await assert.rejects(classifyExamQuestions({ ...config, curriculum: [] }), /no subjects/)
  await assert.rejects(classifyExamQuestions({ ...config, request: async () => Response.json({ choices: [{ finish_reason: 'length' }] }) }), /truncated/)
})

test('classification cannot change a supplied subject and only returns chapters within it', async () => {
  const { classifyExamQuestions } = await import('./questionImport.mjs')
  const curriculum = [{ id: 'math', chapters: [{ id: 'arithmetic' }] }, { id: 'english', chapters: [{ id: 'grammar' }] }]
  let sent
  const config = {
    questions: [{ prompt: 'Question?', subjectId: 'math' }], curriculum, examId: 'SSC CGL', apiKey: 'test', model: 'test',
    request: async (_, options) => {
      sent = JSON.parse(options.body)
      return Response.json({ choices: [{ message: { content: JSON.stringify({ assignments: [{ index: 0, subjectId: 'english', chapterId: 'grammar' }] }) } }] })
    },
  }
  const result = await classifyExamQuestions(config)
  assert.equal(JSON.parse(sent.messages[1].content).questions[0].subjectId, 'math')
  assert.deepEqual(result.assignments, [{ index: 0, subjectId: '', chapterId: '' }])
  await assert.rejects(classifyExamQuestions({ ...config, questions: [{ prompt: 'Question?', subjectId: 'other-exam' }] }), /supplied subject/)
})
