import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe2,
  Lock,
  Plus,
  QrCode,
  Save,
  Search,
  X,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type {
  Certificate,
  CertificateList,
  Portfolio as PortfolioData,
  PortfolioVisibility,
  PublicPortfolio as PreviewData,
} from '../lib/types'
import { categoryStyle, formatDate, initials, verificationLabel, verificationStyle } from '../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'

interface Draft {
  slug: string
  headline: string
  bio: string
  isPublic: boolean
  selectedIds: string[]
  visibility: PortfolioVisibility
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/

const VISIBILITY_OPTIONS: { key: keyof PortfolioVisibility; label: string; description: string }[] = [
  { key: 'show_about', label: 'About & bio', description: 'Headline, bio and career interests' },
  { key: 'show_education', label: 'Education', description: 'University, degree and graduation year' },
  { key: 'show_skills', label: 'Skills', description: 'Skills derived from shared certificates' },
  { key: 'show_certificates', label: 'Certificates & resume', description: 'Certificate list, documents and resume download' },
  { key: 'show_timeline', label: 'Timeline', description: 'Chronological certificate journey' },
  { key: 'show_github', label: 'GitHub link', description: 'Shown only when saved in your profile' },
  { key: 'show_linkedin', label: 'LinkedIn link', description: 'Shown only when saved in your profile' },
  { key: 'show_location', label: 'Location', description: 'City / region from your profile' },
]

function visibilityFrom(portfolio: PortfolioData): PortfolioVisibility {
  return {
    show_about: portfolio.show_about,
    show_education: portfolio.show_education,
    show_skills: portfolio.show_skills,
    show_certificates: portfolio.show_certificates,
    show_github: portfolio.show_github,
    show_linkedin: portfolio.show_linkedin,
    show_timeline: portfolio.show_timeline,
    show_location: portfolio.show_location,
  }
}

function draftKey(draft: Draft): string {
  return JSON.stringify(draft)
}

export default function Portfolio() {
  const { user } = useAuth()
  const { push } = useToast()
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null)
  const [certs, setCerts] = useState<Certificate[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [slug, setSlug] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [visibility, setVisibility] = useState<PortfolioVisibility>({
    show_about: true,
    show_education: true,
    show_skills: true,
    show_certificates: true,
    show_github: true,
    show_linkedin: true,
    show_timeline: true,
    show_location: true,
  })
  const [savedKey, setSavedKey] = useState('')

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [copied, setCopied] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')

  const [previewOpen, setPreviewOpen] = useState(false)
  const [preview, setPreview] = useState<PreviewData | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  const [qrOpen, setQrOpen] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrFor, setQrFor] = useState('')
  const [qrError, setQrError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [portfolioData, certificateList] = await Promise.all([
        api.get<PortfolioData>('/api/portfolio'),
        api.get<CertificateList>('/api/certificates'),
      ])
      const sorted = [...certificateList.items].sort((a, b) => {
        const da = a.issue_date || ''
        const db = b.issue_date || ''
        return db.localeCompare(da) || a.title.localeCompare(b.title)
      })
      const initial: Draft = {
        slug: portfolioData.slug,
        headline: portfolioData.headline,
        bio: portfolioData.bio,
        isPublic: portfolioData.is_public,
        selectedIds: portfolioData.certificates.map((cert) => cert.id),
        visibility: visibilityFrom(portfolioData),
      }
      setPortfolio(portfolioData)
      setCerts(sorted)
      setSlug(initial.slug)
      setHeadline(initial.headline)
      setBio(initial.bio)
      setIsPublic(initial.isPublic)
      setSelectedIds(initial.selectedIds)
      setVisibility(initial.visibility)
      setSavedKey(draftKey(initial))
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const draft: Draft = useMemo(
    () => ({ slug, headline, bio, isPublic, selectedIds, visibility }),
    [slug, headline, bio, isPublic, selectedIds, visibility],
  )
  const dirty = savedKey !== '' && draftKey(draft) !== savedKey

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const certById = useMemo(() => new Map(certs.map((cert) => [cert.id, cert])), [certs])
  const selectedCerts = useMemo(
    () => selectedIds.map((id) => certById.get(id)).filter((cert): cert is Certificate => Boolean(cert)),
    [selectedIds, certById],
  )
  const availableCerts = useMemo(() => {
    const selected = new Set(selectedIds)
    const query = pickerQuery.trim().toLowerCase()
    return certs.filter((cert) => {
      if (selected.has(cert.id)) return false
      if (!query) return true
      return (
        cert.title.toLowerCase().includes(query) ||
        cert.organization.toLowerCase().includes(query) ||
        cert.skills.some((skill) => skill.name.toLowerCase().includes(query))
      )
    })
  }, [certs, selectedIds, pickerQuery])

  const publicUrl = `${window.location.origin}/p/${portfolio?.slug ?? slug}`
  const selectedPublicCount = selectedCerts.filter((cert) => cert.is_public).length

  const addCert = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  const removeCert = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id))
  }

  const moveCert = (index: number, direction: -1 | 1) => {
    setSelectedIds((prev) => {
      const target = index + direction
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const handleSave = async () => {
    setFormError('')
    const cleanSlug = slug.trim().toLowerCase()
    if (cleanSlug.length < 3 || cleanSlug.length > 40 || !SLUG_PATTERN.test(cleanSlug)) {
      setFormError(
        'Portfolio link must be 3–40 characters using lowercase letters, numbers and hyphens, and cannot start or end with a hyphen.',
      )
      return
    }
    if (headline.trim().length > 160) {
      setFormError('Headline must be 160 characters or fewer.')
      return
    }
    if (bio.trim().length > 1500) {
      setFormError('Bio must be 1500 characters or fewer.')
      return
    }

    setSaving(true)
    try {
      const saved = await api.put<PortfolioData>('/api/portfolio', {
        slug: cleanSlug,
        headline: headline.trim(),
        bio: bio.trim(),
        is_public: isPublic,
        certificate_ids: selectedIds,
        ...visibility,
      })
      const nextDraft: Draft = {
        slug: saved.slug,
        headline: saved.headline,
        bio: saved.bio,
        isPublic: saved.is_public,
        selectedIds: saved.certificates.map((cert) => cert.id),
        visibility: visibilityFrom(saved),
      }
      setPortfolio(saved)
      setSlug(nextDraft.slug)
      setHeadline(nextDraft.headline)
      setBio(nextDraft.bio)
      setIsPublic(nextDraft.isPublic)
      setSelectedIds(nextDraft.selectedIds)
      setVisibility(nextDraft.visibility)
      setSavedKey(draftKey(nextDraft))
      push(
        saved.is_public ? 'Portfolio saved and published.' : 'Portfolio saved. It is currently private.',
        'success',
      )
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      push('Could not copy automatically — select and copy the link manually.', 'error')
    }
  }

  const openPreview = async () => {
    setPreviewOpen(true)
    setPreviewLoading(true)
    setPreviewError('')
    try {
      setPreview(await api.get<PreviewData>('/api/portfolio/preview'))
    } catch (err) {
      setPreviewError(errorMessage(err))
    } finally {
      setPreviewLoading(false)
    }
  }

  const openQr = async () => {
    setQrOpen(true)
    setQrError('')
    if (qrFor === publicUrl && qrDataUrl) return
    try {
      const dataUrl = await QRCode.toDataURL(publicUrl, {
        width: 560,
        margin: 2,
        color: { dark: '#14213D', light: '#FFFFFF' },
      })
      setQrDataUrl(dataUrl)
      setQrFor(publicUrl)
    } catch {
      setQrError('Could not generate the QR code for this link.')
    }
  }

  useEffect(() => {
    if (!previewOpen && !qrOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPreviewOpen(false)
      setQrOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewOpen, qrOpen])

  const setFlag = (key: keyof PortfolioVisibility) => {
    setVisibility((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  if (loading && !portfolio) return <PageSkeleton />
  if (loadError && !portfolio) return <ErrorBanner message={loadError} onRetry={() => void load()} />
  if (!portfolio) return null

  return (
    <div>
      <PageHeader
        title="Digital Portfolio"
        description="Choose what the public sees. Only certificates you select here — and mark public in your locker — appear on your shareable portfolio page."
        actions={
          <>
            {portfolio.is_public && (
              <a href={`/p/${portfolio.slug}`} target="_blank" rel="noreferrer" className="btn-secondary">
                <ExternalLink size={16} /> View public page
              </a>
            )}
            <button type="button" onClick={() => void handleSave()} disabled={saving || !dirty} className="btn-primary">
              {saving ? <Spinner size={16} /> : <Save size={16} />}
              {saving ? 'Saving…' : 'Save portfolio'}
            </button>
          </>
        }
      />

      {user?.is_demo && (
        <p className="mb-5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-900">
          This is a demo portfolio with sample certificates. It does not represent a real student&apos;s achievements.
        </p>
      )}

      {formError && (
        <div className="mb-5">
          <ErrorBanner message={formError} />
        </div>
      )}

      {dirty && isPublic && portfolio.is_public && (
        <p className="mb-5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-700">
          You have unpublished changes. The live page still shows your last saved version until you save.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="card card-pad" aria-labelledby="portfolio-details-heading">
            <h2 id="portfolio-details-heading" className="section-title mb-1">
              Portfolio details
            </h2>
            <p className="muted mb-5">These appear at the top of your public page.</p>

            <div className="space-y-4">
              <div>
                <label htmlFor="portfolio-slug" className="label">
                  Portfolio link
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white shadow-[0_1px_1px_rgba(15,23,42,0.03)] transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15 hover:border-slate-400">
                  <span className="hidden shrink-0 border-r border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500 sm:block">
                    {window.location.origin}/p/
                  </span>
                  <input
                    id="portfolio-slug"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                    maxLength={40}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-describedby="portfolio-slug-hint"
                    className="min-w-0 flex-1 border-0 bg-transparent px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="your-name"
                  />
                </div>
                <p id="portfolio-slug-hint" className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  3–40 characters: lowercase letters, numbers and hyphens. Changing it breaks links you already shared.
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="portfolio-headline" className="label mb-0">
                    Headline
                  </label>
                  <span className="text-xs text-slate-400">{headline.length}/160</span>
                </div>
                <input
                  id="portfolio-headline"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  maxLength={160}
                  placeholder="e.g. Computer Science student · aspiring full-stack developer"
                  className="input"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="portfolio-bio" className="label mb-0">
                    Short bio
                  </label>
                  <span className="text-xs text-slate-400">{bio.length}/1500</span>
                </div>
                <textarea
                  id="portfolio-bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={1500}
                  rows={5}
                  placeholder="What are you studying, what are you building toward, and what would you like visitors to know?"
                  className="textarea"
                />
              </div>
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="portfolio-sections-heading">
            <h2 id="portfolio-sections-heading" className="section-title mb-1">
              What visitors can see
            </h2>
            <p className="muted mb-4">
              Turn individual sections on or off. Your email and phone number are always private and never appear on
              the public page.
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {VISIBILITY_OPTIONS.map((option) => {
                const enabled = visibility[option.key]
                const toggleId = `visibility-${option.key}`
                return (
                  <li
                    key={option.key}
                    className={cx(
                      'flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition',
                      enabled ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200 bg-slate-50/60',
                    )}
                  >
                    <div className="min-w-0">
                      <label htmlFor={toggleId} className="block cursor-pointer text-sm font-semibold text-slate-900">
                        {option.label}
                      </label>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{option.description}</p>
                    </div>
                    <button
                      id={toggleId}
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Show ${option.label} on public portfolio`}
                      onClick={() => setFlag(option.key)}
                      className={cx(
                        'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                        enabled ? 'bg-brand-600' : 'bg-slate-300',
                      )}
                    >
                      <span
                        className={cx(
                          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                          enabled ? 'translate-x-[22px]' : 'translate-x-0.5',
                        )}
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="card card-pad" aria-labelledby="portfolio-certs-heading">
            <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="portfolio-certs-heading" className="section-title">
                  Certificates on your portfolio
                </h2>
                <p className="muted mt-0.5">
                  Shown in this order. Only certificates that are also marked public in your locker are visible to
                  visitors.
                </p>
              </div>
              <span className="chip bg-brand-50 text-brand-700 ring-1 ring-brand-200">
                {selectedCerts.length} selected
              </span>
            </div>

            {certs.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={Globe2}
                  title="Your locker is empty"
                  description="Upload and confirm a certificate first, then come back to choose which ones appear on your public portfolio."
                  action={
                    <Link to="/app/upload" className="btn-primary">
                      Upload a certificate
                    </Link>
                  }
                />
              </div>
            ) : (
              <>
                <div className="mt-4">
                  {selectedCerts.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center text-[13px] leading-relaxed text-slate-500">
                      No certificates selected yet. Add certificates from the list below — visitors will see only these.
                    </p>
                  ) : (
                    <ol className="space-y-2.5">
                      {selectedCerts.map((cert, index) => (
                        <li
                          key={cert.id}
                          className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5"
                        >
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/app/certificates/${cert.id}`}
                                className="text-sm font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                              >
                                {cert.title}
                              </Link>
                              <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '']
                                .filter(Boolean)
                                .join(' · ') || 'No date'}
                            </p>
                            {!cert.is_public && (
                              <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg bg-accent-50 px-2.5 py-1.5 text-xs leading-relaxed text-accent-700 ring-1 ring-accent-200">
                                <Lock size={13} className="mt-0.5 shrink-0" />
                                <span>
                                  Private in your locker, so hidden from visitors even though it is selected here.{' '}
                                  <Link
                                    to={`/app/certificates/${cert.id}`}
                                    className="font-semibold underline underline-offset-2"
                                  >
                                    Make it public
                                  </Link>
                                </span>
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveCert(index, -1)}
                              disabled={index === 0}
                              aria-label={`Move ${cert.title} up`}
                              title="Move up"
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                            >
                              <ArrowUp size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveCert(index, 1)}
                              disabled={index === selectedCerts.length - 1}
                              aria-label={`Move ${cert.title} down`}
                              title="Move down"
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                            >
                              <ArrowDown size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCert(cert.id)}
                              aria-label={`Remove ${cert.title} from portfolio`}
                              title="Remove from portfolio"
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-danger-50 hover:text-danger-700"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="mt-7 border-t border-slate-100 pt-5">
                  <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Add certificates from your locker</h3>
                    <div className="relative w-full sm:max-w-xs">
                      <label htmlFor="portfolio-cert-search" className="sr-only">
                        Search certificates
                      </label>
                      <Search
                        size={15}
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        id="portfolio-cert-search"
                        type="search"
                        value={pickerQuery}
                        onChange={(e) => setPickerQuery(e.target.value)}
                        placeholder="Search certificates…"
                        className="input py-2 pr-3 pl-9 text-[13px]"
                      />
                    </div>
                  </div>

                  {availableCerts.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-4 py-4 text-center text-[13px] text-slate-500">
                      {pickerQuery.trim()
                        ? 'No unselected certificates match that search.'
                        : 'Every certificate in your locker is already selected.'}
                    </p>
                  ) : (
                    <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {availableCerts.map((cert) => (
                        <li
                          key={cert.id}
                          className="flex items-center gap-3 rounded-xl border border-slate-200/80 px-3.5 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-800">{cert.title}</p>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '', cert.category]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          {!cert.is_public && (
                            <span className="hidden items-center gap-1 text-xs text-accent-700 sm:inline-flex">
                              <Lock size={12} /> Private
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => addCert(cert.id)}
                            className="btn-secondary btn-sm shrink-0"
                            aria-label={`Add ${cert.title} to portfolio`}
                          >
                            <Plus size={14} /> Add
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <section className="card overflow-hidden" aria-labelledby="portfolio-publish-heading">
            <div
              className={cx(
                'px-5 py-5 text-white sm:px-6',
                isPublic
                  ? 'bg-gradient-to-br from-navy-800 via-navy-900 to-brand-800'
                  : 'bg-gradient-to-br from-slate-700 to-navy-900',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-white/75 uppercase">
                    {isPublic ? <Globe2 size={14} /> : <Lock size={14} />} Visibility
                  </p>
                  <h2 id="portfolio-publish-heading" className="font-display mt-1.5 text-xl font-bold tracking-tight text-white">
                    {isPublic ? 'Published publicly' : 'Private'}
                  </h2>
                </div>
                <span
                  className={cx(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    isPublic ? 'bg-white/15' : 'bg-white/10',
                  )}
                >
                  {isPublic ? <Eye size={19} /> : <EyeOff size={19} />}
                </span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-white/80">
                {isPublic
                  ? 'Anyone with the link can view your selected public certificates and skills.'
                  : 'Only you can see this portfolio. Turn visibility on and save to share it.'}
              </p>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p id="publish-toggle-label" className="text-sm font-semibold text-slate-900">
                    Public portfolio page
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
                    {isPublic ? 'Visible to anyone with the link.' : 'Hidden from the public.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPublic}
                  aria-labelledby="publish-toggle-label"
                  onClick={() => setIsPublic((value) => !value)}
                  className={cx(
                    'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                    isPublic ? 'bg-brand-600' : 'bg-slate-300',
                  )}
                >
                  <span
                    className={cx(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                      isPublic ? 'translate-x-[22px]' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200">
                <p className="mb-1.5 text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">Shareable link</p>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700" title={publicUrl}>
                    {publicUrl}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyLink()}
                    aria-label="Copy portfolio link"
                    title="Copy link"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
                  >
                    {copied ? <Check size={14} className="text-brand-600" /> : <Copy size={14} />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-500">
                  {portfolio.is_public
                    ? 'This link is live for the last saved version.'
                    : 'This link is not live until you publish and save.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => void openPreview()} className="btn-secondary btn-sm">
                  <Eye size={14} /> Preview page
                </button>
                <button type="button" onClick={() => void openQr()} className="btn-secondary btn-sm">
                  <QrCode size={14} /> QR code
                </button>
              </div>

              <dl className="space-y-2 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Selected certificates</dt>
                  <dd className="font-semibold text-slate-900">{selectedCerts.length}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Visible to visitors</dt>
                  <dd className={cx('font-semibold', isPublic ? 'text-slate-900' : 'text-slate-400')}>
                    {isPublic ? selectedPublicCount : 0}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Last saved</dt>
                  <dd className="font-medium text-slate-700">{formatDate(portfolio.updated_at)}</dd>
                </div>
              </dl>

              {selectedCerts.length > 0 && selectedPublicCount === 0 && isPublic && (
                <p className="rounded-xl border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-xs leading-relaxed text-accent-700">
                  None of the selected certificates are public in your locker yet, so visitors will see an empty
                  portfolio. Open a certificate and turn on “Show on public portfolio”.
                </p>
              )}

              {dirty && (
                <p className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs font-medium text-brand-800">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /> You have unsaved changes.
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || !dirty}
                className="btn-primary w-full"
              >
                {saving ? <Spinner size={16} /> : <Save size={16} />}
                {saving ? 'Saving…' : dirty ? 'Save changes' : 'All changes saved'}
              </button>

              {portfolio.is_public ? (
                <a
                  href={`/p/${portfolio.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary w-full"
                >
                  <ExternalLink size={15} /> Open public page
                </a>
              ) : (
                <button type="button" disabled className="btn-secondary w-full">
                  <ExternalLink size={15} /> Public page is private
                </button>
              )}
              {!isPublic && portfolio.is_public && dirty && (
                <p className="text-center text-[11.5px] leading-relaxed text-slate-500">
                  Saving now will unpublish the page until you turn visibility back on.
                </p>
              )}
            </div>
          </section>

          <p className="rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
            Visitors never see your email, phone number or private certificates, and they cannot download files you have
            not made public.
          </p>
        </aside>
      </div>

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-preview-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewOpen(false)
          }}
        >
          <div className="animate-rise flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="portfolio-preview-title" className="font-display text-base font-bold text-slate-900">
                  Public page preview
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Shows your last saved settings. Save changes to include them in the preview.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close preview"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto bg-slate-50 p-4 sm:p-5">
              {previewLoading && (
                <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
                  <Spinner size={16} /> Building preview…
                </div>
              )}
              {!previewLoading && previewError && <ErrorBanner message={previewError} />}
              {!previewLoading && !previewError && preview && (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-2xl bg-navy-900 p-6 text-white">
                    <div
                      className="pointer-events-none absolute inset-0 opacity-70"
                      style={{
                        background:
                          'radial-gradient(420px 200px at 88% 0%, rgba(15,157,138,0.45), transparent 65%), radial-gradient(300px 180px at 0% 100%, rgba(244,185,66,0.22), transparent 70%)',
                      }}
                      aria-hidden
                    />
                    <div className="relative flex items-start gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-lg font-bold ring-1 ring-white/20">
                        {initials(preview.full_name)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-bold tracking-tight text-white">{preview.full_name}</h3>
                        {preview.headline && <p className="mt-1 text-sm text-white/80">{preview.headline}</p>}
                        {preview.location && (
                          <p className="mt-1 text-xs text-white/60">{preview.location}</p>
                        )}
                      </div>
                    </div>
                    {preview.bio && (
                      <p className="relative mt-4 text-sm leading-relaxed whitespace-pre-line text-white/80">
                        {preview.bio}
                      </p>
                    )}
                    {preview.github_url && (
                      <a
                        href={preview.github_url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="relative mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/15 hover:bg-white/15"
                      >
                        GitHub <ExternalLink size={12} />
                      </a>
                    )}
                  </div>

                  {preview.university && (
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                      <p className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">Education</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{preview.university}</p>
                      <p className="text-xs text-slate-500">
                        {[preview.degree, preview.graduation_year ? `Class of ${preview.graduation_year}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  {preview.certificates.length === 0 ? (
                    <p className="rounded-xl bg-white px-4 py-4 text-center text-[13px] text-slate-500 ring-1 ring-slate-200">
                      No public certificates are visible on the live page yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {preview.certificates.map((cert) => (
                        <li key={cert.id} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">{cert.title}</p>
                            <span className={`chip ${verificationStyle(cert.verification_status)}`}>
                              {verificationLabel(cert.verification_status)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {preview.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {preview.skills.map((skill) => (
                        <span
                          key={skill.name}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          {skill.name} · {skill.certificate_count}
                        </span>
                      ))}
                    </div>
                  )}

                  {preview.has_resume && (
                    <p className="text-xs text-slate-500">
                      A public resume download will appear on the live page while certificates are enabled.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-qr-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setQrOpen(false)
          }}
        >
          <div className="animate-rise w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="portfolio-qr-title" className="font-display text-base font-bold text-slate-900">
                  Portfolio QR code
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">Scan to open the portfolio page.</p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Close QR code"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>

            {qrError && (
              <div className="mt-4">
                <ErrorBanner message={qrError} />
              </div>
            )}
            {!qrError && qrDataUrl ? (
              <>
                <img
                  src={qrDataUrl}
                  alt={`QR code linking to ${publicUrl}`}
                  className="mx-auto mt-5 h-56 w-56 rounded-xl border border-slate-200 bg-white p-2"
                />
                <p className="mt-3 text-center font-mono text-[11px] break-all text-slate-500">{publicUrl}</p>
                {!portfolio.is_public && (
                  <p className="mt-2 text-center text-[11.5px] text-accent-700">
                    The page is private right now — publish it before sharing this code.
                  </p>
                )}
                <a
                  href={qrDataUrl}
                  download={`proofolio-qr-${portfolio.slug}.png`}
                  className="btn-primary mt-4 w-full"
                >
                  <Download size={15} /> Download PNG
                </a>
              </>
            ) : (
              !qrError && (
                <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
                  <Spinner size={16} /> Generating QR code…
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  )
}
