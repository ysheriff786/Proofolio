import { Link } from 'react-router-dom'
import { ArrowUpRight, Building2, CalendarDays, FileImage, FileText, Globe2, Lock } from 'lucide-react'
import type { Certificate } from '../lib/types'
import {
  categoryStyle,
  extractionInfo,
  formatDate,
  verificationLabel,
  verificationStyle,
} from '../lib/format'

export default function CertificateCard({ cert }: { cert: Certificate }) {
  const isPdf = cert.mime_type === 'application/pdf'
  const extraction = extractionInfo(cert.extraction_status)
  const skills = cert.skills.slice(0, 4)

  return (
    <article className="card group flex flex-col p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_18px_40px_-22px_rgba(15,157,138,0.35)]">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isPdf ? 'bg-danger-50 text-danger-700' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isPdf ? <FileText size={19} /> : <FileImage size={19} />}
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
          <span className={`chip ${verificationStyle(cert.verification_status)}`}>
            {verificationLabel(cert.verification_status)}
          </span>
        </div>
      </div>

      <Link to={`/app/certificates/${cert.id}`} className="mt-4 block focus-visible:rounded-lg">
        <h3 className="font-display line-clamp-2 text-[15px] leading-snug font-semibold text-slate-900 transition group-hover:text-brand-700">
          {cert.title}
        </h3>
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500">
        {cert.organization && (
          <span className="inline-flex items-center gap-1.5">
            <Building2 size={13} /> {cert.organization}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays size={13} /> {formatDate(cert.issue_date)}
        </span>
      </div>

      {skills.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <span key={skill.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11.5px] font-medium text-slate-600">
              {skill.name}
            </span>
          ))}
          {cert.skills.length > skills.length && (
            <span className="rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-slate-400">
              +{cert.skills.length - skills.length}
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-2">
          <span className={`chip ${extraction.style}`}>{extraction.label}</span>
          <span
            className={`inline-flex items-center gap-1 text-[11.5px] font-medium ${
              cert.is_public ? 'text-brand-600' : 'text-slate-400'
            }`}
            title={cert.is_public ? 'Visible on your public portfolio if selected' : 'Private — hidden from public portfolio'}
          >
            {cert.is_public ? <Globe2 size={13} /> : <Lock size={13} />}
            {cert.is_public ? 'Public' : 'Private'}
          </span>
        </div>
        <Link
          to={`/app/certificates/${cert.id}`}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:text-brand-800"
        >
          Open <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  )
}
