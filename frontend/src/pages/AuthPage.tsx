import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import api from '../api/client'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [form, setForm] = useState({ email: '', password: '', name: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true)
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register'
      const payload = mode === 'login' ? { email: form.email, password: form.password } : form
      const { data } = await api.post(endpoint, payload)
      setAuth(data.accessToken, data.refreshToken, data.user)
      navigate('/')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Ошибка входа')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-[100dvh]">
      {/* Left brand panel */}
      <div className="hidden lg:flex lg:w-[45%] bg-stone-900 relative overflow-hidden items-end p-12">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/40 via-stone-900 to-stone-950" />
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-emerald-500/5 rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
          className="relative z-10 max-w-md"
        >
          <span className="text-3xl font-bold tracking-tight text-white">
            Growin<span className="text-emerald-400">AI</span>
          </span>
          <p className="mt-6 text-lg text-stone-400 leading-relaxed">
            Платформа для автоматической генерации персонализированных обучающих курсов на основе ваших источников знаний
          </p>
          <div className="mt-8 flex gap-6">
            <div>
              <p className="text-2xl font-bold text-white tracking-tight">RAG</p>
              <p className="text-xs text-stone-500 mt-1">Архитектура</p>
            </div>
            <div className="w-px bg-stone-800" />
            <div>
              <p className="text-2xl font-bold text-white tracking-tight">LLM</p>
              <p className="text-xs text-stone-500 mt-1">Генерация</p>
            </div>
            <div className="w-px bg-stone-800" />
            <div>
              <p className="text-2xl font-bold text-white tracking-tight">FAISS</p>
              <p className="text-xs text-stone-500 mt-1">Поиск</p>
            </div>
          </div>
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
            <span className="text-2xl font-bold tracking-tight text-stone-900">
              Growin<span className="text-accent">AI</span>
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {mode === 'login' ? 'Вход в аккаунт' : 'Создание аккаунта'}
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            {mode === 'login'
              ? 'Войдите для доступа к платформе'
              : 'Зарегистрируйтесь для начала работы'}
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
        </motion.div>
      </div>
    </div>
  )
}
