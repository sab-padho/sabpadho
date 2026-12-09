import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync, strToU8 } from 'fflate'
import { parseQuestionRows, LEGACY_QUESTION_COLUMNS, QUESTION_COLUMNS, OPTIONAL_QUESTION_COLUMNS, QUESTION_EXCEL_PROMPT, readQuestionWorkbook, questionValidationError } from '../src/questionImport.ts'

const headers = [...LEGACY_QUESTION_COLUMNS]
const row = ['What is 2 + 2?', '3', '4', '5', '6', 'B']
const parse = (values = row) => parseQuestionRows([headers, values])

// Real, minimal OOXML workbook, generated in memory to keep fixtures out of Git.
function workbookFile(rows, sheetCount = 1) {
  const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((values, index) => `<row r="${index + 1}">${values.map((value, col) => `<c r="${String.fromCharCode(65 + col)}${index + 1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${Array.from({ length: sheetCount }, (_, i) => `<sheet name="Questions${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Array.from({ length: sheetCount }, (_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
  }
  for (let i = 1; i <= sheetCount; i++) files[`xl/worksheets/sheet${i}.xml`] = sheet
  return new File([zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])))], 'questions.xlsx')
}

test('maps required columns, letter answer and optional defaults to database-compatible values', () => {
  const [q] = parse()
  assert.equal(q.correct, 1)
  assert.deepEqual(q.optionsEn, ['3', '4', '5', '6'])
  assert.equal(q.explanationEn, '')
  assert.equal(q.difficulty, 'Medium')
  assert.equal(q.promptHi, '')
  assert.equal(questionValidationError(q), null)
})

test('all answer letters map to zero-based indices and tolerate case/whitespace', () => {
  for (const [index, answer] of [' a ', 'b', 'C', 'D'].entries()) assert.equal(parse([...row.slice(0, 5), answer])[0].correct, index)
})

test('accepts 500 rows excluding the header and ignores truly empty rows', () => {
  assert.equal(parseQuestionRows([headers, ...Array.from({ length: 500 }, () => row), ['', '']]).length, 500)
  assert.throws(() => parseQuestionRows([headers, ...Array.from({ length: 501 }, () => row)]), /at most 500/)
})

test('rejects missing and duplicate headers and header-only worksheets', () => {
  assert.throws(() => parseQuestionRows([headers.slice(1), row]), /Missing required columns: question/)
  assert.throws(() => parseQuestionRows([[...headers, 'question'], row]), /Duplicate/)
  assert.throws(() => parseQuestionRows([headers]), /no questions/)
})

test('rejects incomplete questions/options and ambiguous answers without partial acceptance', () => {
  for (const column of [0, 1, 2, 3, 4, 5]) {
    const bad = [...row]; bad[column] = ''
    assert.throws(() => parseQuestionRows([headers, row, bad]), /Row 3:/)
  }
  for (const answer of ['0', '1', '4', 'E', 'Option B', '4.0']) assert.throws(() => parse([...row.slice(0, 5), answer]), /correct answer/)
})

test('allows optional explanation, Unicode and complete Hindi translations', () => {
  const optionalHeaders = [...headers, 'explanation', 'difficulty', 'question_hi', 'option_a_hi', 'option_b_hi', 'option_c_hi', 'option_d_hi', 'explanation_hi']
  const [q] = parseQuestionRows([optionalHeaders, [...row, 'Because 2+2=4', 'Easy', 'दो और दो?', 'तीन', 'चार', 'पाँच', 'छह', 'योग चार है।']])
  assert.equal(q.explanationEn, 'Because 2+2=4')
  assert.equal(q.optionsHi[1], 'चार')
  assert.equal(q.difficulty, 'Easy')
  assert.throws(() => parseQuestionRows([optionalHeaders, [...row, '', '', 'दो और दो?']]), /Hindi/)
  assert.throws(() => parseQuestionRows([[...headers, 'difficulty'], [...row, 'Impossible']]), /Difficulty/)
})

test('revalidates edited previews and never accepts a missing or fractional answer', () => {
  const [q] = parse()
  assert.match(questionValidationError({ ...q, correct: -1 }), /correct answer/)
  assert.match(questionValidationError({ ...q, correct: 1.5 }), /correct answer/)
  assert.match(questionValidationError({ ...q, optionsEn: ['', '4', '5', '6'] }), /four options/)
})

test('AI prompt uses the exact accepted columns and limits', () => {
  for (const column of [...QUESTION_COLUMNS, ...OPTIONAL_QUESTION_COLUMNS]) assert.ok(QUESTION_EXCEL_PROMPT.includes(column))
  assert.match(QUESTION_EXCEL_PROMPT, /500/)
  assert.match(QUESTION_EXCEL_PROMPT, /0, 1, 2, or 3/)
})

test('reads a real .xlsx workbook into the editable preview model', async () => {
  const [q] = await readQuestionWorkbook(workbookFile([headers, row]))
  assert.equal(q.promptEn, row[0])
  assert.equal(q.correct, 1)
})

test('real Excel workbook enforces 500-row boundary and rejects multiple populated sheets', async () => {
  assert.equal((await readQuestionWorkbook(workbookFile([headers, ...Array.from({ length: 500 }, () => row)]))).length, 500)
  await assert.rejects(readQuestionWorkbook(workbookFile([headers, ...Array.from({ length: 501 }, () => row)])), /at most 500/)
  await assert.rejects(readQuestionWorkbook(workbookFile([headers, row], 2)), /one non-empty worksheet/)
})

test('rejects wrong extensions, corrupt Excel files and oversized workbooks', async () => {
  await assert.rejects(readQuestionWorkbook(new File(['data'], 'questions.csv')), /xlsx/)
  await assert.rejects(readQuestionWorkbook(new File(['broken zip'], 'questions.xlsx')), /valid, unencrypted/)
  await assert.rejects(readQuestionWorkbook(new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'questions.xlsx')), /20 MB/)
})

test('schema-format JSON options preserve commas, quotes, backslashes and Unicode', () => {
  const options = ['wrack, rack', 'rack, rack', 'rack, "wrack"', 'पथ \\ wrack, wrack']
  const [q] = parseQuestionRows([[...QUESTION_COLUMNS], ['Choose the correct pair.', JSON.stringify(options), '0']])
  assert.deepEqual(q.optionsEn, options)
  assert.equal(q.correct, 0)
  assert.equal(q.explanationEn, '')
  assert.equal(questionValidationError(q), null)
})

test('schema-format validates JSON arrays and zero-based answer indices strictly', () => {
  const schemaHeaders = [...QUESTION_COLUMNS]
  const options = JSON.stringify(['a', 'b', 'c', 'd'])
  for (const value of ['a,b,c,d', '{"a":"a"}', '["a","b","c"]', '["a","b","c",4]', '["a","b","c",""]', JSON.stringify(options)]) {
    assert.throws(() => parseQuestionRows([schemaHeaders, ['Question?', value, '0']]), /Row 2: options_en/)
  }
  for (const value of ['A', '4', '-1', '1.5', '', '1e0']) {
    assert.throws(() => parseQuestionRows([schemaHeaders, ['Question?', options, value]]), /Row 2:.*correct answer/)
  }
  for (let index = 0; index <= 3; index++) {
    assert.equal(parseQuestionRows([schemaHeaders, ['Question?', options, String(index)]])[0].correct, index)
  }
})

test('schema-format supports optional Hindi JSON arrays and explanations', () => {
  const schemaHeaders = [...QUESTION_COLUMNS, ...OPTIONAL_QUESTION_COLUMNS]
  const options = JSON.stringify(['a', 'b', 'c', 'd'])
  const hindiOptions = ['एक, दो', 'तीन', 'चार', 'पाँच']
  const [q] = parseQuestionRows([schemaHeaders, ['Question?', options, '2', '', '', 'प्रश्न?', JSON.stringify(hindiOptions), 'हल']])
  assert.deepEqual(q.optionsHi, hindiOptions)
  assert.equal(q.explanationHi, 'हल')
  assert.equal(q.correct, 2)
  assert.equal(parseQuestionRows([schemaHeaders, ['Question?', options, '0', '', '', '', '[]']])[0].promptHi, '')
  assert.throws(() => parseQuestionRows([schemaHeaders, ['Question?', options, '0', '', '', 'प्रश्न?', '[]']]), /Hindi/)
})

test('real schema-format XLSX maps directly to JSONB arrays in the database payload', async () => {
  const { validateQuestionImport } = await import('../../../packages/shared/server/questionImport.mjs')
  const options = ['wrack, rack', 'rack, rack', 'rack, wrack', 'wrack, wrack']
  const [q] = await readQuestionWorkbook(workbookFile([[...QUESTION_COLUMNS], ['Choose the pair.', JSON.stringify(options), '3']]))
  const [payload] = validateQuestionImport([{
    id: 'Q-SCHEMA-1', subjectId: 'english', chapterId: 'vocabulary',
    prompt: q.promptEn, promptHi: q.promptHi, optionsEn: q.optionsEn, optionsHi: q.optionsHi,
    correct: q.correct, explanationEn: q.explanationEn, explanationHi: q.explanationHi,
    exams: ['SSC CGL'], difficulty: q.difficulty, status: 'Published',
  }])
  assert.deepEqual(payload.options_en, options)
  assert.equal(typeof payload.options_en, 'object')
  assert.equal(payload.correct_index, 3)
  assert.equal(payload.question_type, 'MCQ')
})

test('schema-format enforces required columns and the same 500-row limit', () => {
  const schemaRow = ['Question?', '["a","b","c","d"]', '0']
  assert.equal(parseQuestionRows([[...QUESTION_COLUMNS], ...Array.from({ length: 500 }, () => schemaRow)]).length, 500)
  assert.throws(() => parseQuestionRows([[...QUESTION_COLUMNS], ...Array.from({ length: 501 }, () => schemaRow)]), /at most 500/)
  assert.throws(() => parseQuestionRows([['prompt_en', 'options_en'], schemaRow]), /Missing required columns: correct_index/)
  assert.throws(() => parseQuestionRows([[...QUESTION_COLUMNS, ...LEGACY_QUESTION_COLUMNS], schemaRow]), /Do not mix/)
})

test('exam-level AI prompt permits mixed curriculum with optional supplied categories', async () => {
  const { EXAM_QUESTION_EXCEL_PROMPT } = await import('../src/questionImport.ts')
  assert.match(EXAM_QUESTION_EXCEL_PROMPT, /multiple subjects and chapters from that ONE exam/)
  assert.match(EXAM_QUESTION_EXCEL_PROMPT, /optional subject_id and chapter_id columns/)
  assert.ok(!EXAM_QUESTION_EXCEL_PROMPT.includes('limited to a single subject and chapter'))
})

test('exam curriculum and review validation exclude other exams, archived entries and mismatched chapters', async () => {
  const { curriculumForExam, questionAssignmentError } = await import('../src/questionClassification.ts')
  const subjects = [
    { id: 'math', status: 'Published', exams: ['SSC CGL'], chapters: [
      { id: 'arithmetic', status: 'Published', exams: ['SSC CGL'] },
      { id: 'archived', status: 'Archived', exams: ['SSC CGL'] },
      { id: 'banking', status: 'Published', exams: ['Banking'] },
    ] },
    { id: 'english', status: 'Published', exams: ['SSC CGL'], chapters: [{ id: 'grammar', status: 'Published', exams: ['SSC CGL'] }] },
    { id: 'other', status: 'Published', exams: ['Banking'], chapters: [{ id: 'other-c', exams: ['Banking'] }] },
    { id: 'old', status: 'Archived', exams: ['SSC CGL'], chapters: [{ id: 'old-c', exams: ['SSC CGL'] }] },
  ]
  assert.deepEqual(curriculumForExam(subjects, ''), [])
  const curriculum = curriculumForExam(subjects, 'SSC CGL')
  assert.deepEqual(curriculum.map((s) => s.id), ['math', 'english'])
  assert.deepEqual(curriculum[0].chapters.map((c) => c.id), ['arithmetic'])
  assert.equal(questionAssignmentError({ subjectId: 'math', chapterId: 'arithmetic' }, curriculum), null)
  assert.match(questionAssignmentError({}, curriculum), /Select a subject/)
  assert.match(questionAssignmentError({ subjectId: 'math', chapterId: 'grammar' }, curriculum), /belonging/)
})

test('exam classification batches all 500 questions without modifying content or calling the import endpoint', async () => {
  const { classifyQuestionsForExam } = await import('../src/questionClassification.ts')
  const input = Array.from({ length: 500 }, (_, index) => ({ ...parse()[0], promptEn: `Question ${index}?` }))
  const original = structuredClone(input)
  const originalFetch = globalThis.fetch
  const calls = []
  const progress = []
  let usageCount = 0
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push({ url, body })
    return Response.json({ assignments: body.questions.map((_, index) => ({ index, subjectId: 'math', chapterId: 'arithmetic' })), usage: { totalTokens: 50 }, model: 'test-model' })
  }
  try {
    const result = await classifyQuestionsForExam({ questions: input, subjects: [{ id: 'math', chapters: [{ id: 'arithmetic' }] }], examId: 'SSC CGL', token: 'test-token', onProgress: (done) => progress.push(done), onUsage: async () => { usageCount++ } })
    assert.equal(calls.length, 10)
    assert.ok(calls.every((call) => call.url === '/api/admin/questions/classify' && call.body.questions.length === 50 && call.body.examId === 'SSC CGL'))
    assert.equal(progress.at(-1), 500)
    assert.equal(usageCount, 10)
    assert.equal(result.questions.length, 500)
    assert.equal(result.warning, '')
    result.questions.forEach(({ subjectId, chapterId, ...content }, index) => {
      assert.equal(subjectId, 'math')
      assert.equal(chapterId, 'arithmetic')
      assert.deepEqual(content, original[index])
    })
    assert.deepEqual(input, original)
  } finally { globalThis.fetch = originalFetch }
})

test('classification failure retains every question for manual assignment and does not retry paid requests', async () => {
  const { classifyQuestionsForExam } = await import('../src/questionClassification.ts')
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; return Response.json({ error: 'AI unavailable' }, { status: 503 }) }
  try {
    const questions = Array.from({ length: 100 }, () => parse()[0])
    const result = await classifyQuestionsForExam({ questions, subjects: [{ id: 'math', chapters: [{ id: 'arithmetic' }] }], examId: 'SSC CGL', token: 'test' })
    assert.equal(calls, 1)
    assert.equal(result.questions.length, 100)
    assert.ok(result.questions.every((q) => q.subjectId === '' && q.chapterId === ''))
    assert.match(result.warning, /AI unavailable/)
    assert.match(result.warning, /manually/)
  } finally { globalThis.fetch = originalFetch }
})

test('Excel reads optional subject/chapter IDs and names in both supported formats', async () => {
  const options = '["a","b","c","d"]'
  const [q] = await readQuestionWorkbook(workbookFile([[...QUESTION_COLUMNS, 'subject_id', 'chapter_id'], ['Q?', options, '0', 'math', 'arithmetic']]))
  assert.equal(q.subjectId, 'math')
  assert.equal(q.chapterId, 'arithmetic')
  const [legacy] = parseQuestionRows([[...headers, 'subject', 'chapter'], [...row, 'Math', 'Arithmetic']])
  assert.equal(legacy.subjectName, 'Math')
  assert.equal(legacy.chapterTitle, 'Arithmetic')
  const [aliases] = parseQuestionRows([[...QUESTION_COLUMNS, 'subject_name', 'chapter_name'], ['Q?', options, '0', 'Math', 'Arithmetic']])
  assert.equal(aliases.subjectName, 'Math')
  assert.equal(aliases.chapterTitle, 'Arithmetic')
})

const assignmentSubjects = [
  { id: 'math', name: 'Mathematics', chapters: [{ id: 'arithmetic', title: 'Arithmetic' }, { id: 'shared-math', title: 'Common' }] },
  { id: 'english', name: 'English', chapters: [{ id: 'grammar', title: 'Grammar' }, { id: 'shared-english', title: 'Common' }] },
]

test('resolves known categories without AI, infers chapter parent, and leaves only missing categories pending', async () => {
  const { resolveQuestionAssignments } = await import('../src/questionClassification.ts')
  const questions = [
    { ...parse()[0], subjectId: 'math', chapterId: 'arithmetic' },
    { ...parse()[0], chapterId: 'grammar' },
    { ...parse()[0], subjectName: ' mathematics ', chapterTitle: ' arithmetic ' },
    { ...parse()[0], chapterTitle: 'Grammar' },
    { ...parse()[0], subjectId: 'math' },
    parse()[0],
  ]
  const original = structuredClone(questions)
  const resolved = resolveQuestionAssignments(questions, assignmentSubjects)
  assert.equal(resolved.warning, '')
  assert.deepEqual(resolved.pendingIndices, [4, 5])
  assert.equal(resolved.questions[1].subjectId, 'english')
  assert.equal(resolved.questions[2].chapterId, 'arithmetic')
  assert.equal(resolved.questions[3].chapterId, 'grammar')
  assert.deepEqual(questions, original)
})

test('does not overwrite invalid, mismatched, cross-exam or ambiguous supplied categories with AI', async () => {
  const { resolveQuestionAssignments } = await import('../src/questionClassification.ts')
  const resolved = resolveQuestionAssignments([
    { ...parse()[0], subjectId: 'other-exam' },
    { ...parse()[0], chapterTitle: 'Common' },
    { ...parse()[0], subjectId: 'math', chapterId: 'grammar' },
    { ...parse()[0], chapterId: 'unknown-chapter' },
  ], assignmentSubjects)
  assert.deepEqual(resolved.pendingIndices, [])
  assert.equal(resolved.questions[0].subjectId, 'other-exam')
  assert.equal(resolved.questions[2].chapterId, 'grammar')
  assert.match(resolved.warning, /ambiguous/)
  assert.match(resolved.warning, /Review it manually/)
})

test('fully categorized Excel requires no AI calls or key and records no AI usage', async () => {
  const { classifyQuestionsForExam } = await import('../src/questionClassification.ts')
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; throw new Error('No network should be used') }
  try {
    const result = await classifyQuestionsForExam({
      questions: [{ ...parse()[0], subjectId: 'math', chapterId: 'arithmetic' }, { ...parse()[0], chapterTitle: 'Grammar' }],
      subjects: assignmentSubjects, examId: 'SSC CGL', token: 'test', allowAI: false,
      onUsage: async () => { throw new Error('No AI usage should be recorded') },
    })
    assert.equal(calls, 0)
    assert.equal(result.warning, '')
    assert.equal(result.questions[1].subjectId, 'english')
  } finally { globalThis.fetch = originalFetch }
})

test('only missing rows reach AI, existing subjects are locked, and mixed output order is preserved', async () => {
  const { classifyQuestionsForExam } = await import('../src/questionClassification.ts')
  const originalFetch = globalThis.fetch
  let sent
  const progress = []
  globalThis.fetch = async (_, options) => {
    sent = JSON.parse(options.body).questions
    return Response.json({ assignments: [
      { index: 0, subjectId: 'english', chapterId: 'grammar' }, // cannot replace supplied math subject
      { index: 1, subjectId: 'english', chapterId: 'grammar' },
    ] })
  }
  try {
    const result = await classifyQuestionsForExam({
      questions: [
        { ...parse()[0], promptEn: 'Already mapped', subjectId: 'math', chapterId: 'arithmetic' },
        { ...parse()[0], promptEn: 'Missing chapter', subjectId: 'math' },
        { ...parse()[0], promptEn: 'Recognized chapter', chapterId: 'grammar' },
        { ...parse()[0], promptEn: 'Missing both' },
      ], subjects: assignmentSubjects, examId: 'SSC CGL', token: 'test', onProgress: (done, total) => progress.push([done, total]),
    })
    assert.deepEqual(sent.map((q) => q.prompt), ['Missing chapter', 'Missing both'])
    assert.equal(sent[0].subjectId, 'math')
    assert.equal(result.questions[0].chapterId, 'arithmetic')
    assert.equal(result.questions[1].subjectId, 'math')
    assert.equal(result.questions[1].chapterId, '')
    assert.equal(result.questions[2].subjectId, 'english')
    assert.equal(result.questions[3].chapterId, 'grammar')
    assert.deepEqual(progress, [[2, 2]])
  } finally { globalThis.fetch = originalFetch }
})

test('missing AI key preserves supplied categories and permits manual completion of missing fields', async () => {
  const { classifyQuestionsForExam } = await import('../src/questionClassification.ts')
  const result = await classifyQuestionsForExam({
    questions: [{ ...parse()[0], subjectId: 'math' }], subjects: assignmentSubjects, examId: 'SSC CGL', token: 'test', allowAI: false,
  })
  assert.equal(result.questions[0].subjectId, 'math')
  assert.match(result.warning, /1 questions have missing assignments/)
})
