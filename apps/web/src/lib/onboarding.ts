import { useEffect, useState } from 'react'

const SETUP_PREFIX = 'sabpadho-prep-setup-v1'
const SETUP_EVENT = 'sabpadho-prep-setup-changed'

function getSetupKey(identifier?: string | null): string {
  const clean = identifier?.trim().toLowerCase()
  return clean ? `${SETUP_PREFIX}:${clean}` : SETUP_PREFIX
}

export function isPrepSetupComplete(
  username?: string | null,
  email?: string | null,
): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (username?.trim() && localStorage.getItem(getSetupKey(username))) {
      return true
    }
    if (email?.trim() && localStorage.getItem(getSetupKey(email))) {
      return true
    }
    if (!username?.trim() && !email?.trim()) {
      return Boolean(localStorage.getItem(SETUP_PREFIX))
    }
    return false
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
  email?: string | null,
) {
  try {
    const serialized = JSON.stringify({
      ...payload,
      completedAt: new Date().toISOString(),
    })
    localStorage.setItem(getSetupKey(username), serialized)
    if (email?.trim()) {
      localStorage.setItem(getSetupKey(email), serialized)
    }
    window.dispatchEvent(new Event(SETUP_EVENT))
  } catch {
    /* ignore storage errors */
  }
}

export function usePrepSetupComplete(
  username?: string | null,
  email?: string | null,
): boolean {
  const [, setRevision] = useState(0)

  useEffect(() => {
    const sync = () => setRevision((r) => r + 1)
    window.addEventListener(SETUP_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SETUP_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return isPrepSetupComplete(username, email)
}
