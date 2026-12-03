import type { ReactNode } from 'react'
import { LearnerActivityContext, useComputeLearnerActivity } from './attempt'

export function LearnerActivityProvider({ children }: { children: ReactNode }) {
  const value = useComputeLearnerActivity()
  return (
    <LearnerActivityContext.Provider value={value}>
      {children}
    </LearnerActivityContext.Provider>
  )
}
