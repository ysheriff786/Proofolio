import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Sparkles,
  Target,
  UserRound,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { CareerRole, Certificate, CertificateList, Profile, ResumeData } from '../lib/types'
import { categoryStyle, formatDate } from '../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'

function isConfirmed(cert: Certificate): boolean {
  return cert.verification_status === 'student_confirmed' || cert.verification_status === 'issuer_verified'
}

function draftKey(certificateIds: string[], roleSlug: string): string {
  return JSON.stringify({ certificateIds, roleSlug })
}

export default function Resume() {
  const { push } = useToast()
  const [certs, setCerts] = useState<Certificate[] | null>(null)
  const [roles, setRoles] = useState<CareerRole[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [roleSlug, setRoleSlug] = useState('')

  const [resume, setResume] = useState<ResumeData | null>(null)
  const [docKey, setDocKey] = useState('')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [certificateList, roleList, profileData] = await Promise.all([
        api.get<CertificateList>('/api/certificates'),
        api.get<CareerRole[]>('/api/career/roles'),
        api.get<Profile>('/api/profile'),
      ])
      const confirmed = certificateList.items
        .filter(isConfirmed)
        .sort((a, b) => (b.issue_date || '').localeCompare(a.issue_date || '') || a.title.localeCompare(b.title))
      setCerts(confirmed)
      setRoles(roleList)
      setProfile(profileData)
      setSelectedIds(confirmed.map((cert) => cert.id))
      setRoleSlug(profileData.target_role_slug || '')
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const currentKey = useMemo(() => draftKey(selectedIds, roleSlug), [selectedIds, roleSlug])
  const stale = resume !== null && docKey !== currentKey

  const toggleCert = (id: string) => {
    setExportError('')
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleGenerate = async () => {
    setGenError('')
    setExportError('')
    if (selectedIds.length === 0) {
      setGenError('Select at least one confirmed certificate to build your resume.')
      return
    }
    setGenerating(true)
    try {
      const result = await api.post<ResumeData>('/api/resume/generate', {
        certificate_ids: selectedIds,
        role_slug: roleSlug || null,
      })
      setResume(result)
      setDocKey(currentKey)
      push(
        result.generated_by === 'gemini'
          ? 'Gemini drafted your achievements from the selected certificates.'
          : 'Grounded draft created from your certificate details.',
        'success',
      )
    } catch (err) {
      setGenError(errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const updateSummary = (value: string) => {
    setResume((prev) => (prev ? { ...prev, summary: value } : prev))
  }

  const updateBullet = (certificateId: string, value: string) => {
    setResume((prev) =>
      prev
        ? {
            ...prev,
            achievements: prev.achievements.map((item) =>
              item.certificate_id === certificateId ? { ...item, bullet: value } : item,
            ),
          }
        : prev,
    )
  }

  const handleExport = async () => {
    if (!resume || stale) return
    setExportError('')
    const achievements = resume.achievements.map((item) => ({ ...item, bullet: item.bullet.trim() }))
    if (achievements.some((item) => item.bullet.length < 10)) {
      setExportError('Each achievement bullet needs at least 10 characters before exporting.')
      return
    }
    const summary = resume.summary.trim()
    if (!summary) {
      setExportError('Add a short profile summary before exporting your resume.')
      return
    }

    setExporting(true)
    try {
      const blob = await api.post<Blob>('/api/resume/export', {
        certificate_ids: selectedIds,
        role_slug: roleSlug || null,
        resume: {
          generated_by: resume.generated_by,
          summary,
          achievements,
          skills: resume.skills,
        },
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Proofolio_Resume.pdf'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      push('Resume PDF downloaded.', 'success')
    } catch (err) {
      setExportError(errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  if (loading && !certs) return <PageSkeleton />
  if (loadError && !certs) return <ErrorBanner message={loadError} onRetry={() => void load()} />
  if (!certs) return null

  const missingContact = profile !== null && !profile.phone && !profile.location && !profile.linkedin_url && !profile.github_url

  return (
    <div>
      <PageHeader
        title="AI Resume Achievement Builder"
        description="Turn confirmed certificates into a grounded resume draft and download it as a PDF. Every bullet comes from certificates you selected."
      />

      <div className="mb-6 rounded-xl border border-brand-200/70 bg-brand-50/60 px-4 py-3 text-[13px] leading-relaxed text-brand-900">
        <strong className="font-semibold">Grounded by design.</strong> Only certificates you have reviewed and
        confirmed can be used. AI drafts are instructed to use facts from the selected certificates only — never to
        invent metrics, tools or experience. You can edit the draft, so keep every claim truthful.
      </div>

      {certs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No confirmed certificates yet"
          description="Review and confirm at least one certificate in your locker. Once confirmed, it becomes eligible for your resume."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/app/certificates" className="btn-primary">
                Go to certificate locker
              </Link>
              <Link to="/app/upload" className="btn-secondary">
                Upload a certificate
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <section className="card card-pad" aria-labelledby="resume-step-certs">
              <div className="mb-1 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.12em] text-brand-600 uppercase">Step 1</p>
                  <h2 id="resume-step-certs" className="section-title mt-0.5">
                    Choose confirmed certificates
                  </h2>
                </div>
                <span className="chip bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                  {selectedIds.length} selected
                </span>
              </div>
              <p className="muted mb-4">Only student-confirmed certificates are eligible.</p>

              <div className="mb-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds(certs.map((cert) => cert.id))}
                  disabled={selectedIds.length === certs.length}
                  className="btn-secondary btn-sm"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  disabled={selectedIds.length === 0}
                  className="btn-ghost btn-sm"
                >
                  Clear
                </button>
              </div>

              <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {certs.map((cert) => {
                  const checked = selectedIds.includes(cert.id)
                  return (
                    <li key={cert.id}>
                      <label
                        className={cx(
                          'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition',
                          checked
                            ? 'border-brand-300 bg-brand-50/50 shadow-[0_0_0_3px_rgba(99,102,241,0.08)]'
                            : 'border-slate-200/80 bg-white hover:border-slate-300',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCert(cert.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-600"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm leading-snug font-semibold text-slate-900">
                            {cert.title}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '']
                              .filter(Boolean)
                              .join(' · ') || 'No date'}
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
                            {cert.skills.length > 0 && (
                              <span className="text-[11.5px] text-slate-500">
                                {cert.skills.length} skill{cert.skills.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </span>
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section className="card card-pad" aria-labelledby="resume-step-role">
              <p className="text-[11px] font-bold tracking-[0.12em] text-brand-600 uppercase">Step 2</p>
              <h2 id="resume-step-role" className="section-title mt-0.5 mb-1">
                Target role <span className="font-sans text-sm font-normal text-slate-400">(optional)</span>
              </h2>
              <p className="muted mb-4">
                Frames the profile summary as an aspiration. It never adds skills or experience.
              </p>
              <label htmlFor="resume-role" className="sr-only">
                Target role
              </label>
              <div className="relative">
                <Target
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                />
                <select
                  id="resume-role"
                  value={roleSlug}
                  onChange={(e) => setRoleSlug(e.target.value)}
                  className="input pl-10"
                >
                  <option value="">No specific role</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.slug}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {genError && <ErrorBanner message={genError} />}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating || selectedIds.length === 0}
              className="btn-primary w-full py-3"
            >
              {generating ? <Spinner size={17} /> : <Sparkles size={17} />}
              {generating
                ? 'Drafting from your certificates…'
                : resume
                  ? 'Regenerate resume draft'
                  : 'Generate resume draft'}
            </button>
            <p className="text-center text-xs leading-relaxed text-slate-500">
              Generation uses Gemini when configured; otherwise it builds the same structured draft from your certificate
              details.
            </p>
          </div>

          <section className="card overflow-hidden" aria-labelledby="resume-preview-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <FileText size={18} />
                </span>
                <div>
                  <h2 id="resume-preview-heading" className="section-title">
                    Resume draft
                  </h2>
                  <p className="text-xs text-slate-500">Edit any wording before you export.</p>
                </div>
              </div>
              {resume && (
                <span
                  className={cx(
                    'chip',
                    resume.generated_by === 'gemini'
                      ? 'bg-navy-900/5 text-navy-800 ring-1 ring-navy-900/10'
                      : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
                  )}
                >
                  {resume.generated_by === 'gemini' ? 'Gemini draft' : 'Grounded template'}
                </span>
              )}
            </div>

            {!resume ? (
              <div className="px-6 py-14 sm:px-10">
                <div className="mx-auto flex max-w-md flex-col items-center text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <FileText size={26} />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">Your draft will appear here</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    Select the confirmed certificates to include, optionally pick a target role, then generate. You will be
                    able to edit the summary and every achievement bullet before downloading the PDF.
                  </p>
                  <ul className="mt-6 space-y-2 text-left text-[13px] text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" />
                      One achievement bullet per selected certificate
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" />
                      Skills listed only from your certificates
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" />
                      A4 PDF export with your profile contact details
                    </li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="space-y-5 px-5 py-6 sm:px-7">
                {stale && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-900">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-accent-600" />
                    <p>
                      <strong className="font-semibold">Your selection changed.</strong> This draft was built from the
                      previous certificates or role. Regenerate it before exporting so the PDF matches what you selected.
                    </p>
                  </div>
                )}

                {missingContact && (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[13px] leading-relaxed text-slate-600">
                    <p className="flex items-start gap-2">
                      <UserRound size={16} className="mt-0.5 shrink-0 text-slate-400" />
                      Add your phone, location or profile links so they appear in the resume header.
                    </p>
                    <Link to="/app/profile" className="shrink-0 font-semibold text-brand-700 hover:underline">
                      Edit profile
                    </Link>
                  </div>
                )}

                <header className="border-b border-slate-200 pb-5">
                  <p className="font-display text-2xl font-bold tracking-tight text-slate-900">{resume.full_name}</p>
                  {resume.headline && <p className="mt-1 text-sm font-semibold text-brand-700">{resume.headline}</p>}
                  <p className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-slate-500">
                    {[resume.email, resume.phone, resume.location, resume.linkedin_url, resume.github_url]
                      .filter(Boolean)
                      .map((part, index) => (
                        <span key={part} className="inline-flex items-center gap-2">
                          {index > 0 && <span className="text-slate-300">•</span>}
                          <span className="break-all">{part}</span>
                        </span>
                      ))}
                  </p>
                  {resume.role_name && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200">
                      <Target size={13} /> Aspiring {resume.role_name}
                    </p>
                  )}
                </header>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="resume-summary" className="label mb-0">
                      Profile summary
                    </label>
                    <span className="text-xs text-slate-400">{resume.summary.length}/650</span>
                  </div>
                  <textarea
                    id="resume-summary"
                    value={resume.summary}
                    onChange={(e) => updateSummary(e.target.value.slice(0, 650))}
                    rows={4}
                    className="textarea"
                  />
                </div>

                <div>
                  <h3 className="label mb-2.5">Achievement highlights</h3>
                  <ol className="space-y-3.5">
                    {resume.achievements.map((item, index) => (
                      <li key={item.certificate_id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {index + 1}. {item.title}
                          </p>
                          <Link
                            to={`/app/certificates/${item.certificate_id}`}
                            className="text-xs font-medium text-brand-700 hover:underline"
                          >
                            View certificate
                          </Link>
                        </div>
                        <p className="mb-2 text-xs text-slate-500">
                          {[item.organization, item.issue_date ? formatDate(item.issue_date) : '']
                            .filter(Boolean)
                            .join(' · ') || 'No date'}
                        </p>
                        <label htmlFor={`resume-bullet-${item.certificate_id}`} className="sr-only">
                          Achievement bullet for {item.title}
                        </label>
                        <textarea
                          id={`resume-bullet-${item.certificate_id}`}
                          value={item.bullet}
                          onChange={(e) => updateBullet(item.certificate_id, e.target.value.slice(0, 360))}
                          rows={2}
                          className="textarea min-h-[72px] bg-white text-[13.5px]"
                        />
                      </li>
                    ))}
                  </ol>
                </div>

                {resume.skills.length > 0 && (
                  <div>
                    <h3 className="label mb-2">Skills evidenced by selected certificates</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {resume.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {exportError && <ErrorBanner message={exportError} />}

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-slate-500">
                    Exports a one-page A4 PDF with your profile details, summary, achievements and skills.
                  </p>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerate()}
                      disabled={generating || selectedIds.length === 0}
                      className="btn-secondary"
                    >
                      {generating ? <Spinner size={16} /> : <RefreshCw size={15} />}
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport()}
                      disabled={exporting || stale}
                      className="btn-primary"
                    >
                      {exporting ? <Spinner size={16} /> : <Download size={16} />}
                      {exporting ? 'Preparing PDF…' : 'Download PDF'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
