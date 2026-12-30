import { useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  FileImage,
  FileText,
  Info,
  Trash2,
  TriangleAlert,
  UploadCloud,
} from 'lucide-react'
import { api, ApiError, errorMessage } from '../lib/api'
import type { Certificate, ProcessResult } from '../lib/types'
import { CATEGORIES, formatBytes } from '../lib/format'
import { ErrorBanner, PageHeader, Spinner, cx } from '../components/ui'
import { useToast } from '../components/Toast'

const MAX_MB = 10
const ALLOWED = ['.pdf', '.jpg', '.jpeg', '.png']

interface QueueResult {
  fileName: string
  ok: boolean
  certId?: string
  title?: string
  message: string
  manualRequired?: boolean
  duplicate?: boolean
}

function extension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? name.slice(dot).toLowerCase() : ''
}

export default function Upload() {
  const navigate = useNavigate()
  const { push } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [dragActive, setDragActive] = useState(false)
  const [title, setTitle] = useState('')
  const [organization, setOrganization] = useState('')
  const [category, setCategory] = useState('')
  const [issueDate, setIssueDate] = useState('')
  const [description, setDescription] = useState('')
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<{ phase: 'upload' | 'process'; index: number; total: number } | null>(null)
  const [results, setResults] = useState<QueueResult[] | null>(null)

  const addFiles = (incoming: File[]) => {
    const problems: string[] = []
    const accepted: File[] = []
    for (const file of incoming) {
      const ext = extension(file.name)
      if (!ALLOWED.includes(ext)) {
        problems.push(`${file.name}: only PDF, JPG and PNG files are accepted.`)
        continue
      }
      if (file.size === 0) {
        problems.push(`${file.name}: the file is empty.`)
        continue
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        problems.push(`${file.name}: exceeds the ${MAX_MB} MB limit.`)
        continue
      }
      if (files.some((f) => f.name === file.name && f.size === file.size) || accepted.some((f) => f.name === file.name && f.size === file.size)) {
        problems.push(`${file.name}: already in the upload queue.`)
        continue
      }
      accepted.push(file)
    }
    setFileErrors(problems)
    if (accepted.length) setFiles((prev) => [...prev, ...accepted])
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    if (event.dataTransfer.files?.length) addFiles(Array.from(event.dataTransfer.files))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setResults(null)
    if (files.length === 0) {
      setError('Choose at least one certificate file to upload.')
      return
    }
    const collected: QueueResult[] = []
    let navigated = false

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]
      setBusy({ phase: 'upload', index, total: files.length })
      const form = new FormData()
      form.append('file', file)
      if (files.length === 1 && title.trim()) form.append('title', title.trim())
      form.append('organization', organization.trim())
      if (category) form.append('category', category)
      if (issueDate) form.append('issue_date', issueDate)
      form.append('description', description.trim())

      try {
        const cert = await api.post<Certificate>('/api/certificates', form)
        setBusy({ phase: 'process', index, total: files.length })
        let manualRequired = false
        let note = 'Uploaded and details extracted for review.'
        try {
          const processed = await api.post<ProcessResult>(`/api/certificates/${cert.id}/process`)
          manualRequired = processed.manual_required
          note =
            processed.ai_status === 'completed'
              ? 'Uploaded. AI extracted the details for you to review.'
              : processed.manual_required
                ? 'Uploaded. Automatic extraction was limited — please review and complete the details.'
                : 'Uploaded. Extracted the details — please review and confirm.'
        } catch (processErr) {
          manualRequired = true
          note = `Uploaded, but extraction could not run (${errorMessage(processErr)}). You can still fill in the details manually.`
        }
        collected.push({ fileName: file.name, ok: true, certId: cert.id, title: cert.title, message: note, manualRequired })

        if (files.length === 1) {
          navigated = true
          push('Certificate uploaded. Review and confirm the details.', 'success')
          navigate(`/app/certificates/${cert.id}?review=1`)
          break
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'duplicate_file') {
          collected.push({
            fileName: file.name,
            ok: false,
            duplicate: true,
            certId: typeof err.extra.existing_certificate_id === 'string' ? err.extra.existing_certificate_id : undefined,
            message: err.message,
          })
        } else {
          collected.push({ fileName: file.name, ok: false, message: errorMessage(err) })
        }
      }
    }

    setBusy(null)
    if (navigated) return
    setResults(collected)
    const uploaded = collected.filter((r) => r.ok).length
    if (uploaded > 0) {
      push(`${uploaded} certificate${uploaded === 1 ? '' : 's'} uploaded. Open each one to review and confirm.`, 'success')
      setFiles([])
    }
  }

  const disabled = busy !== null

  return (
    <div>
      <PageHeader
        title="Upload Certificate"
        description="Add a PDF, JPG or PNG certificate. Proofolio stores it privately, tries to read the details, and lets you review everything before it counts as confirmed."
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-5">
            <section className="card card-pad">
              <h2 className="section-title mb-1">1. Choose your file{files.length > 1 ? 's' : ''}</h2>
              <p className="muted mb-4">PDF, JPG or PNG · up to {MAX_MB} MB each. You can add several files at once.</p>

              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                className={cx(
                  'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition',
                  dragActive ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50/70 hover:border-brand-300 hover:bg-brand-50/40',
                )}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                  <CloudUpload size={23} />
                </span>
                <p className="font-display mt-4 text-[15px] font-semibold text-slate-900">Drag &amp; drop certificates here</p>
                <p className="muted mt-1">or</p>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => inputRef.current?.click()}
                  className="btn-secondary btn-sm mt-2.5"
                >
                  <UploadCloud size={15} /> Browse files
                </button>
                <input
                  ref={inputRef}
                  id="certificate-file"
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files?.length) addFiles(Array.from(e.target.files))
                    e.target.value = ''
                  }}
                />
              </div>

              {fileErrors.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-xl border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-[13px] text-accent-900">
                  {fileErrors.map((msg) => (
                    <li key={msg} className="flex items-start gap-1.5">
                      <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {msg}
                    </li>
                  ))}
                </ul>
              )}

              {files.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {files.map((file, index) => {
                    const isPdf = extension(file.name) === '.pdf'
                    return (
                      <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                        <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', isPdf ? 'bg-danger-50 text-danger-700' : 'bg-slate-100 text-slate-600')}>
                          {isPdf ? <FileText size={17} /> : <FileImage size={17} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">{file.name}</p>
                          <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${file.name}`}
                          disabled={disabled}
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-danger-50 hover:text-danger-700"
                        >
                          <Trash2 size={16} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="card card-pad">
              <h2 className="section-title mb-1">2. Add what you already know</h2>
              <p className="muted mb-4">
                Optional. These details are saved immediately; extraction results are only suggestions until you confirm them.
              </p>
              <div className="field-grid">
                <div>
                  <label htmlFor="upload-title" className="label">
                    Certificate title
                  </label>
                  <input
                    id="upload-title"
                    type="text"
                    value={title}
                    maxLength={300}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={files.length > 1 ? 'Uses each filename' : 'e.g. Meta Front-End Developer Certificate'}
                    disabled={files.length > 1}
                    className="input"
                  />
                  {files.length > 1 && <p className="mt-1.5 text-xs text-slate-500">With multiple files, each certificate is titled from its filename and refined during review.</p>}
                </div>
                <div>
                  <label htmlFor="upload-org" className="label">
                    Issuing organization
                  </label>
                  <input
                    id="upload-org"
                    type="text"
                    value={organization}
                    maxLength={200}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g. Coursera, IEEE, University"
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="upload-category" className="label">
                    Category
                  </label>
                  <select id="upload-category" value={category} onChange={(e) => setCategory(e.target.value)} className="select">
                    <option value="">Auto / not sure yet</option>
                    {CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="upload-date" className="label">
                    Issue date
                  </label>
                  <input id="upload-date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="input" />
                </div>
              </div>
              <div className="mt-4">
                <label htmlFor="upload-description" className="label">
                  Notes / description
                </label>
                <textarea
                  id="upload-description"
                  value={description}
                  maxLength={4000}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What did you complete, build or learn? Anything useful for your portfolio."
                  className="textarea"
                />
              </div>
            </section>
          </div>

          <div className="space-y-5">
            <section className="card card-pad">
              <h2 className="section-title mb-3">What happens next</h2>
              <ol className="space-y-4">
                {[
                  { step: '1', title: 'Validated & stored privately', text: 'File type and size are checked, duplicates are detected per account, and the document is stored outside the public web root.' },
                  { step: '2', title: 'Text & details extracted', text: 'PDF text layers and OCR (when Tesseract is installed) feed the extraction step. If Gemini is configured, it structures the fields; otherwise a transparent heuristic fallback is used.' },
                  { step: '3', title: 'You review and confirm', text: 'Nothing is marked student-confirmed until you check the review form. AI suggestions never overwrite your judgement silently.' },
                ].map((item) => (
                  <li key={item.step} className="flex gap-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
                      {item.step}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{item.text}</p>
                    </div>
                  </li>
                ))}
              </ol>

              {error && (
                <div className="mt-5">
                  <ErrorBanner message={error} />
                </div>
              )}

              <button type="submit" disabled={disabled || files.length === 0} className="btn-primary mt-6 w-full">
                {disabled ? <Spinner size={16} /> : <UploadCloud size={16} />}
                {disabled && busy
                  ? busy.phase === 'upload'
                    ? `Uploading ${busy.index + 1} of ${busy.total}…`
                    : `Extracting details for file ${busy.index + 1} of ${busy.total}…`
                  : files.length > 1
                    ? `Upload & extract ${files.length} files`
                    : 'Upload & extract details'}
              </button>
              <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500">
                <Info size={13} className="mt-0.5 shrink-0" />
                You can skip extraction entirely — every field can be edited manually on the next screen.
              </p>
            </section>

            {results && results.length > 0 && (
              <section className="card card-pad" aria-live="polite">
                <h2 className="section-title mb-3">Upload results</h2>
                <ul className="space-y-2.5">
                  {results.map((item, index) => (
                    <li
                      key={`${item.fileName}-${index}`}
                      className={cx(
                        'rounded-xl border px-3.5 py-3 text-[13px]',
                        item.ok ? 'border-brand-200 bg-brand-50/60' : 'border-danger-200 bg-danger-50/60',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        {item.ok ? (
                          <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand-600" />
                        ) : (
                          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-danger-600" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">{item.title || item.fileName}</p>
                          <p className="mt-0.5 leading-relaxed text-slate-600">{item.message}</p>
                          {item.certId && (
                            <Link
                              to={`/app/certificates/${item.certId}${item.ok ? '?review=1' : ''}`}
                              className="mt-1.5 inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-800"
                            >
                              {item.duplicate ? 'Open existing certificate' : 'Review & confirm'} <ArrowRight size={14} />
                            </Link>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="prose-note">
              <strong className="font-semibold text-slate-700">Privacy first.</strong> Uploaded documents are served only
              through short-lived signed links to you, and to visitors only when you publish a portfolio and mark that
              certificate public.
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
