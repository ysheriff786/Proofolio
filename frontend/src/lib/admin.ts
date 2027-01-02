export const BRAND = {
  navy: '#14213D',
  teal: '#0F9D8A',
  amber: '#F4B942',
}

export function actionLabel(action: string): string {
  if (action === 'user.suspended') return 'Suspended student'
  if (action === 'user.reactivated') return 'Reactivated student'
  return action
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
