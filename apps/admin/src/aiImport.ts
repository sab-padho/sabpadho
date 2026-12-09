import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { ChapterNoteShortcut, Difficulty, ExamTarget, NoteSection } from './data'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
export const MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_DATA_URL_BYTES = 650 * 1024
const MAX_TOTAL_IMAGE_BYTES = 3 * 1024 * 1024

// Remove legacy browser-stored API keys; OpenAI credentials are server-only now.
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem('sabpadho-openai-api-key')
  } catch {
    /* local storage may be disabled */
  }
}

export type ExtractedQuestion = {
  subjectId?: string
  chapterId?: string
  subjectName?: string
  chapterTitle?: string
  promptEn: string
  promptHi: string
  optionsEn: [string, string, string, string]
  optionsHi: [string, string, string, string]
  correct: 0 | 1 | 2 | 3
  explanationEn: string
  explanationHi: string
  difficulty: Difficulty
}

export type ExtractedNotes = {
  titleEn: string
  titleHi: string
  contentEn: string
  contentHi: string
  sections: NoteSection[]
  keyPointsEn: string[]
  keyPointsHi: string[]
  shortcuts: ChapterNoteShortcut[]
  formulas: Array<{ label: string; expr: string }>
}

export type ImportProgress = {
  stage: 'reading' | 'model'
  currentPage: number
  totalPages: number
}

export type ExtractionPayload = {
  questions: ExtractedQuestion[]
  notes?: ExtractedNotes
  model: string
  usage: { promptTokens: number; completionTokens: number; totalTokens: number }
  documentInfo?: { pageCount: number; pagesProcessed: number; truncated: boolean }
}

type PreparedDocument = {
  filename: string
  text: string
  images: string[] // data URLs (image/png or image/jpeg)
  pageCount: number
  pagesProcessed: number
  truncated: boolean
}

function canvasToCompressedDataUrl(source: CanvasImageSource, width: number, height: number, maxDimension: number, maxBytes: number): string {
  let scale = Math.min(1, maxDimension / Math.max(width, height))
  for (let resizeAttempt = 0; resizeAttempt < 8; resizeAttempt += 1) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare the uploaded image.')
    context.drawImage(source, 0, 0, canvas.width, canvas.height)

    for (const quality of [0.82, 0.68, 0.54, 0.4]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (dataUrl.length <= maxBytes) return dataUrl
    }
    scale *= 0.78
  }
  throw new Error('Could not compress the image enough to upload it. Try a smaller image.')
}

async function compressImageFile(file: File): Promise<string> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('Could not open this image. Upload a PNG, JPG, or WEBP image.')
  }
  try {
    return canvasToCompressedDataUrl(bitmap, bitmap.width, bitmap.height, 1536, 2_500 * 1024)
  } finally {
    bitmap.close()
  }
}

async function preparePdf(file: File, onProgress?: (progress: ImportProgress) => void): Promise<PreparedDocument> {
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
  const maxPages = Math.min(pdf.numPages, 50)
  const textChunks: string[] = []
  const renderedImages: string[] = []
  let skippedScannedPages = false

  for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

    if (pageText) {
      textChunks.push(`--- Page ${pageNum} ---\n${pageText}`)
    }

    // If a page has very little selectable text (scanned PDF / math image), render to canvas for Vision
    if (pageText.length < 120) {
      if (renderedImages.length < 2) {
        const viewport = page.getViewport({ scale: 1.25 })
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          await page.render({ canvasContext: ctx, canvas, viewport }).promise
          renderedImages.push(canvasToCompressedDataUrl(canvas, canvas.width, canvas.height, 1024, MAX_IMAGE_DATA_URL_BYTES))
        }
      } else {
        skippedScannedPages = true
      }
    }
    onProgress?.({ stage: 'reading', currentPage: pageNum, totalPages: maxPages })
  }

  const extractedText = textChunks.join('\n\n')
  const maxTextCharacters = 45_000
  return {
    filename: file.name,
    text: extractedText.slice(0, maxTextCharacters),
    images: renderedImages,
    pageCount: pdf.numPages,
    pagesProcessed: maxPages,
    truncated: pdf.numPages > maxPages || extractedText.length > maxTextCharacters || skippedScannedPages,
  }
}

export async function prepareUploadFile(file: File, onProgress?: (progress: ImportProgress) => void): Promise<PreparedDocument> {
  const lower = file.name.toLowerCase()
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf')
  const limit = isPdf ? MAX_PDF_UPLOAD_BYTES : MAX_UPLOAD_BYTES
  if (file.size > limit) {
    throw new Error(`File is larger than the ${limit / (1024 * 1024)} MB upload limit. Choose a smaller ${isPdf ? 'PDF' : 'image'}.`)
  }
  if (isPdf) {
    return preparePdf(file, onProgress)
  }
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
    const dataUrl = await compressImageFile(file)
    if (dataUrl.length > MAX_TOTAL_IMAGE_BYTES) {
      throw new Error('Image could not be prepared within the upload limit. Try a smaller image.')
    }
    return {
      filename: file.name,
      text: '',
      images: [dataUrl],
      pageCount: 1,
      pagesProcessed: 1,
      truncated: false,
    }
  }
  throw new Error('Unsupported file format. Upload a PDF, PNG, JPG, or WEBP file.')
}

function normalizeOptions(raw: unknown): [string, string, string, string] {
  const arr = Array.isArray(raw) ? raw.map((x) => String(x ?? '').trim()) : []
  while (arr.length < 4) {
    arr.push('')
  }
  return [arr[0], arr[1], arr[2], arr[3]]
}

export async function convertFileWithOpenAI(options: {
  file: File
  mode: 'questions' | 'notes' | 'both'
  subjectName: string
  chapterTitle: string
  exams: ExamTarget[]
  token: string
  onProgress?: (progress: ImportProgress) => void
}): Promise<ExtractionPayload> {
  const prepared = await prepareUploadFile(options.file, options.onProgress)
  if (!prepared.text && prepared.images.length === 0) {
    throw new Error('Could not extract readable text or page images from this file.')
  }
  options.onProgress?.({ stage: 'model', currentPage: prepared.pagesProcessed, totalPages: prepared.pageCount })
  const response = await fetch('/api/admin/ai-import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.token}`,
    },
    body: JSON.stringify({
      mode: options.mode,
      subjectName: options.subjectName,
      chapterTitle: options.chapterTitle,
      exams: options.exams,
      filename: prepared.filename,
      text: prepared.text,
      images: prepared.images,
      pageCount: prepared.pageCount,
      pagesProcessed: prepared.pagesProcessed,
      truncated: prepared.truncated,
    }),
  })
  const responsePayload = await response.json().catch(() => ({})) as {
    error?: string
    result?: { questions?: Array<Record<string, unknown>>; notes?: Record<string, unknown>; questionsTruncated?: boolean }
    model?: string
    usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number }
  }
  if (!response.ok) {
    throw new Error(responsePayload.error || `AI import failed (${response.status}).`)
  }
  const parsed = responsePayload.result ?? {}

  const questions: ExtractedQuestion[] = options.mode !== 'notes' && Array.isArray(parsed.questions)
    ? parsed.questions
        .map((q) => {
          const promptEn = String(q.promptEn ?? q.prompt ?? '').trim()
          if (!promptEn) return null
          const promptHi = String(q.promptHi ?? '').trim()
          const optionsEn = normalizeOptions(q.optionsEn)
          const optionsHi = normalizeOptions(q.optionsHi)
          const rawCorrect = q.correct == null ? -1 : Number(q.correct)
          const correct = (
            Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect <= 3 ? rawCorrect : -1
          ) as 0 | 1 | 2 | 3
          const rawDiff = String(q.difficulty ?? 'Medium')
          const difficulty: Difficulty =
            rawDiff === 'Easy' || rawDiff === 'Medium' || rawDiff === 'Hard'
              ? rawDiff
              : 'Medium'
          return {
            promptEn,
            promptHi,
            optionsEn,
            optionsHi,
            correct,
            explanationEn: String(q.explanationEn ?? '').trim(),
            explanationHi:
              String(q.explanationHi ?? '').trim(),
            difficulty,
          }
        })
        .filter((item): item is ExtractedQuestion => Boolean(item))
    : []

  let notes: ExtractedNotes | undefined
  if (parsed.notes && typeof parsed.notes === 'object' && options.mode !== 'questions') {
    const n = parsed.notes
    const titleEn = String(n.titleEn ?? '').trim()
    const contentEn = String(n.contentEn ?? '').trim()
    if (titleEn || contentEn || (Array.isArray(n.sections) && n.sections.length > 0)) {
      const sections: NoteSection[] = Array.isArray(n.sections)
        ? n.sections
            .map((section) => {
              if (!section || typeof section !== 'object') return null
              const item = section as Record<string, unknown>
              const toStrings = (value: unknown) => Array.isArray(value) ? value.map((entry) => String(entry).trim()).filter(Boolean) : []
              const normalized: NoteSection = {
                headingEn: String(item.headingEn ?? '').trim(),
                headingHi: String(item.headingHi ?? item.headingEn ?? '').trim(),
                contentEn: String(item.contentEn ?? '').trim(),
                contentHi: String(item.contentHi ?? item.contentEn ?? '').trim(),
                bulletsEn: toStrings(item.bulletsEn),
                bulletsHi: toStrings(item.bulletsHi),
              }
              return normalized.headingEn || normalized.contentEn ? normalized : null
            })
            .filter((section): section is NoteSection => Boolean(section))
        : []
      notes = {
        titleEn: titleEn || `${options.chapterTitle} — Study Notes`,
        titleHi: String(n.titleHi ?? titleEn ?? options.chapterTitle).trim(),
        contentEn,
        contentHi: String(n.contentHi ?? contentEn).trim(),
        sections,
        keyPointsEn: Array.isArray(n.keyPointsEn)
          ? n.keyPointsEn.map((x) => String(x).trim()).filter(Boolean)
          : [],
        keyPointsHi: Array.isArray(n.keyPointsHi)
          ? n.keyPointsHi.map((x) => String(x).trim()).filter(Boolean)
          : [],
        shortcuts: Array.isArray(n.shortcuts)
          ? n.shortcuts.slice(0, 3).map((shortcut) => {
              if (!shortcut || typeof shortcut !== 'object') return null
              const item = shortcut as Record<string, unknown>
              const titleEn = String(item.titleEn ?? '').trim()
              const tipEn = String(item.tipEn ?? '').trim()
              if (!titleEn || !tipEn) return null
              return {
                titleEn,
                titleHi: String(item.titleHi ?? titleEn).trim(),
                tipEn,
                tipHi: String(item.tipHi ?? tipEn).trim(),
              }
            }).filter((shortcut): shortcut is ChapterNoteShortcut => Boolean(shortcut))
          : [],
        formulas: Array.isArray(n.formulas)
          ? n.formulas
              .map((f) => {
                if (!f || typeof f !== 'object') return null
                const rec = f as Record<string, unknown>
                const label = String(rec.label ?? '').trim()
                const expr = String(rec.expr ?? '').trim()
                return label && expr ? { label, expr } : null
              })
              .filter((f): f is { label: string; expr: string } => Boolean(f))
          : [],
      }
    }
  }

  return {
    questions,
    notes,
    model: String(responsePayload.model || 'gpt-4o-mini'),
    usage: {
      promptTokens: Number(responsePayload.usage?.promptTokens ?? 0),
      completionTokens: Number(responsePayload.usage?.completionTokens ?? 0),
      totalTokens: Number(responsePayload.usage?.totalTokens ?? 0),
    },
    documentInfo: {
      pageCount: prepared.pageCount,
      pagesProcessed: prepared.pagesProcessed,
      truncated: prepared.truncated || parsed.questionsTruncated === true || questions.length >= 50,
    },
  }
}
