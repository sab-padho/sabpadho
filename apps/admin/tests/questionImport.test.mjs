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
