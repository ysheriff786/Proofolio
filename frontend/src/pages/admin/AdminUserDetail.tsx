import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Award,
  Briefcase,
  ExternalLink,
  Globe2,
  GraduationCap,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminUserDetail as AdminUserDetailData } from '../../lib/types'
import { categoryStyle, formatDate, verificationLabel, verificationStyle } from '../../lib/format'
import { ErrorBanner, PageSkeleton, Spinner, cx } from '../../components/ui'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'

type PendingAction = 'suspend' | null

export default function AdminUserDetail() {
  const { id = '' } = useParams()
  const { user: currentAdmin } = useAuth()
  const { push } = useToast()

  const [detail, setDetail] = useState<AdminUserDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState<PendingAction>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setDetail(await api.get<AdminUserDetailData>(`/api/admin/users/${id}`))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!pending) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setPending(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending, busy])

  const runAction = async (action: 'suspend' | 'reactivate') => {
    setActionError('')
    setBusy(true)
    try {
      if (action === 'suspend') {
        await api.post(`/api/admin/users/${id}/suspend`, { reason: reason.trim() || undefined })
        push('Student account suspended. They can no longer sign in.', 'success')
      } else {
        await api.post(`/api/admin/users/${id}/reactivate`, {})
        push('Student account reactivated.', 'success')
      }
      setPending(null)
      setReason('')
      await load()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !detail) return <PageSkeleton />
  if (error && !detail)
    return (
      <div>
        <Link to="/admin/users" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ArrowLeft size={15} /> Back to students
        </Link>
        <ErrorBanner message={error} onRetry={() => void load()} />
      </div>
    )
  if (!detail) return null

  const { user: student, profile, certificates, portfolio } = detail
  const isAdminAccount = student.role === 'admin'
  const isSelf = currentAdmin?.id === student.id

  return (
    <div>
      <Link
        to="/admin/users"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
      >
        <ArrowLeft size={15} /> Back to students
      </Link>

      <div className="card mb-5 overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">{student.full_name}</h1>
              <span
                className={cx(
                  'chip',
                  student.is_active
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200'
                    : 'bg-danger-50 text-danger-700 ring-1 ring-danger-200',
                )}
              >
                {student.is_active ? 'Active' : 'Suspended'}
              </span>
              {isAdminAccount && (
                <span className="chip bg-navy-900/5 text-navy-900 ring-1 ring-navy-900/15">Administrator</span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">{student.email}</p>
            <p className="mt-2 text-xs text-slate-400">
              Registered {formatDate(student.created_at)} · ID <span className="font-mono">{student.id}</span>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {student.is_active ? (
              <button
                type="button"
                onClick={() => {
                  setActionError('')
                  setReason('')
                  setPending('suspend')
                }}
                disabled={isAdminAccount || isSelf}
                title={
                  isSelf
                    ? 'You cannot suspend your own account'
                    : isAdminAccount
                      ? 'Administrator accounts cannot be suspended here'
                      : undefined
                }
                className="btn-danger btn-sm"
              >
                <UserX size={15} /> Suspend account
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void runAction('reactivate')}
                disabled={busy}
                className="btn-primary btn-sm"
              >
                {busy ? <Spinner size={14} /> : <UserCheck size={15} />} Reactivate account
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <div className="border-t border-danger-100 bg-danger-50/60 px-5 py-3 text-sm text-danger-700 sm:px-6">
            {actionError}
          </div>
        )}
        {!student.is_active && (
          <div className="flex items-start gap-2 border-t border-danger-100 bg-danger-50/60 px-5 py-3 text-[13px] leading-relaxed text-danger-700 sm:px-6">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            This account is suspended. Sign-in and every authenticated request are blocked with{' '}
            <code className="font-mono text-xs">account_suspended</code>. Data was not deleted.
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="card card-pad">
            <h2 className="section-title mb-3">Profile</h2>
            {!profile ? (
              <p className="text-sm text-slate-500">No profile information recorded yet.</p>
            ) : (
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InfoRow label="Headline" value={profile.headline} wide />
                <InfoRow label="Bio" value={profile.bio} wide />
                <InfoRow label="University" value={profile.university} icon={GraduationCap} />
                <InfoRow label="Degree" value={profile.degree} />
                <InfoRow
                  label="Graduation year"
                  value={profile.graduation_year ? String(profile.graduation_year) : ''}
                />
                <InfoRow label="Location" value={profile.location} icon={MapPin} />
                <InfoRow label="Phone" value={profile.phone || 'Not provided'} />
                <InfoRow label="Career interests" value={profile.career_interests} wide />
                <InfoRow label="Target role" value={profile.target_role_name ?? ''} icon={Briefcase} />
                <div className="sm:col-span-2">
                  <dt className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">Links</dt>
                  <dd className="mt-1.5 flex flex-wrap gap-2">
                    {profile.github_url ? (
                      <ExternalSocialLink href={profile.github_url} label="GitHub" />
                    ) : null}
                    {profile.linkedin_url ? (
                      <ExternalSocialLink href={profile.linkedin_url} label="LinkedIn" />
                    ) : null}
                    {!profile.github_url && !profile.linkedin_url && (
                      <span className="text-sm text-slate-400">No links saved.</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="section-title">Certificates</h2>
              <span className="chip bg-slate-100 text-slate-700">{certificates.length} total</span>
            </div>
            {certificates.length === 0 ? (
              <p className="text-sm text-slate-500">This student has not uploaded any certificates.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {certificates.map((cert) => (
                  <li key={cert.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '']
                          .filter(Boolean)
                          .join(' · ') || 'No issuer listed'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
                        <span className={`chip ${verificationStyle(cert.verification_status)}`}>
                          {verificationLabel(cert.verification_status)}
                        </span>
                        {cert.is_public ? (
                          <span className="chip bg-brand-50 text-brand-700 ring-1 ring-brand-200">Public</span>
                        ) : (
                          <span className="chip bg-slate-100 text-slate-500">Private</span>
                        )}
                      </div>
                    </div>
                    <p className="shrink-0 text-[11px] text-slate-400">Added {formatDate(cert.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card card-pad">
            <h2 className="section-title mb-3">Portfolio</h2>
            {!portfolio ? (
              <p className="text-sm text-slate-500">No portfolio created yet.</p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Globe2 size={15} className={portfolio.is_public ? 'text-brand-600' : 'text-slate-400'} />
                    {portfolio.is_public ? 'Published' : 'Private'}
                  </span>
                  {portfolio.is_public && (
                    <a
                      href={`/p/${portfolio.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Open <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <p className="mt-1 font-mono text-xs break-all text-slate-500">/p/{portfolio.slug}</p>
                {portfolio.headline && <p className="mt-3 text-sm leading-relaxed text-slate-700">{portfolio.headline}</p>}
                {portfolio.bio && (
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-500 whitespace-pre-line">{portfolio.bio}</p>
                )}
                <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[13px]">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Selected certificates</dt>
                    <dd className="font-semibold text-slate-900">{portfolio.selected_count}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Last updated</dt>
                    <dd className="font-medium text-slate-700">{formatDate(portfolio.updated_at)}</dd>
                  </div>
                </dl>
              </>
            )}
          </section>

          <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            Suspension is reversible and never deletes certificates, portfolios or history.
          </p>
        </aside>
      </div>

      {pending === 'suspend' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="suspend-dialog-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy) setPending(null)
          }}
        >
          <div className="animate-rise w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-danger-50 text-danger-700">
              <UserX size={20} />
            </span>
            <h2 id="suspend-dialog-title" className="font-display mt-4 text-lg font-bold tracking-tight text-slate-900">
              Suspend {student.full_name}?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              They will be signed out of new sessions and blocked from all student features. Their certificates and
              portfolio remain stored and are hidden from the public page while suspended.
            </p>
            <label htmlFor="suspend-reason" className="label mt-4">
              Reason <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="suspend-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Recorded in the activity log."
              className="textarea"
            />
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setPending(null)} disabled={busy} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runAction('suspend')}
                disabled={busy}
                className="btn-danger"
                autoFocus
              >
                {busy ? <Spinner size={15} /> : <UserX size={15} />}
                {busy ? 'Suspending…' : 'Suspend account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function InfoRow({
  label,
  value,
  icon: Icon,
  wide = false,
}: {
  label: string
  value: string
  icon?: typeof Award
  wide?: boolean
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">{label}</dt>
      <dd className="mt-1 flex items-start gap-1.5 text-sm leading-relaxed text-slate-700">
        {Icon && <Icon size={14} className="mt-0.5 shrink-0 text-slate-400" />}
        <span className="min-w-0 break-words whitespace-pre-line">{value || <span className="text-slate-400">Not provided</span>}</span>
      </dd>
    </div>
  )
}

function ExternalSocialLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900"
    >
      {label} <ExternalLink size={12} />
    </a>
  )
}
