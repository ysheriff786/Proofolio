import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe2,
  Info,
  Lock,
  RefreshCw,
  Save,
  ScanText,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { Certificate, ProcessResult } from '../lib/types'
import {
  CATEGORIES,
  aiStatusLabel,
  categoryStyle,
  dataSourceLabel,
  extractionInfo,
  formatBytes,
  formatDate,
  verificationLabel,
  verificationStyle,
} from '../lib/format'
import { ErrorBanner, Modal, PageSkeleton, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'

interface ReviewForm {
  title: string
  organization: string
  issue_date: string
  category: string
  description: string
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function initialSkills(cert: Certificate, preferExtracted: boolean): string[] {
  const own = cert.skills.map((s) => s.name)
  const extracted = preferExtracted ? cert.extracted?.extracted_json?.skills : undefined
  if (preferExtracted && own.length === 0 && Array.isArray(extracted) && extracted.length > 0) {
    return Array.from(new Set(extracted.filter((s): s is string => typeof s === 'string' && s.trim().length > 1)))
  }
  return own
}

function formFromCert(cert: Certificate, preferExtracted: boolean): ReviewForm {
  const ex = preferExtracted ? cert.extracted?.extracted_json : undefined
  const pick = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : fallback
  return {
    title: pick(ex?.title, cert.title) ?? '',
    organization: pick(ex?.organization, cert.organization) ?? '',
    issue_date: validDate(ex?.issue_date) ? (ex?.issue_date as string) : (cert.issue_date ?? ''),
    category:
      preferExtracted && typeof ex?.category === 'string' && (CATEGORIES as readonly string[]).includes(ex.category)
        ? ex.category
        : cert.category,
    description: pick(ex?.description, cert.description) ?? '',
  }
}

export default function CertificateDetail() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const reviewMode = searchParams.get('review') === '1'
  const navigate = useNavigate()
  const { push } = useToast()

  const [cert, setCert] = useState<Certificate | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState<ReviewForm>({ title: '', organization: '', issue_date: '', category: 'Other', description: '' })
  const [skills, setSkills] = useState<string[]>([])
  const [skillInput, setSkillInput] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [togglingPublic, setTogglingPublic] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [previewUrl, setPreviewUrl] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewNonce, setPreviewNonce] = useState(0)

  const applyCert = useCallback((next: Certificate, preferExtracted: boolean) => {
    setCert(next)
    setForm(formFromCert(next, preferExtracted))
    setSkills(initialSkills(next, preferExtracted))
  }, [])

  const load = useCallback(
    async (preferExtracted: boolean) => {
      if (!id) return
      setLoading(true)
      setLoadError('')
      try {
        const next = await api.get<Certificate>(`/api/certificates/${id}`)
        const unverified = next.verification_status === 'unverified'
        applyCert(next, preferExtracted && unverified)
      } catch (err) {
        setLoadError(errorMessage(err))
      } finally {
        setLoading(false)
      }
    },
    [id, applyCert],
  )

  useEffect(() => {
    void load(true)
  }, [load])

  useEffect(() => {
    if (!cert || !id) return
    let active = true
    setPreviewLoading(true)
    setPreviewError('')
    setPreviewUrl('')
    api
      .get<{ url: string; expires_in: number }>(`/api/certificates/${id}/file-url`)
      .then((res) => {
        if (active) setPreviewUrl(res.url)
      })
      .catch((err) => {
        if (active) setPreviewError(errorMessage(err))
      })
      .finally(() => {
        if (active) setPreviewLoading(false)
      })
    return () => {
      active = false
    }
  }, [cert?.id, id, previewNonce])

  const addSkills = (raw: string) => {
    const parts = raw.split(',').map((part) => part.trim()).filter(Boolean)
    if (parts.length === 0) return
    setSkills((prev) => {
      const next = [...prev]
      for (const part of parts) {
        const clean = part.slice(0, 60)
        if (clean.length < 2) continue
        if (!next.some((item) => item.toLowerCase() === clean.toLowerCase())) next.push(clean)
      }
      return next.slice(0, 20)
    })
    setSkillInput('')
  }

  const onSkillKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addSkills(skillInput)
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!cert) return
    setFormError('')
    if (!form.title.trim()) {
      setFormError('Certificate title cannot be empty.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.put<Certificate>(`/api/certificates/${cert.id}`, {
        title: form.title.trim(),
        organization: form.organization.trim(),
        issue_date: form.issue_date || null,
        category: form.category,
        description: form.description,
        skills,
        confirm: true,
      })
      applyCert(updated, false)
      push('Certificate details saved and confirmed.', 'success')
      if (reviewMode) navigate('/app/certificates', { replace: true })
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleProcess = async () => {
    if (!cert) return
    setProcessing(true)
    setFormError('')
    try {
      const result = await api.post<ProcessResult>(`/api/certificates/${cert.id}/process`)
      push(
        result.manual_required
          ? 'Extraction finished with limited results — review the suggestions manually.'
          : 'Extraction finished. Suggestions are now in the review form.',
        result.manual_required ? 'info' : 'success',
      )
      await load(true)
    } catch (err) {
      push(errorMessage(err), 'error')
    } finally {
      setProcessing(false)
    }
  }

  const handleTogglePublic = async () => {
    if (!cert) return
    setTogglingPublic(true)
    try {
      const res = await api.patch<Certificate>(`/api/certificates/${cert.id}/visibility`, { is_public: !cert.is_public })
      setCert((prev) => (prev ? { ...prev, is_public: res.is_public } : prev))
      push(res.is_public ? 'Certificate is now visible on your public portfolio (if selected).' : 'Certificate is now private.', 'success')
    } catch (err) {
      push(errorMessage(err), 'error')
    } finally {
      setTogglingPublic(false)
    }
  }

  const handleDelete = async () => {
    if (!cert) return
    setDeleting(true)
    try {
      await api.delete(`/api/certificates/${cert.id}`)
      push('Certificate deleted.', 'success')
      navigate('/app/certificates', { replace: true })
    } catch (err) {
      push(errorMessage(err), 'error')
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  if (loading && !cert) return <PageSkeleton />
  if (loadError && !cert) {
    return (
      <div className="space-y-4">
        <Link to="/app/certificates" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800">
          <ArrowLeft size={15} /> Back to Certificate Locker
        </Link>
        <ErrorBanner message={loadError} onRetry={() => void load(true)} />
      </div>
    )
  }
  if (!cert) return null

  const extraction = extractionInfo(cert.extraction_status)
  const isPdf = cert.mime_type === 'application/pdf'
  const unverified = cert.verification_status === 'unverified'
  const hasExtracted = Boolean(cert.extracted)
  const dataSource = dataSourceLabel(cert.data_source)

  return (
    <div>
      <div className="mb-4">
        <Link to="/app/certificates" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800">
          <ArrowLeft size={15} /> Certificate Locker
        </Link>
      </div>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
            <span className={`chip ${verificationStyle(cert.verification_status)}`}>
              {cert.verification_status !== 'unverified' && <CheckCircle2 size={13} />}
              {verificationLabel(cert.verification_status)}
            </span>
            <span className={`chip ${extraction.style}`}>{extraction.label}</span>
            <span className={cx('chip', cert.is_public ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200')}>
              {cert.is_public ? <Globe2 size={13} /> : <Lock size={13} />}
              {cert.is_public ? 'Public' : 'Private'}
            </span>
          </div>
          <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
            {cert.title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {cert.organization || 'Organization not set'} · Issued {formatDate(cert.issue_date)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" onClick={() => void handleProcess()} disabled={processing || saving} className="btn-secondary">
            {processing ? <Spinner size={15} /> : <ScanText size={16} />}
            {processing ? 'Extracting…' : hasExtracted ? 'Re-run extraction' : 'Run AI extraction'}
          </button>
          <button type="button" onClick={() => setDeleteOpen(true)} disabled={deleting} className="btn-danger-soft">
            <Trash2 size={16} /> Delete
          </button>
        </div>
      </div>

      {unverified && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-900">
          <Info size={16} className="mt-0.5 shrink-0 text-accent-600" />
          <p>
            <strong className="font-semibold">Needs your review.</strong> The form below is pre-filled with{' '}
            {cert.extracted?.ai_status === 'completed'
              ? 'AI-extracted suggestions'
              : hasExtracted
                ? 'heuristic extraction suggestions'
                : 'the details you entered at upload'}
            . Check every field, fix anything that is wrong, then save &amp; confirm. Nothing is marked confirmed until you do.
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <h2 className="section-title">Document preview</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewNonce((n) => n + 1)}
                  aria-label="Refresh preview link"
                  title="Refresh secure preview link"
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                >
                  <RefreshCw size={15} className={previewLoading ? 'animate-spin' : ''} />
                </button>
                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-brand-700 transition hover:bg-brand-50"
                  >
                    <ExternalLink size={14} /> Open
                  </a>
                )}
              </div>
            </div>
            <div className="flex min-h-[380px] items-center justify-center bg-slate-100/70">
              {previewLoading && !previewUrl ? (
                <div className="flex flex-col items-center gap-2 text-sm text-slate-500">
                  <Spinner size={22} /> Creating a secure preview link…
                </div>
              ) : previewError ? (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm text-danger-700">{previewError}</p>
                  <button type="button" onClick={() => setPreviewNonce((n) => n + 1)} className="btn-secondary btn-sm mt-3">
                    Try again
                  </button>
                </div>
              ) : previewUrl ? (
                isPdf ? (
                  <iframe title="Certificate PDF preview" src={previewUrl} className="h-[520px] w-full bg-white" />
                ) : (
                  <img src={previewUrl} alt={`Preview of ${cert.title}`} className="max-h-[520px] w-full object-contain" />
                )
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <FileText size={13} /> {cert.file_name} · {formatBytes(cert.file_size)} · {isPdf ? 'PDF' : cert.mime_type.replace('image/', '').toUpperCase()}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} /> Preview link expires shortly for your security
              </span>
            </div>
          </section>

          <section className="card card-pad">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="section-title">Extraction details</h2>
                <p className="muted mt-0.5">How the suggestions in the review form were produced</p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Sparkles size={17} />
              </span>
            </div>
            {hasExtracted && cert.extracted ? (
              <dl className="mt-4 space-y-3 text-[13px]">
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-slate-500">Extraction method</dt>
                  <dd className="font-medium text-slate-800">{aiStatusLabel(cert.extracted.ai_status)}</dd>
                </div>
                {cert.extracted.model_used && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-slate-500">Model</dt>
                    <dd className="font-mono text-xs text-slate-700">{cert.extracted.model_used}</dd>
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-slate-500">Data source on record</dt>
                  <dd className="font-medium text-slate-800">{dataSource}</dd>
                </div>
                {cert.extracted.error_message && (
                  <div className="rounded-xl border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-accent-900">
                    <p className="font-semibold">Note</p>
                    <p className="mt-0.5 leading-relaxed">{cert.extracted.error_message}</p>
                  </div>
                )}
                {cert.extracted.raw_text && (
                  <details className="group rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <summary className="cursor-pointer text-[13px] font-semibold text-slate-700 select-none">
                      View extracted raw text
                    </summary>
                    <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-white p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-slate-600 ring-1 ring-slate-200">
                      {cert.extracted.raw_text}
                    </pre>
                  </details>
                )}
              </dl>
            ) : (
              <p className="muted mt-3">
                This certificate has not been processed yet. Run extraction to get suggestions, or simply fill in the review
                form yourself — manual entry always works.
              </p>
            )}
            {cert.student_confirmed_at && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-800 ring-1 ring-brand-200">
                <ShieldCheck size={14} /> Confirmed by you on {formatDate(cert.student_confirmed_at)}
              </p>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <form onSubmit={handleSave} className="card card-pad" noValidate>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="section-title">Review &amp; confirm details</h2>
                <p className="muted mt-0.5">Edit anything that looks wrong, then save to confirm.</p>
              </div>
            </div>

            {formError && (
              <div className="mb-4">
                <ErrorBanner message={formError} />
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="detail-title" className="label">
                  Certificate title <span className="text-danger-600">*</span>
                </label>
                <input
                  id="detail-title"
                  type="text"
                  required
                  maxLength={300}
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="input"
                />
              </div>

              <div className="field-grid">
                <div>
                  <label htmlFor="detail-org" className="label">
                    Issuing organization
                  </label>
                  <input
                    id="detail-org"
                    type="text"
                    maxLength={200}
                    value={form.organization}
                    onChange={(e) => setForm((prev) => ({ ...prev, organization: e.target.value }))}
                    placeholder="e.g. Coursera"
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="detail-date" className="label">
                    Issue date
                  </label>
                  <input
                    id="detail-date"
                    type="date"
                    value={form.issue_date}
                    onChange={(e) => setForm((prev) => ({ ...prev, issue_date: e.target.value }))}
                    className="input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="detail-category" className="label">
                  Category
                </label>
                <select
                  id="detail-category"
                  value={form.category}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="select"
                >
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="detail-description" className="label">
                  Description
                </label>
                <textarea
                  id="detail-description"
                  maxLength={4000}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="A short, accurate summary of what this certificate represents."
                  className="textarea"
                />
              </div>

              <div>
                <label htmlFor="detail-skills" className="label">
                  Skills supported by this certificate
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {skills.length === 0 && <span className="text-[13px] text-slate-400">No skills added yet.</span>}
                  {skills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 py-1 pr-1 pl-2.5 text-[12.5px] font-medium text-brand-800 ring-1 ring-brand-200">
                      {skill}
                      <button
                        type="button"
                        aria-label={`Remove skill ${skill}`}
                        onClick={() => setSkills((prev) => prev.filter((item) => item !== skill))}
                        className="rounded-md p-0.5 text-brand-500 transition hover:bg-brand-100 hover:text-brand-800"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    id="detail-skills"
                    type="text"
                    value={skillInput}
                    maxLength={60}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={onSkillKeyDown}
                    placeholder="Type a skill and press Enter"
                    className="input"
                  />
                  <button type="button" onClick={() => addSkills(skillInput)} className="btn-secondary shrink-0">
                    Add
                  </button>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Skills are inferred from your certificates and confirmed by you — evidence of learning exposure, not a
                  verified professional proficiency assessment.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-5 sm:flex-row">
              <button type="submit" disabled={saving || processing} className="btn-primary flex-1">
                {saving ? <Spinner size={16} /> : <Save size={16} />}
                {saving ? 'Saving…' : unverified ? 'Save & confirm details' : 'Save changes'}
              </button>
            </div>
          </form>

          <section className="card card-pad">
            <h2 className="section-title">Portfolio visibility</h2>
            <p className="muted mt-1.5">
              Public certificates can appear on your public portfolio when you also select them there. Private certificates
              never appear publicly.
            </p>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2.5">
                {cert.is_public ? <Globe2 size={18} className="text-brand-600" /> : <Lock size={18} className="text-slate-500" />}
                <div>
                  <p className="text-sm font-semibold text-slate-800">{cert.is_public ? 'Public' : 'Private'}</p>
                  <p className="text-xs text-slate-500">{cert.is_public ? 'Eligible for your public portfolio' : 'Only visible to you'}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cert.is_public}
                aria-label="Toggle certificate public visibility"
                disabled={togglingPublic}
                onClick={() => void handleTogglePublic()}
                className={cx(
                  'relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60',
                  cert.is_public ? 'bg-brand-500' : 'bg-slate-300',
                )}
              >
                <span
                  className={cx(
                    'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                    cert.is_public && 'translate-x-5',
                  )}
                />
              </button>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete this certificate?"
        footer={
          <>
            <button type="button" onClick={() => setDeleteOpen(false)} disabled={deleting} className="btn-secondary">
              Keep certificate
            </button>
            <button type="button" onClick={() => void handleDelete()} disabled={deleting} className="btn-danger">
              {deleting && <Spinner size={15} />} Delete permanently
            </button>
          </>
        }
      >
        <p>
          <strong className="font-semibold text-slate-800">{cert.title}</strong> will be removed from your locker along with
          its stored document, skills links and any public portfolio reference. This cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
