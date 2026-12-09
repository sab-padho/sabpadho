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
