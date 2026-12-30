export const CATEGORIES = [
  'Workshop',
  'Hackathon',
  'Internship',
  'Seminar',
  'Competition',
  'Online Course',
  'Certification',
  'Other',
] as const

export const SKILL_CATEGORIES = [
  'Programming',
  'Frontend',
  'Backend',
  'Data & AI',
  'Cybersecurity',
  'Cloud & DevOps',
  'Professional',
  'General',
] as const

// 3 brand colours + neutrals only.
const CATEGORY_STYLES: Record<string, string> = {
  Workshop: 'bg-accent-50 text-accent-700 ring-1 ring-accent-200',
  Hackathon: 'bg-navy-900/5 text-navy-900 ring-1 ring-navy-900/15',
  Internship: 'bg-brand-50 text-brand-800 ring-1 ring-brand-200',
  Seminar: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  Competition: 'bg-accent-100 text-accent-700 ring-1 ring-accent-300',
  'Online Course': 'bg-brand-100 text-brand-800 ring-1 ring-brand-200',
  Certification: 'bg-navy-900/5 text-navy-800 ring-1 ring-navy-900/15',
  Other: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
}

export function categoryStyle(category: string): string {
  return CATEGORY_STYLES[category] ?? CATEGORY_STYLES.Other
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'No date'
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatMonthYear(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short' })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'P'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function verificationLabel(status: string): string {
  if (status === 'student_confirmed') return 'Student confirmed'
  if (status === 'issuer_verified') return 'Issuer verified'
  return 'Needs review'
}

export function verificationStyle(status: string): string {
  if (status === 'student_confirmed' || status === 'issuer_verified') return 'bg-brand-50 text-brand-800 ring-1 ring-brand-200'
  return 'bg-accent-50 text-accent-700 ring-1 ring-accent-200'
}

export function extractionInfo(status: string): { label: string; style: string } {
  switch (status) {
    case 'completed':
      return { label: 'AI extracted', style: 'bg-brand-50 text-brand-800 ring-1 ring-brand-200' }
    case 'processing':
      return { label: 'Processing', style: 'bg-accent-50 text-accent-700 ring-1 ring-accent-200' }
    case 'manual_required':
      return { label: 'Manual review', style: 'bg-accent-50 text-accent-700 ring-1 ring-accent-200' }
    case 'failed':
      return { label: 'Extraction failed', style: 'bg-danger-50 text-danger-700 ring-1 ring-danger-200' }
    default:
      return { label: 'Not processed', style: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200' }
  }
}

export function dataSourceLabel(source: string): string {
  if (source === 'ai_confirmed') return 'AI extracted, reviewed by you'
  if (source === 'ai_extracted') return 'AI extracted, not yet confirmed'
  return 'Entered manually'
}

export function aiStatusLabel(status: string): string {
  if (status === 'completed') return 'Gemini structured extraction'
  if (status === 'unavailable') return 'Gemini not configured — heuristic extraction used'
  if (status === 'failed') return 'Gemini call failed — heuristic extraction used'
  if (status === 'manual_fallback') return 'AI unavailable — extracted locally, please review'
  return status
}

export const ROLE_ICONS: Record<string, string> = {
  'full-stack-developer': 'Layers',
  'frontend-developer': 'Layout',
  'backend-developer': 'Server',
  'data-analyst': 'BarChart3',
  'ai-ml-engineer': 'BrainCircuit',
  'cybersecurity-analyst': 'ShieldCheck',
}

export function todayIso(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10)
}
