import { useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BookOpen } from 'lucide-react'
import {
  normalizeSolutionTab,
  SolutionsView,
  type SolutionItem,
  type SolutionTab,
} from '../../components/SolutionsView'
import { ButtonLink, EmptyState } from '../../components/ui'
import { loadResult, scoreSnapshot, useLearnerActivity } from '../../lib/attempt'
import { useCatalog } from '../../lib/catalog'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'

export function MockSolutions() {
  const { mockId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { lang } = useLang()
  const { getMock, questionById } = useCatalog()
  const activity = useLearnerActivity()

  const paper = mockId ? getMock(mockId) : undefined
  const snapshot = paper
    ? (loadResult(paper.id) ??
      activity.mockResults.find((item) => item.paper.id === paper.id)?.snapshot ??
      null)
    : null

  usePageTitle(
    paper
      ? `${paper.title} · ${lang === 'hi' ? 'समाधान' : 'Solutions'}`
      : lang === 'hi'
        ? 'समाधान'
        : 'Solutions',
  )

  const items = useMemo<SolutionItem[]>(() => {
    if (!paper || !snapshot) return []
    const markedSet = new Set(snapshot.marked ?? [])
    const out: SolutionItem[] = []
    let num = 1
    for (const sec of paper.sections) {
      for (const qid of sec.questionIds ?? []) {
        const q = questionById(qid)
        if (!q) continue
        out.push({
          number: num,
          question: q,
          sectionName: sec.name,
          userPick: snapshot.answers[qid],
          marked: markedSet.has(qid),
        })
        num += 1
      }
    }
    return out
  }, [paper, snapshot, questionById])

  if (!paper || !snapshot) {
    return (
      <EmptyState
        icon={<BookOpen size={20} />}
        title={lang === 'hi' ? 'समाधान उपलब्ध नहीं हैं' : 'Solutions not available yet'}
        body={
          lang === 'hi'
            ? 'इस मॉक टेस्ट के समाधान देखने के लिए पहले इसे सबमिट करें।'
            : 'Complete and submit this mock test first to review all questions and solutions.'
        }
        action={
          <ButtonLink to={paper ? `/app/mocks/${paper.id}/instructions` : '/app/mocks'}>
            {lang === 'hi' ? 'मॉक टेस्ट पर जाएँ' : 'Go to mock tests'}
          </ButtonLink>
        }
      />
    )
  }

  const scored = scoreSnapshot(paper, snapshot, questionById)
  const hasMarked = items.some((i) => i.marked)
  const activeTab = normalizeSolutionTab(searchParams.get('tab'), hasMarked)

  function handleTabChange(next: SolutionTab) {
    setSearchParams({ tab: next }, { replace: true })
  }

  return (
    <SolutionsView
      title={paper.title}
      subtitle={
        lang === 'hi'
          ? `स्कोर ${scored.score}/${scored.maxScore} · सटीकता ${scored.accuracy}% · ${scored.correct} सही, ${scored.wrong} गलत, ${scored.unattempted} छोड़े गए`
          : `Score ${scored.score}/${scored.maxScore} · ${scored.accuracy}% accuracy · ${scored.correct} correct, ${scored.wrong} incorrect, ${scored.unattempted} unattempted`
      }
      items={items}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      onBack={() => navigate(`/app/mocks/${paper.id}/result`)}
      backLabel={lang === 'hi' ? 'परिणाम सारांश पर वापस जाएँ' : 'Back to result summary'}
      marking={{
        right: paper.sections[0]?.marksPerQuestion ?? 2,
        wrong: paper.sections[0]?.negativeMarksPerQuestion ?? 0.5,
      }}
    />
  )
}
