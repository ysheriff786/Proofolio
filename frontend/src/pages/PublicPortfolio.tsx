import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Award,
  Briefcase,
  CalendarDays,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  GraduationCap,
  Info,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { api, apiUrl, errorMessage } from '../lib/api'
import type { PublicPortfolio as PublicPortfolioData } from '../lib/types'
import { categoryStyle, formatDate, initials, verificationLabel, verificationStyle } from '../lib/format'
import { ErrorBanner, FullPageLoader } from '../components/ui'

type Cert = PublicPortfolioData['certificates'][number]

export default function PublicPortfolio() {
  const { slug = '' } = useParams()
  const [data, setData] = useState<PublicPortfolioData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  const [previewCert, setPreviewCert] = useState<Cert | null>(null)
  const [fileUrl, setFileUrl] = useState('')
  const [fileLoading, setFileLoading] = useState(false)
  const [fileError, setFileError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    setNotFound(false)
    try {
      setData(await api.get<PublicPortfolioData>(`/api/portfolio/public/${encodeURIComponent(slug)}`))
    } catch (err) {
      if (err instanceof Error && 'status' in err && (err as { status?: number }).status === 404) {
        setNotFound(true)
      } else {
        setError(errorMessage(err))
      }
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!previewCert) return
    let active = true
    setFileUrl('')
    setFileError('')
    setFileLoading(true)
    api
      .get<{ url: string; expires_in: number }>(
        `/api/portfolio/public/${encodeURIComponent(slug)}/certificates/${previewCert.id}/file-url`,
      )
      .then((res) => {
        if (active) setFileUrl(res.url)
      })
      .catch((err) => {
        if (active) setFileError(errorMessage(err))
      })
      .finally(() => {
        if (active) setFileLoading(false)
      })
    return () => {
      active = false
    }
  }, [previewCert, slug])

  useEffect(() => {
    if (!previewCert) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewCert(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewCert])

  if (loading && !data) return <FullPageLoader label="Loading portfolio…" />

  if (notFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="card card-pad w-full max-w-md text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Globe2 size={22} />
          </span>
          <h1 className="font-display text-xl font-bold text-slate-900">Portfolio not available</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            This portfolio link does not exist or its owner has not made it public. If someone shared this link with
            you, ask them to check that their portfolio is published.
          </p>
          <Link to="/login" className="btn-secondary mt-6">
            Go to Proofolio
          </Link>
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      </div>
    )
  }

  if (!data) return null

  const firstName = data.full_name.split(' ')[0]
  const hasEducation = Boolean(data.university || data.degree || data.graduation_year)
  const hasAbout = Boolean(data.career_interests || hasEducation)
  const hasSidebar = Boolean(hasAbout || data.skills.length > 0)
  const hasCerts = data.certificates.length > 0
  const hasTimeline = data.timeline.length > 0

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link to="/login" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Sparkles size={15} />
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-slate-900">Proofolio</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11.5px] font-semibold text-brand-700 ring-1 ring-brand-200">
            <Globe2 size={12} /> Public portfolio
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
        <section className="relative overflow-hidden rounded-3xl bg-navy-900 px-6 py-9 text-white shadow-xl sm:px-10 sm:py-12">
          <div
            className="pointer-events-none absolute inset-0 opacity-80"
            style={{
              background:
                'radial-gradient(600px 260px at 85% 0%, rgba(15,157,138,0.5), transparent 65%), radial-gradient(420px 240px at 0% 100%, rgba(244,185,66,0.28), transparent 70%)',
            }}
            aria-hidden
          />
          <div className="relative">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-accent-400 text-2xl font-bold tracking-wide text-navy-950 shadow-lg shadow-navy-950/30">
                {initials(data.full_name)}
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">{data.full_name}</h1>
                {data.headline && <p className="mt-1.5 text-[15px] leading-relaxed text-white/85">{data.headline}</p>}
                {data.location && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-white/70">
                    <MapPin size={14} /> {data.location}
                  </p>
                )}
              </div>
            </div>

            {data.bio && (
              <p className="mt-6 max-w-2xl text-sm leading-relaxed whitespace-pre-line text-white/85">{data.bio}</p>
            )}

            {(data.github_url || data.linkedin_url || data.has_resume) && (
              <div className="mt-7 flex flex-wrap gap-2">
                {data.github_url && (
                  <a
                    href={data.github_url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15"
                  >
                    <Code2 size={15} /> GitHub <ExternalLink size={12} className="opacity-70" />
                  </a>
                )}
                {data.linkedin_url && (
                  <a
                    href={data.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15"
                  >
                    <Briefcase size={15} /> LinkedIn <ExternalLink size={12} className="opacity-70" />
                  </a>
                )}
                {data.has_resume && (
                  <a
                    href={apiUrl(`/api/portfolio/public/${encodeURIComponent(slug)}/resume`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-accent-400 px-3.5 py-2 text-[13px] font-bold text-navy-950 shadow-sm transition hover:bg-accent-300"
                  >
                    <Download size={15} /> Download resume
                  </a>
                )}
              </div>
            )}

            <div className="mt-7 flex flex-wrap gap-2">
              {hasCerts && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 ring-1 ring-white/15">
                  <Award size={13} /> {data.certificates.length} certificate
                  {data.certificates.length === 1 ? '' : 's'}
                </span>
              )}
              {data.skills.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 ring-1 ring-white/15">
                  <Sparkles size={13} /> {data.skills.length} skill{data.skills.length === 1 ? '' : 's'} evidenced
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 ring-1 ring-white/15">
                Updated {formatDate(data.updated_at)}
              </span>
            </div>
          </div>
        </section>

        <div
          className={
            hasCerts || hasTimeline || hasSidebar
              ? 'mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]'
              : 'mt-8'
          }
        >
          <div className="min-w-0 space-y-8">
            {hasCerts && (
              <section aria-labelledby="public-certs-heading">
                <div className="mb-4">
                  <h2 id="public-certs-heading" className="font-display text-lg font-bold tracking-tight text-slate-900">
                    Certificates &amp; achievements
                  </h2>
                  <p className="mt-0.5 text-[13px] text-slate-500">
                    Shared publicly by {firstName}. Select a certificate to view its document.
                  </p>
                </div>

                <ol className="space-y-4">
                  {data.certificates.map((cert) => (
                    <li key={cert.id} className="card card-pad">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
                            <span className={`chip ${verificationStyle(cert.verification_status)}`}>
                              <ShieldCheck size={12} />
                              {verificationLabel(cert.verification_status)}
                            </span>
                          </div>
                          <h3 className="font-display mt-2.5 text-lg leading-snug font-bold tracking-tight text-slate-900">
                            {cert.title}
                          </h3>
                          <p className="mt-1 text-sm text-slate-500">
                            {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : '']
                              .filter(Boolean)
                              .join(' · ') || 'Issuer not listed'}
                          </p>
                          {cert.description && (
                            <p className="mt-3 text-sm leading-relaxed text-slate-600">{cert.description}</p>
                          )}
                          {cert.skills.length > 0 && (
                            <div className="mt-3.5 flex flex-wrap gap-1.5">
                              {cert.skills.map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewCert(cert)}
                          className="btn-secondary btn-sm shrink-0 self-start"
                          aria-label={`View document for ${cert.title}`}
                        >
                          <FileText size={14} /> View document
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {hasTimeline && (
              <section aria-labelledby="public-timeline-heading">
                <div className="mb-4">
                  <h2 id="public-timeline-heading" className="font-display text-lg font-bold tracking-tight text-slate-900">
                    Timeline
                  </h2>
                  <p className="mt-0.5 text-[13px] text-slate-500">
                    A chronological view of {firstName}&apos;s shared certificates.
                  </p>
                </div>
                <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
                  {data.timeline.map((item, index) => (
                    <li key={`${item.title}-${index}`} className="relative">
                      <span
                        className="absolute top-1.5 -left-[31px] h-3 w-3 rounded-full border-2 border-white bg-brand-600 shadow"
                        aria-hidden
                      />
                      <div className="card p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`chip ${categoryStyle(item.category)}`}>{item.category}</span>
                          {item.issue_date && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <CalendarDays size={12} /> {formatDate(item.issue_date)}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900">{item.title}</p>
                        {item.organization && <p className="mt-0.5 text-xs text-slate-500">{item.organization}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          {(hasSidebar || data.disclaimer) && (
            <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
              {hasAbout && (
                <section className="card card-pad" aria-labelledby="public-about-heading">
                  <h2 id="public-about-heading" className="section-title mb-3">
                    About &amp; education
                  </h2>
                  {hasEducation && (
                    <dl className="space-y-3">
                      {data.university && (
                        <div className="flex items-start gap-2.5">
                          <GraduationCap size={16} className="mt-0.5 shrink-0 text-brand-600" />
                          <div>
                            <dt className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                              University
                            </dt>
                            <dd className="text-sm font-semibold text-slate-900">{data.university}</dd>
                            {(data.degree || data.graduation_year) && (
                              <dd className="mt-0.5 text-xs text-slate-500">
                                {[data.degree, data.graduation_year ? `Class of ${data.graduation_year}` : '']
                                  .filter(Boolean)
                                  .join(' · ')}
                              </dd>
                            )}
                          </div>
                        </div>
                      )}
                      {!data.university && (data.degree || data.graduation_year) && (
                        <div className="flex items-start gap-2.5">
                          <GraduationCap size={16} className="mt-0.5 shrink-0 text-brand-600" />
                          <div>
                            <dt className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">Education</dt>
                            <dd className="text-sm font-semibold text-slate-900">
                              {[data.degree, data.graduation_year ? `Class of ${data.graduation_year}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </dd>
                          </div>
                        </div>
                      )}
                    </dl>
                  )}
                  {data.career_interests && (
                    <div className={hasEducation ? 'mt-4 border-t border-slate-100 pt-4' : undefined}>
                      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                        <Briefcase size={12} /> Career interests
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-slate-700">
                        {data.career_interests}
                      </p>
                    </div>
                  )}
                </section>
              )}

              {data.skills.length > 0 && (
                <section className="card card-pad" aria-labelledby="public-skills-heading">
                  <h2 id="public-skills-heading" className="section-title mb-1">
                    Skills evidenced
                  </h2>
                  <p className="muted mb-4 text-[13px]">
                    Derived from {firstName}&apos;s shared certificates. Counts show how many certificates mention each
                    skill.
                  </p>
                  <ul className="space-y-2">
                    {data.skills.map((skill) => (
                      <li
                        key={skill.name}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">{skill.name}</p>
                          <p className="text-[11.5px] text-slate-400">{skill.category}</p>
                        </div>
                        <span className="chip shrink-0 bg-brand-50 text-brand-700 ring-1 ring-brand-200">
                          {skill.certificate_count} cert{skill.certificate_count === 1 ? '' : 's'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
                <Info size={14} className="mt-0.5 shrink-0" /> {data.disclaimer}
              </p>

              <div className="rounded-xl border border-slate-200 bg-white/70 px-4 py-4 text-center">
                <p className="text-[13px] leading-relaxed text-slate-600">
                  Built with{' '}
                  <Link to="/login" className="font-semibold text-brand-700 hover:underline">
                    Proofolio
                  </Link>{' '}
                  — turn certificates into a verifiable achievement portfolio.
                </p>
              </div>
            </aside>
          )}
        </div>

        {!hasCerts && !hasTimeline && !hasSidebar && (
          <div className="card card-pad mt-8 text-center">
            <p className="text-sm text-slate-500">No sections have been shared on this portfolio yet.</p>
          </div>
        )}
      </main>

      {previewCert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Document preview: ${previewCert.title}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewCert(null)
          }}
        >
          <div className="flex h-full max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{previewCert.title}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">{previewCert.organization}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {fileUrl && (
                  <a
                    href={fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-sm"
                    aria-label="Open document in a new tab"
                  >
                    <ExternalLink size={14} /> Open
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                  aria-label="Close preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex min-h-[50vh] flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
              {fileLoading && <p className="text-sm text-slate-500">Preparing secure preview…</p>}
              {!fileLoading && fileError && (
                <div className="w-full max-w-md">
                  <ErrorBanner message={fileError} />
                </div>
              )}
              {!fileLoading && !fileError && fileUrl && isPreviewable(previewCert, fileUrl) ? (
                <img
                  src={fileUrl}
                  alt={`Certificate document: ${previewCert.title}`}
                  className="max-h-[72vh] w-auto max-w-full rounded-lg bg-white shadow-sm"
                />
              ) : null}
              {!fileLoading && !fileError && fileUrl && !isPreviewable(previewCert, fileUrl) ? (
                <div className="max-w-sm text-center">
                  <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm">
                    <FileText size={22} />
                  </span>
                  <p className="text-sm font-semibold text-slate-900">This document opens in a new tab</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
                    PDF documents cannot be embedded in every browser. Use the open button above.
                  </p>
                  <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="btn-primary btn-sm mt-4">
                    <ExternalLink size={14} /> Open PDF
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// The public payload does not include the original filename/mime type, so the signed URL
// (which ends with the stored file name) decides whether the browser can render it inline.
function isPreviewable(cert: Cert, url: string): boolean {
  const withoutQuery = url.split('?')[0].toLowerCase()
  if (withoutQuery.endsWith('.pdf')) return false
  if (/\.(png|jpe?g|webp|gif)$/.test(withoutQuery)) return true
  return /\.(png|jpe?g|webp|gif)$/.test(cert.title.toLowerCase())
}
