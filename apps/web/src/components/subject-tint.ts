import type { Subject } from '../data/subjects'

export type SubjectTint = Subject['tint']

const TINT_PALETTE: readonly SubjectTint[] = ['violet', 'teal', 'amber', 'plum', 'rose']

const TINT_ALIASES: Record<string, SubjectTint> = {
  violet: 'violet',
  purple: 'plum',
  plum: 'plum',
  indigo: 'violet',
  blue: 'violet',
  brand: 'violet',
  teal: 'teal',
  green: 'teal',
  emerald: 'teal',
  cyan: 'teal',
  mint: 'teal',
  amber: 'amber',
  yellow: 'amber',
  orange: 'amber',
  gold: 'amber',
  rose: 'rose',
  pink: 'rose',
  red: 'rose',
  crimson: 'rose',
  coral: 'rose',
}

export function resolveSubjectTint(tint?: string | null, fallbackSeed?: string): SubjectTint {
  const normalized = typeof tint === 'string' ? tint.trim().toLowerCase() : ''
  if (normalized && normalized in TINT_ALIASES) {
    return TINT_ALIASES[normalized]
  }
  if (fallbackSeed) {
    let hash = 0
    for (let i = 0; i < fallbackSeed.length; i += 1) {
      hash = (hash * 31 + fallbackSeed.charCodeAt(i)) >>> 0
    }
    return TINT_PALETTE[hash % TINT_PALETTE.length]
  }
  return 'violet'
}

export const tintTile: Record<SubjectTint, string> = {
  violet: 'bg-brand-soft text-brand-ink',
  plum: 'bg-[#f0e9f7] text-[#5f4789] dark:bg-[#241d33] dark:text-[#c9b6e4]',
  teal: 'bg-[#e4f4f0] text-[#0d6a56] dark:bg-[#0f241f] dark:text-[#82d4bd]',
  amber: 'bg-[#faf0da] text-[#8a5a12] dark:bg-[#261e11] dark:text-[#e3bd76]',
  rose: 'bg-[#fcebed] text-[#9a3450] dark:bg-[#28151b] dark:text-[#f0a6b6]',
}

export const tintDot: Record<SubjectTint, string> = {
  violet: 'bg-brand',
  plum: 'bg-[#7b5da6] dark:bg-[#b9a2df]',
  teal: 'bg-[#158772] dark:bg-[#6ac7b0]',
  amber: 'bg-[#bb8226] dark:bg-[#dcb268]',
  rose: 'bg-[#b04762] dark:bg-[#e291a4]',
}

export function getTintTile(tint?: string | null, fallbackSeed?: string): string {
  return tintTile[resolveSubjectTint(tint, fallbackSeed)]
}

export function getTintDot(tint?: string | null, fallbackSeed?: string): string {
  return tintDot[resolveSubjectTint(tint, fallbackSeed)]
}
