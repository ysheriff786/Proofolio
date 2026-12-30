import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail, PlayCircle } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import { ErrorBanner, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api, errorMessage } from '../lib/api'

export default function Login() {
  const { login, demoLogin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null)
  const [demoEnabled, setDemoEnabled] = useState(false)

  useEffect(() => {
    let active = true
    api.get<{ demo_mode: boolean }>('/api/health')
      .then((h) => { if (active) setDemoEnabled(Boolean(h.demo_mode)) })
      .catch(() => { /* demo stays hidden when health is unavailable */ })
    return () => { active = false }
  }, [])

  const from = (location.state as { from?: string } | null)?.from || '/app'

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy('form')
    try {
      await login(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const handleDemo = async () => {
    setError('')
    setBusy('demo')
    try {
      await demoLogin()
      navigate('/app', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to open your certificate locker, skills and career insights.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <ErrorBanner message={error} />}

        <div>
          <label htmlFor="login-email" className="label">
            Email address
          </label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="input pl-10"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="label">
            Password
          </label>
          <div className="relative">
            <Lock size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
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

        <button type="submit" disabled={busy !== null} className="btn-primary mt-1 w-full">
          {busy === 'form' ? <Spinner size={16} /> : <ArrowRight size={16} />}
          {busy === 'form' ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      {demoEnabled && (
        <>
          <div className="my-6 flex items-center gap-3 text-[11.5px] font-semibold tracking-wider text-slate-400 uppercase">
            <span className="h-px flex-1 bg-slate-200" /> or explore first <span className="h-px flex-1 bg-slate-200" />
          </div>
          <button type="button" onClick={handleDemo} disabled={busy !== null} className="btn-secondary w-full">
            {busy === 'demo' ? <Spinner size={16} /> : <PlayCircle size={17} className="text-brand-600" />}
            {busy === 'demo' ? 'Opening demo workspace…' : 'Try the demo workspace'}
          </button>
          <p className="mt-2.5 text-center text-xs leading-relaxed text-slate-500">
            Demo accounts use clearly labelled sample records, not real achievements.
          </p>
        </>
      )}

      <p className="mt-7 text-center text-sm text-slate-600">
        New to Proofolio?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
