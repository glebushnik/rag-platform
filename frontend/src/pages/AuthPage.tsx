import { useState, useEffect } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import api from '../api/client'
import { motion } from 'framer-motion'
import { ArrowRight, BookOpen, Sparkles, Users, CheckCircle, XCircle, Mail, RefreshCw } from 'lucide-react'

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [form, setForm] = useState({ email: '', password: '', name: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Email verification state
  const [verifyStatus, setVerifyStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle')
  const [verifyMsg, setVerifyMsg] = useState('')
  const [showVerifyBanner, setShowVerifyBanner] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendEmail, setResendEmail] = useState('')

  // Handle ?verify=TOKEN from email link
  useEffect(() => {
    const token = searchParams.get('verify')
    if (token) {
      setVerifyStatus('verifying')
      api.get(`/email/verify/${token}`)
        .then(() => {
          setVerifyStatus('success')
          setVerifyMsg('Email успешно подтверждён! Теперь вы можете войти.')
          setSearchParams({}, { replace: true })
        })
        .catch((err: any) => {
          setVerifyStatus('error')
          setVerifyMsg(err.response?.data?.detail || 'Не удалось подтвердить email')
          setSearchParams({}, { replace: true })
        })
    }
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true)
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register'
      const payload = mode === 'login' ? { email: form.email, password: form.password } : form
      const { data } = await api.post(endpoint, payload)
      setAuth(data.accessToken, data.refreshToken, data.user)
      if (mode === 'register') {
        setShowVerifyBanner(true)
        setResendEmail(form.email)
      }
      navigate('/')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Ошибка входа')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!resendEmail) return
    setResending(true)
    try {
      await api.post('/email/resend-verification', { email: resendEmail })
      setVerifyMsg('Письмо отправлено повторно!')
      setVerifyStatus('success')
    } catch {
      setVerifyMsg('Не удалось отправить письмо')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="flex min-h-[100dvh]">
      {/* Left brand panel */}
      <div className="hidden lg:flex lg:w-[45%] bg-stone-900 relative overflow-hidden items-end p-12">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/40 via-stone-900 to-stone-950" />
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-emerald-500/5 rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-emerald-500/3 rounded-full translate-y-1/3 -translate-x-1/4 blur-3xl" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
          className="relative z-10 max-w-md"
        >
          <Link to="/landing" className="inline-block">
            <span className="text-3xl font-bold tracking-tight text-white">
              Growin<span className="text-emerald-400">AI</span>
            </span>
          </Link>
          <h2 className="mt-8 text-2xl font-bold tracking-tight text-white leading-snug">
            Превращайте знания<br />в обучающие курсы<br />за считанные минуты
          </h2>
          <p className="mt-4 text-stone-400 leading-relaxed">
            Загрузите материалы — получите структурированную программу обучения, адаптированную под ваши задачи.
          </p>
          <div className="mt-8 space-y-3">
            {[
              { icon: BookOpen, text: 'Более 10 000 созданных курсов' },
              { icon: Sparkles, text: 'Генерация за 2 минуты' },
              { icon: Users, text: 'Сообщество авторов курсов' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0">
                  <item.icon size={14} className="text-emerald-400" />
                </div>
                <span className="text-sm text-stone-300">{item.text}</span>
              </div>
            ))}
          </div>
          <Link
            to="/landing"
            className="inline-flex items-center gap-1.5 mt-8 text-sm text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            Узнать больше о GrowinAI <ArrowRight size={14} />
          </Link>
        </motion.div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.32, 0.72, 0, 1] }}
          className="w-full max-w-sm"
        >
          <div className="lg:hidden mb-8">
            <Link to="/landing">
              <span className="text-2xl font-bold tracking-tight text-stone-900">
                Growin<span className="text-accent">AI</span>
              </span>
            </Link>
          </div>

          {/* Verification status banner */}
          {verifyStatus === 'verifying' && (
            <div className="mb-6 flex items-center gap-3 px-4 py-3 bg-blue-50 border border-blue-100 rounded-xl">
              <span className="h-4 w-4 border-2 border-blue-300 border-t-blue-600 rounded-full animate-spin shrink-0" />
              <p className="text-sm text-blue-700">Подтверждаем ваш email...</p>
            </div>
          )}
          {verifyStatus === 'success' && (
            <div className="mb-6 flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-xl">
              <CheckCircle size={16} className="text-emerald-500 shrink-0" />
              <p className="text-sm text-emerald-700">{verifyMsg}</p>
            </div>
          )}
          {verifyStatus === 'error' && (
            <div className="mb-6 space-y-3">
              <div className="flex items-center gap-3 px-4 py-3 bg-red-50 border border-red-100 rounded-xl">
                <XCircle size={16} className="text-red-500 shrink-0" />
                <p className="text-sm text-red-700">{verifyMsg}</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={resendEmail}
                  onChange={e => setResendEmail(e.target.value)}
                  placeholder="Введите email для повторной отправки"
                  className="flex-1 px-3 py-2 bg-white border border-stone-200 rounded-xl text-sm outline-none focus:border-accent"
                />
                <button
                  onClick={handleResend}
                  disabled={resending || !resendEmail}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-accent bg-accent/10 rounded-xl hover:bg-accent/20 transition-colors disabled:opacity-50"
                >
                  <RefreshCw size={14} className={resending ? 'animate-spin' : ''} />
                  Отправить
                </button>
              </div>
            </div>
          )}

          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {mode === 'login' ? 'Вход в аккаунт' : 'Создание аккаунта'}
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            {mode === 'login'
              ? 'Войдите, чтобы продолжить работу с курсами'
              : 'Создайте аккаунт и начните обучение'}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-stone-500 mb-1.5">Имя</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  placeholder="Введите имя"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-500 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                className="w-full px-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-500 mb-1.5">Пароль</label>
              <input
                type="password"
                required
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                className="w-full px-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                placeholder="Минимум 6 символов"
              />
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-accent text-white text-sm font-medium rounded-xl transition-all hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-500">
            {mode === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}
            {' '}
            <button
              onClick={() => setMode(m => m === 'login' ? 'register' : 'login')}
              className="text-accent font-medium hover:underline underline-offset-2"
            >
              {mode === 'login' ? 'Создать' : 'Войти'}
            </button>
          </p>

          <div className="mt-4 text-center lg:hidden">
            <Link
              to="/landing"
              className="text-xs text-stone-400 hover:text-accent transition-colors"
            >
              Узнать больше о GrowinAI
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
