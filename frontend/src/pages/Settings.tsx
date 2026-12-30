import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  HardDrive,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { api, apiUrl, errorMessage } from '../lib/api'
import type { MessageOut } from '../lib/types'
import { formatDate, initials } from '../lib/format'
import { ErrorBanner, PageHeader, PageSkeleton, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'

interface HealthStatus {
  status: string
  database: { connected: boolean; engine: string }
  storage: { backend: string; ready: boolean }
  ai: { gemini_configured: boolean; model: string | null }
  ocr: { tesseract_available: boolean; note: string }
  demo_mode: boolean
  version: string
}

function StatusPill({ ok, okLabel, offLabel }: { ok: boolean; okLabel: string; offLabel: string }) {
  return (
    <span
      className={cx(
        'chip',
        ok ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'bg-accent-50 text-accent-700 ring-1 ring-accent-200',
      )}
    >
      {ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
      {ok ? okLabel : offLabel}
    </span>
  )
}

function HealthRow({
  icon: Icon,
  label,
  detail,
  children,
}: {
  icon: typeof Server
  label: string
  detail?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{label}</p>
          {detail && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{detail}</p>}
        </div>
      </div>
      <div className="shrink-0 pl-11 sm:pl-0">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { user } = useAuth()
  const { push } = useToast()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState('')
  const [pwBusy, setPwBusy] = useState(false)

  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [healthLoading, setHealthLoading] = useState(true)
  const [healthError, setHealthError] = useState('')

  const loadHealth = useCallback(async () => {
    setHealthLoading(true)
    setHealthError('')
    try {
      setHealth(await api.get<HealthStatus>('/api/health'))
    } catch (err) {
      setHealthError(errorMessage(err))
    } finally {
      setHealthLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadHealth()
  }, [loadHealth])

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault()
    setPwError('')
    if (!currentPassword) {
      setPwError('Enter your current password.')
      return
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setPwError('Choose a new password that is different from your current one.')
      return
    }

    setPwBusy(true)
    try {
      const result = await api.post<MessageOut>('/api/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      push(result.message || 'Password updated.', 'success')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPwError(errorMessage(err))
    } finally {
      setPwBusy(false)
    }
  }

  if (!user) return <PageSkeleton />

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your account security and check which Proofolio services are available in this environment."
      />

      {user.is_demo && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-900">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-accent-600" />
          <p>
            <strong className="font-semibold">Demo workspace.</strong> This account uses sample data for demonstration.
            Password changes here only affect this shared demo account and do not affect real accounts.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="card card-pad" aria-labelledby="settings-account-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <UserRound size={18} />
              </span>
              <div>
                <h2 id="settings-account-heading" className="section-title">
                  Account
                </h2>
                <p className="text-xs text-slate-500">Your sign-in identity on Proofolio.</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-sm font-bold text-white">
                {initials(user.full_name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{user.full_name}</p>
                <p className="truncate text-[13px] text-slate-500">{user.email}</p>
              </div>
              {user.is_demo && (
                <span className="chip bg-accent-50 text-accent-700 ring-1 ring-accent-200">Demo</span>
              )}
            </div>

            <dl className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Member since</dt>
                <dd className="font-medium text-slate-800">{formatDate(user.created_at)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Account type</dt>
                <dd className="font-medium text-slate-800">{user.is_demo ? 'Demo workspace (sample data)' : 'Personal workspace'}</dd>
              </div>
            </dl>

            <Link to="/app/profile" className="btn-secondary btn-sm mt-5">
              <UserRound size={14} /> Edit profile details
            </Link>
          </section>

          <section className="card card-pad" aria-labelledby="settings-password-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <KeyRound size={18} />
              </span>
              <div>
                <h2 id="settings-password-heading" className="section-title">
                  Change password
                </h2>
                <p className="text-xs text-slate-500">Use at least 8 characters for your new password.</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
              {pwError && <ErrorBanner message={pwError} />}

              <div>
                <label htmlFor="settings-current-password" className="label">
                  Current password
                </label>
                <input
                  id="settings-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="input"
                />
              </div>

              <div className="field-grid">
                <div>
                  <label htmlFor="settings-new-password" className="label">
                    New password
                  </label>
                  <input
                    id="settings-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="settings-confirm-password" className="label">
                    Confirm new password
                  </label>
                  <input
                    id="settings-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                    className="input"
                  />
                </div>
              </div>

              <button type="submit" disabled={pwBusy} className="btn-primary">
                {pwBusy ? <Spinner size={16} /> : <Lock size={16} />}
                {pwBusy ? 'Updating password…' : 'Update password'}
              </button>
            </form>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card card-pad" aria-labelledby="settings-system-heading">
            <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Activity size={18} />
                </span>
                <div>
                  <h2 id="settings-system-heading" className="section-title">
                    System status
                  </h2>
                  <p className="text-xs text-slate-500">What is actually connected in this environment.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadHealth()}
                disabled={healthLoading}
                className="btn-secondary btn-sm"
              >
                {healthLoading ? <Spinner size={14} /> : <RefreshCw size={14} />}
                Refresh
              </button>
            </div>

            {healthError && (
              <div className="mt-4">
                <ErrorBanner message={healthError} onRetry={() => void loadHealth()} />
              </div>
            )}

            {!health && healthLoading && (
              <div className="mt-4 space-y-3" role="status" aria-label="Checking system status">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-12" />
                ))}
              </div>
            )}

            {health && (
              <>
                <div
                  className={cx(
                    'mt-4 flex items-center gap-3 rounded-xl border px-4 py-3',
                    health.status === 'ok'
                      ? 'border-brand-200 bg-brand-50 text-brand-800'
                      : 'border-accent-200 bg-accent-50 text-accent-900',
                  )}
                >
                  {health.status === 'ok' ? (
                    <ShieldCheck size={18} className="shrink-0" />
                  ) : (
                    <AlertTriangle size={18} className="shrink-0" />
                  )}
                  <p className="text-[13px] leading-relaxed">
                    <strong className="font-semibold">
                      {health.status === 'ok' ? 'All core services are available.' : 'Some services need attention.'}
                    </strong>{' '}
                    API version {health.version}.
                  </p>
                </div>

                <div className="mt-2 divide-y divide-slate-100">
                  <HealthRow
                    icon={Database}
                    label="Database"
                    detail={health.database.connected ? `Connected · ${health.database.engine}` : 'Not reachable'}
                  >
                    <StatusPill ok={health.database.connected} okLabel="Connected" offLabel="Unavailable" />
                  </HealthRow>

                  <HealthRow
                    icon={HardDrive}
                    label="File storage"
                    detail={
                      health.storage.ready
                        ? health.storage.backend === 'supabase'
                          ? 'Supabase Storage (private bucket with signed URLs)'
                          : 'Local private storage with time-limited signed links'
                        : 'Storage backend is not ready'
                    }
                  >
                    <StatusPill ok={health.storage.ready} okLabel="Ready" offLabel="Not ready" />
                  </HealthRow>

                  <HealthRow
                    icon={Sparkles}
                    label="Gemini AI"
                    detail={
                      health.ai.gemini_configured
                        ? `Configured · ${health.ai.model ?? 'model set'}`
                        : 'Not configured — certificate extraction uses local text/regex parsing and resume drafts use grounded templates.'
                    }
                  >
                    <StatusPill
                      ok={health.ai.gemini_configured}
                      okLabel="Configured"
                      offLabel="Not configured"
                    />
                  </HealthRow>

                  <HealthRow icon={Server} label="Tesseract OCR" detail={health.ocr.note}>
                    <StatusPill
                      ok={health.ocr.tesseract_available}
                      okLabel="Available"
                      offLabel="Not installed"
                    />
                  </HealthRow>
                </div>

                <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-200">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  Manual certificate entry and review always work, even when Gemini or Tesseract are unavailable.
                  Unavailable services are never presented as connected.
                </p>
              </>
            )}
          </section>

          <section className="card card-pad" aria-labelledby="settings-privacy-heading">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900/5 text-navy-800">
                <ShieldCheck size={18} />
              </span>
              <div>
                <h2 id="settings-privacy-heading" className="section-title">
                  Privacy &amp; access
                </h2>
                <p className="text-xs text-slate-500">How Proofolio protects your records.</p>
              </div>
            </div>
            <ul className="space-y-2.5 text-[13px] leading-relaxed text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Passwords are stored only as salted hashes and your session lives in an HttpOnly cookie.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Uploaded files are private. Previews use short-lived signed links and only you can access your locker.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Your public portfolio shows only certificates you select and mark public — never your private files or
                email.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Proofolio does not claim to verify certificates with issuers. “Student confirmed” means you reviewed the
                details.
              </li>
            </ul>
            <a
              href={apiUrl('/docs')}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline"
            >
              API documentation <ExternalLink size={14} />
            </a>
          </section>
        </div>
      </div>
    </div>
  )
}
