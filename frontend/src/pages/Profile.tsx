import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  CheckCircle2,
  GraduationCap,
  Link2,
  Mail,
  MapPin,
  Phone,
  Save,
  Target,
  UserRound,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { CareerRole, Profile as ProfileData } from '../lib/types'
import { initials } from '../lib/format'
import { ErrorBanner, PageHeader, PageSkeleton, ProgressBar, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'

interface FormState {
  full_name: string
  headline: string
  bio: string
  university: string
  degree: string
  graduation_year: string
  location: string
  phone: string
  linkedin_url: string
  github_url: string
  career_interests: string
  target_role_slug: string
}

function formFromProfile(profile: ProfileData): FormState {
  return {
    full_name: profile.full_name,
    headline: profile.headline,
    bio: profile.bio,
    university: profile.university,
    degree: profile.degree,
    graduation_year: profile.graduation_year === null ? '' : String(profile.graduation_year),
    location: profile.location,
    phone: profile.phone,
    linkedin_url: profile.linkedin_url,
    github_url: profile.github_url,
    career_interests: profile.career_interests || '',
    target_role_slug: profile.target_role_slug || '',
  }
}

const COMPLETENESS_FIELDS: Array<{ key: keyof FormState; label: string }> = [
  { key: 'full_name', label: 'Full name' },
  { key: 'headline', label: 'Headline' },
  { key: 'bio', label: 'Short bio' },
  { key: 'university', label: 'University' },
  { key: 'degree', label: 'Degree' },
  { key: 'graduation_year', label: 'Graduation year' },
  { key: 'location', label: 'Location' },
  { key: 'phone', label: 'Phone' },
  { key: 'linkedin_url', label: 'LinkedIn URL' },
  { key: 'github_url', label: 'GitHub URL' },
  { key: 'career_interests', label: 'Career interests' },
  { key: 'target_role_slug', label: 'Target role' },
]

function validSocialUrl(value: string, domain: string): boolean {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    if (parsed.username || parsed.password) return false
    return parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`)
  } catch {
    return false
  }
}

function validUrl(value: string): boolean {
  return value.startsWith('https://') || value.startsWith('http://')
}

export default function Profile() {
  const { refresh } = useAuth()
  const { push } = useToast()

  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [roles, setRoles] = useState<CareerRole[]>([])
  const [form, setForm] = useState<FormState | null>(null)
  const [savedKey, setSavedKey] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [profileData, roleList] = await Promise.all([
        api.get<ProfileData>('/api/profile'),
        api.get<CareerRole[]>('/api/career/roles'),
      ])
      const initial = formFromProfile(profileData)
      setProfile(profileData)
      setRoles(roleList)
      setForm(initial)
      setSavedKey(JSON.stringify(initial))
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const dirty = form !== null && JSON.stringify(form) !== savedKey

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const completeness = useMemo(() => {
    if (!form) return { filled: 0, total: COMPLETENESS_FIELDS.length, percent: 0, missing: [] as string[] }
    const missing = COMPLETENESS_FIELDS.filter((field) => !form[field.key].trim()).map((field) => field.label)
    const filled = COMPLETENESS_FIELDS.length - missing.length
    return {
      filled,
      total: COMPLETENESS_FIELDS.length,
      percent: Math.round((filled / COMPLETENESS_FIELDS.length) * 100),
      missing,
    }
  }, [form])

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!form || saving) return
    setFormError('')

    const fullName = form.full_name.trim()
    if (fullName.length < 2) {
      setFormError('Full name must be at least 2 characters.')
      return
    }
    const linkedin = form.linkedin_url.trim()
    const github = form.github_url.trim()
    if (linkedin && !validUrl(linkedin)) {
      setFormError('LinkedIn URL must start with http:// or https://.')
      return
    }
    if (linkedin && !validSocialUrl(linkedin, 'linkedin.com')) {
      setFormError('LinkedIn URL must point to linkedin.com.')
      return
    }
    if (github && !validUrl(github)) {
      setFormError('GitHub URL must start with http:// or https://.')
      return
    }
    if (github && !validSocialUrl(github, 'github.com')) {
      setFormError('GitHub URL must point to github.com.')
      return
    }
    const yearText = form.graduation_year.trim()
    let graduationYear: number | null = null
    if (yearText) {
      const parsed = Number(yearText)
      if (!Number.isInteger(parsed) || parsed < 1950 || parsed > 2100) {
        setFormError('Graduation year must be a whole year between 1950 and 2100.')
        return
      }
      graduationYear = parsed
    }

    setSaving(true)
    try {
      const saved = await api.put<ProfileData>('/api/profile', {
        full_name: fullName,
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        university: form.university.trim(),
        degree: form.degree.trim(),
        graduation_year: graduationYear,
        location: form.location.trim(),
        phone: form.phone.trim(),
        linkedin_url: linkedin,
        github_url: github,
        career_interests: form.career_interests.trim(),
        target_role_slug: form.target_role_slug || null,
      })
      const next = formFromProfile(saved)
      setProfile(saved)
      setForm(next)
      setSavedKey(JSON.stringify(next))
      await refresh()
      push('Profile saved.', 'success')
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !form) return <PageSkeleton />
  if (loadError && !form) return <ErrorBanner message={loadError} onRetry={() => void load()} />
  if (!form || !profile) return null

  return (
    <div>
      <PageHeader
        title="Student Profile"
        description="The details that power your resume header, portfolio defaults and target-role context. Only you can see your contact details unless you add them to a public resume."
        actions={
          <>
            {dirty && (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-700">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-500" /> Unsaved changes
              </span>
            )}
            <button type="submit" form="profile-form" disabled={saving || !dirty} className="btn-primary">
              {saving ? <Spinner size={16} /> : <Save size={16} />}
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </>
        }
      />

      {formError && (
        <div className="mb-5">
          <ErrorBanner message={formError} />
        </div>
      )}

      <form id="profile-form" onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <section className="card card-pad" aria-labelledby="profile-basic-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <UserRound size={18} />
              </span>
              <div>
                <h2 id="profile-basic-heading" className="section-title">
                  Basic information
                </h2>
                <p className="text-xs text-slate-500">How you appear across Proofolio.</p>
              </div>
            </div>

            <div className="field-grid">
              <div>
                <label htmlFor="profile-name" className="label">
                  Full name
                </label>
                <input
                  id="profile-name"
                  value={form.full_name}
                  onChange={(e) => setField('full_name', e.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="profile-email" className="label">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <input id="profile-email" value={profile.email} disabled readOnly className="input pl-10" />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Your sign-in email cannot be changed here.</p>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="profile-headline" className="label mb-0">
                  Headline
                </label>
                <span className="text-xs text-slate-400">{form.headline.length}/140</span>
              </div>
              <input
                id="profile-headline"
                value={form.headline}
                onChange={(e) => setField('headline', e.target.value)}
                maxLength={140}
                placeholder="e.g. Computer Science student · aspiring data analyst"
                className="input"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Used in your resume header and as the default headline for your portfolio.
              </p>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="profile-bio" className="label mb-0">
                  Short bio
                </label>
                <span className="text-xs text-slate-400">{form.bio.length}/1500</span>
              </div>
              <textarea
                id="profile-bio"
                value={form.bio}
                onChange={(e) => setField('bio', e.target.value)}
                maxLength={1500}
                rows={4}
                placeholder="A few sentences about your studies, interests and what you are building toward."
                className="textarea"
              />
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="profile-education-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <GraduationCap size={18} />
              </span>
              <div>
                <h2 id="profile-education-heading" className="section-title">
                  Education
                </h2>
                <p className="text-xs text-slate-500">Used in the factual summary of your resume draft.</p>
              </div>
            </div>

            <div className="field-grid">
              <div>
                <label htmlFor="profile-university" className="label">
                  University or institution
                </label>
                <input
                  id="profile-university"
                  value={form.university}
                  onChange={(e) => setField('university', e.target.value)}
                  maxLength={160}
                  placeholder="e.g. University of Lagos"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="profile-degree" className="label">
                  Degree or programme
                </label>
                <input
                  id="profile-degree"
                  value={form.degree}
                  onChange={(e) => setField('degree', e.target.value)}
                  maxLength={160}
                  placeholder="e.g. BSc Computer Science"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="profile-year" className="label">
                  Graduation year
                </label>
                <input
                  id="profile-year"
                  type="number"
                  inputMode="numeric"
                  min={1950}
                  max={2100}
                  step={1}
                  value={form.graduation_year}
                  onChange={(e) => setField('graduation_year', e.target.value)}
                  placeholder="e.g. 2027"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="profile-location" className="label">
                  Location
                </label>
                <input
                  id="profile-location"
                  value={form.location}
                  onChange={(e) => setField('location', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Lagos, Nigeria"
                  autoComplete="address-level2"
                  className="input"
                />
              </div>
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="profile-links-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <Link2 size={18} />
              </span>
              <div>
                <h2 id="profile-links-heading" className="section-title">
                  Contact &amp; links
                </h2>
                <p className="text-xs text-slate-500">Shown in your resume header and PDF export.</p>
              </div>
            </div>

            <div className="field-grid">
              <div>
                <label htmlFor="profile-phone" className="label">
                  Phone <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <div className="relative">
                  <Phone
                    size={16}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="profile-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    maxLength={40}
                    autoComplete="tel"
                    placeholder="+234 800 000 0000"
                    className="input pl-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="profile-linkedin" className="label">
                  LinkedIn URL <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="profile-linkedin"
                  type="url"
                  value={form.linkedin_url}
                  onChange={(e) => setField('linkedin_url', e.target.value)}
                  maxLength={300}
                  placeholder="https://www.linkedin.com/in/your-name"
                  className="input"
                />
                <p className="mt-1.5 text-xs text-slate-500">Must be a linkedin.com URL.</p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="profile-github" className="label">
                  GitHub URL <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="profile-github"
                  type="url"
                  value={form.github_url}
                  onChange={(e) => setField('github_url', e.target.value)}
                  maxLength={300}
                  placeholder="https://github.com/your-username"
                  className="input"
                />
                <p className="mt-1.5 text-xs text-slate-500">Must be a github.com URL starting with http:// or https://.</p>
              </div>
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="profile-career-heading">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900/5 text-navy-800">
                <Target size={18} />
              </span>
              <div>
                <h2 id="profile-career-heading" className="section-title">
                  Career focus
                </h2>
                <p className="text-xs text-slate-500">
                  Used as aspirational context in your resume summary and as the default role for analysis.
                </p>
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="profile-interests" className="label">
                Career interests <span className="font-normal text-slate-400">(shown on public portfolio)</span>
              </label>
              <textarea
                id="profile-interests"
                value={form.career_interests}
                onChange={(e) => setField('career_interests', e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="e.g. Data analysis, cloud security, product engineering"
                className="textarea"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Aspirational areas you want to grow into — not a claim of proficiency.
              </p>
            </div>

            <label htmlFor="profile-target-role" className="label">
              Target role
            </label>
            <select
              id="profile-target-role"
              value={form.target_role_slug}
              onChange={(e) => setField('target_role_slug', e.target.value)}
              className="select sm:max-w-md"
            >
              <option value="">No target role selected</option>
              {roles.map((role) => (
                <option key={role.id} value={role.slug}>
                  {role.name}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Choosing a role here does not claim you have its skills — run the{' '}
              <a href="/app/career" className="font-semibold text-brand-700 hover:underline">
                Career Gap Analyzer
              </a>{' '}
              to see which required skills your certificates support.
            </p>
          </section>

          <div className="flex items-center justify-end gap-3">
            {dirty && <span className="text-[13px] font-medium text-accent-700">Unsaved changes</span>}
            <button type="submit" disabled={saving || !dirty} className="btn-primary">
              {saving ? <Spinner size={16} /> : <Save size={16} />}
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <section className="card overflow-hidden" aria-labelledby="profile-summary-card">
            <div
              className="px-6 pt-6 pb-5 text-white"
              style={{ background: 'linear-gradient(135deg,#14213D 0%,#1c2e4f 55%,#0d7f71 100%)' }}
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-lg font-bold tracking-wide ring-1 ring-white/20">
                  {initials(form.full_name || profile.email)}
                </span>
                <div className="min-w-0">
                  <p id="profile-summary-card" className="font-display truncate text-base font-semibold">
                    {form.full_name.trim() || 'Your name'}
                  </p>
                  <p className="truncate text-xs text-white/75">{profile.email}</p>
                </div>
              </div>
              <p className="mt-4 line-clamp-2 text-[13px] leading-relaxed text-white/85">
                {form.headline.trim() || 'Add a headline so people know what you are focused on.'}
              </p>
              {form.location.trim() && (
                <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-white/75">
                  <MapPin size={13} /> {form.location.trim()}
                </p>
              )}
              {profile.is_demo && (
                <p className="mt-3 inline-flex rounded-full bg-accent-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-accent-200 ring-1 ring-accent-300/30">
                  Demo profile · sample data
                </p>
              )}
            </div>

            <div className="p-5 sm:p-6">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Profile completeness</h3>
                <span className="text-sm font-bold text-brand-700">{completeness.percent}%</span>
              </div>
              <ProgressBar value={completeness.percent} tone={completeness.percent >= 80 ? 'teal' : 'brand'} />
              <p className="mt-2 text-xs text-slate-500">
                {completeness.filled} of {completeness.total} fields completed. A fuller profile makes your resume and
                portfolio stronger.
              </p>

              {completeness.missing.length > 0 ? (
                <ul className="mt-4 space-y-1.5">
                  {completeness.missing.map((label) => (
                    <li key={label} className="flex items-center gap-2 text-[13px] text-slate-500">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" /> {label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 flex items-center gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] font-medium text-brand-800 ring-1 ring-brand-200">
                  <CheckCircle2 size={16} className="shrink-0" /> Every profile field is complete.
                </p>
              )}
            </div>
          </section>

          <p className={cx('rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500')}>
            Your email is never shown on your public portfolio. Phone and links appear only in resume drafts and PDFs you
            choose to download.
          </p>
        </aside>
      </form>
    </div>
  )
}
