import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useScrollToTop } from './lib/hooks'
import { useAuth } from './lib/auth'
import { usePrepSetupComplete } from './lib/onboarding'
import type { ReactNode } from 'react'
import { MarketingLayout } from './components/MarketingLayout'
import { AppShell } from './components/AppShell'
import { AuthModals } from './components/AuthModals'
import { Home } from './pages/Home'
import { SubjectsPage } from './pages/SubjectsPage'
import { SubjectPage } from './pages/SubjectPage'
import { ChapterPrimer } from './pages/ChapterPrimer'
import { PublicMocks } from './pages/PublicMocks'
import { HowItWorks } from './pages/HowItWorks'
import { SignIn } from './pages/SignIn'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { NotFound } from './pages/NotFound'
import { Dashboard } from './pages/app/Dashboard'
import { PracticeSetup } from './pages/app/PracticeSetup'
import { PracticeSession } from './pages/app/PracticeSession'
import { MockList } from './pages/app/MockList'
import { MockInstructions } from './pages/app/MockInstructions'
import { MockAttempt } from './pages/app/MockAttempt'
import { MockResult } from './pages/app/MockResult'
import { MockSolutions } from './pages/app/MockSolutions'
import { Revision } from './pages/app/Revision'
import { Shelf } from './pages/app/Shelf'
import { Progress } from './pages/app/Progress'
import { StrengthsWeaknesses } from './pages/app/StrengthsWeaknesses'
import { NotesPage } from './pages/app/NotesPage'
import { SettingsPage } from './pages/app/SettingsPage'
import { ProfilePage } from './pages/app/ProfilePage'
import { Onboarding } from './pages/app/Onboarding'

export function App() {
  useScrollToTop()
  useEffect(() => {
    const reduced = localStorage.getItem('sabpadho-reduced-motion') === 'true'
    document.documentElement.classList.toggle('reduce-motion', reduced)
  }, [])

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <RedirectLoggedInHome>
              <MarketingLayout />
            </RedirectLoggedInHome>
          }
        >
          <Route index element={<Home />} />
        </Route>

        <Route element={<MarketingLayout />}>
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/subjects/:subjectSlug" element={<SubjectPage />} />
          <Route path="/subjects/:subjectSlug/:chapterSlug" element={<ChapterPrimer />} />
          <Route path="/mocks" element={<PublicMocks />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignIn initialMode="signup" />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/terms-of-service" element={<Navigate to="/terms" replace />} />
        </Route>

        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="practice" element={<PracticeSetup />} />
          <Route path="practice/:chapterSlug" element={<PracticeSession />} />
          <Route path="mocks" element={<MockList />} />
          <Route path="mocks/:mockId/instructions" element={<MockInstructions />} />
          <Route path="mocks/:mockId/attempt" element={<MockAttempt />} />
          <Route path="mocks/:mockId/result" element={<MockResult />} />
          <Route path="mocks/:mockId/solutions" element={<MockSolutions />} />
          <Route path="revision" element={<Revision />} />
          <Route path="shelf" element={<Shelf />} />
          <Route path="progress" element={<Progress />} />
          <Route path="strengths" element={<StrengthsWeaknesses />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="onboarding" element={<Onboarding />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
      <AuthModals />
    </>
  )
}

function RedirectLoggedInHome({ children }: { children: ReactNode }) {
  const { user, email, username } = useAuth()
  const setupDone = usePrepSetupComplete(username, email, user?.onboardingCompleted)
  if (email) {
    return <Navigate to={setupDone ? '/app' : '/app/onboarding'} replace />
  }
  return <>{children}</>
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, email, username } = useAuth()
  const setupDone = usePrepSetupComplete(username, email, user?.onboardingCompleted)
  const location = useLocation()
  if (!email) return <Navigate to="/signup" replace state={{ from: location.pathname }} />
  if (!setupDone && location.pathname !== '/app/onboarding') {
    return <Navigate to="/app/onboarding" replace />
  }
  return <>{children}</>
}
