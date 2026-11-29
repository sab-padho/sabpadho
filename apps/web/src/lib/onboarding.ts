import { useEffect, useState } from 'react'

const SETUP_PREFIX = 'sabpadho-prep-setup-v1'
const SETUP_EVENT = 'sabpadho-prep-setup-changed'

function getSetupKey(username?: string | null): string {
  const clean = username?.trim().toLowerCase()
  return clean ? `${SETUP_PREFIX}:${clean}` : SETUP_PREFIX
}

export function isPrepSetupComplete(username?: string | null): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(localStorage.getItem(getSetupKey(username)))
  } catch {
    return false
  }
}

export function markPrepSetupComplete(
  username: string | null | undefined,
  payload: {
    exam: string
    stage: string
    dailyTime: string
    studyLang: string
  },
) {
  try {
    localStorage.setItem(
      getSetupKey(username),
      JSON.stringify({
        ...payload,
        completedAt: new Date().toISOString(),
      }),
    )
    window.dispatchEvent(new Event(SETUP_EVENT))
  } catch {
    /* ignore storage errors */
  }
}

export function usePrepSetupComplete(username?: string | null): boolean {
  const [done, setDone] = useState<boolean>(() => isPrepSetupComplete(username))

  useEffect(() => {
    const sync = () => setDone(isPrepSetupComplete(username))
    sync()
    window.addEventListener(SETUP_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SETUP_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [username])

  return done
}
