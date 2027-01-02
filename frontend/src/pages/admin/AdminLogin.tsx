import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react'
import { ErrorBanner, Spinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { errorMessage } from '../../lib/api'

export default function AdminLogin() {
  const { adminLogin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await adminLogin(email.trim(), password)
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <section className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-navy-950 p-10 text-white lg:flex xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              'radial-gradient(560px 380px at 15% 10%, rgba(15,157,138,0.35), transparent 62%), radial-gradient(480px 340px at 92% 92%, rgba(244,185,66,0.22), transparent 62%)',
          }}
        />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-400 text-navy-950 shadow-lg">
            <ShieldCheck size={22} strokeWidth={2.4} />
          </span>
          <div>
            <p className="font-display text-xl font-bold tracking-tight">
              Proof<span className="text-brand-300">olio</span>
            </p>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-accent-300 uppercase">Admin console</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-display text-[34px] leading-[1.15] font-bold tracking-tight text-white xl:text-[40px]">
            Platform oversight, <span className="text-brand-300">without the noise.</span>
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            Monitor real student metrics, manage account access and review an auditable record of every administrative
            action.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" /> Live counts from the database — no mock rows
            </li>
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-400" /> Suspend or reactivate with confirmation and
              audit trails
            </li>
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> Suspended accounts are blocked on every
              request
            </li>
          </ul>
        </div>

        <p className="relative text-xs leading-relaxed text-slate-500">
          Administrator accounts are provisioned from the server CLI. There is no public admin sign-up.
        </p>
      </section>

      <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-accent-400">
              <ShieldCheck size={21} />
            </span>
            <div>
              <p className="font-display text-lg font-bold text-slate-900">
                Proof<span className="text-brand-600">olio</span>
              </p>
              <p className="text-[10.5px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Admin console</p>
            </div>
          </div>

          <h1 className="font-display text-[26px] font-bold tracking-tight text-slate-900 sm:text-[30px]">
            Admin sign in
          </h1>
          <p className="mt-2 mb-7 text-sm leading-relaxed text-slate-500">
            Use your administrator credentials. Student accounts cannot access this portal.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && <ErrorBanner message={error} />}

            <div>
              <label htmlFor="admin-email" className="label">
                Admin email
              </label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@proofolio.app"
                  className="input pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="label">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="input pr-11 pl-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-primary mt-1 w-full">
              {busy ? <Spinner size={16} /> : <ArrowRight size={16} />}
              {busy ? 'Signing in…' : 'Sign in to admin'}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-slate-600">
            Not an administrator?{' '}
            <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
              Student sign in
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}
