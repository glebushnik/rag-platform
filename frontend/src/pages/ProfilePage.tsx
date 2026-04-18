import { useEffect, useState } from 'react'
import { User, Mail, Calendar, Save, Lock, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react'
import { profileApi, Profile } from '../api/profile'
import { useAuthStore } from '../store/auth'
import { motion } from 'framer-motion'
import { Skeleton, PageFade } from '../components/Skeleton'

export default function ProfilePage() {
  const { user, setAuth, token, refreshToken } = useAuthStore()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')

  useEffect(() => {
    profileApi.get()
      .then(p => { setProfile(p); setName(p.name || '') })
      .catch(() => {
        if (user) {
          setProfile({ id: user.id, email: user.email, name: user.name, role: user.role, created_at: '' })
          setName(user.name || '')
        }
      })
  }, [])

  const handleSaveName = async () => {
    setSaving(true)
    try {
      const updated = await profileApi.update({ name })
      setProfile(updated)
      if (token && refreshToken && user) {
        setAuth(token, refreshToken, { ...user, name: updated.name })
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch {
      alert('Ошибка сохранения')
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMsg(null)
    setChangingPassword(true)
    try {
      await profileApi.changePassword({ current_password: currentPassword, new_password: newPassword })
      setPasswordMsg({ text: 'Пароль успешно изменён', error: false })
      setCurrentPassword('')
      setNewPassword('')
    } catch (err: any) {
      setPasswordMsg({ text: err.response?.data?.detail || 'Ошибка смены пароля', error: true })
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
      >
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">Профиль</h1>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">Настройки вашего аккаунта</p>
        </div>

        <PageFade
          isLoading={!profile}
          skeleton={
            <div className="space-y-4">
              <Skeleton className="h-48 w-full rounded-2xl" />
              <Skeleton className="h-48 w-full rounded-2xl" />
            </div>
          }
        >
          {/* Avatar + Basic info */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 mb-4">
            <div className="flex items-center gap-5 mb-6">
              <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
                <User size={28} className="text-accent" strokeWidth={1.5} />
              </div>
              <div>
                <p className="font-semibold text-stone-900 dark:text-stone-100">{profile?.name || profile?.email}</p>
                <p className="text-sm text-stone-500 dark:text-stone-400">{profile?.email}</p>
                {profile?.role === 'ADMIN' && (
                  <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold text-accent bg-accent/10 rounded-md uppercase tracking-wider">
                    Администратор
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">Имя</label>
                <div className="flex gap-2">
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="flex-1 px-4 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-600 rounded-xl text-sm text-stone-900 dark:text-stone-100 outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                    placeholder="Ваше имя"
                  />
                  <button
                    onClick={handleSaveName}
                    disabled={saving || name === (profile?.name || '')}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {saved ? <><CheckCircle size={14} /> Сохранено</> : <><Save size={14} /> Сохранить</>}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 px-4 py-3 bg-stone-50 dark:bg-stone-900 rounded-xl">
                <Mail size={14} className="text-stone-400 shrink-0" />
                <div className="flex-1">
                  <p className="text-xs font-medium text-stone-400">Email</p>
                  <p className="text-sm text-stone-700 dark:text-stone-300">{profile?.email}</p>
                </div>
                {profile?.emailVerified === true && (
                  <span className="flex items-center gap-1 text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-1 rounded-lg">
                    <CheckCircle size={12} /> Подтверждён
                  </span>
                )}
                {profile?.emailVerified === false && (
                  <span className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 dark:bg-amber-900/30 px-2 py-1 rounded-lg">
                    <AlertCircle size={12} /> Не подтверждён
                  </span>
                )}
              </div>

              {profile?.emailVerified === false && (
                <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800 rounded-xl">
                  <AlertCircle size={14} className="text-amber-500 shrink-0" />
                  <p className="text-sm text-amber-700 dark:text-amber-300 flex-1">
                    Подтвердите email для полного доступа к платформе
                  </p>
                  <button
                    onClick={async () => {
                      if (!profile?.email) return
                      setResending(true)
                      setResendMsg('')
                      try {
                        await profileApi.resendVerification(profile.email)
                        setResendMsg('Письмо отправлено!')
                      } catch {
                        setResendMsg('Ошибка отправки')
                      } finally {
                        setResending(false)
                      }
                    }}
                    disabled={resending}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-100 dark:bg-amber-800 dark:text-amber-200 rounded-lg hover:bg-amber-200 dark:hover:bg-amber-700 transition-colors disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw size={12} className={resending ? 'animate-spin' : ''} />
                    Отправить повторно
                  </button>
                </div>
              )}
              {resendMsg && (
                <p className={`text-xs px-3 py-1.5 rounded-lg ${
                  resendMsg.includes('Ошибка') ? 'text-red-600 bg-red-50' : 'text-emerald-600 bg-emerald-50'
                }`}>{resendMsg}</p>
              )}

              {profile?.created_at && (
                <div className="flex items-center gap-3 px-4 py-3 bg-stone-50 dark:bg-stone-900 rounded-xl">
                  <Calendar size={14} className="text-stone-400 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-stone-400">Дата регистрации</p>
                    <p className="text-sm text-stone-700 dark:text-stone-300">
                      {new Date(profile.created_at).toLocaleDateString('ru', {
                        day: 'numeric', month: 'long', year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Change password */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6">
            <div className="flex items-center gap-2 mb-5">
              <Lock size={16} className="text-stone-400" strokeWidth={1.8} />
              <h2 className="font-semibold text-stone-900 dark:text-stone-100">Смена пароля</h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
                  Текущий пароль
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-600 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
                  Новый пароль
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-600 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  placeholder="Минимум 6 символов"
                />
              </div>

              {passwordMsg && (
                <p className={`text-sm px-3 py-2 rounded-lg ${
                  passwordMsg.error ? 'text-red-600 bg-red-50' : 'text-emerald-600 bg-emerald-50'
                }`}>
                  {passwordMsg.text}
                </p>
              )}

              <button
                type="submit"
                disabled={changingPassword}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {changingPassword ? (
                  <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  'Изменить пароль'
                )}
              </button>
            </form>
          </div>
        </PageFade>
      </motion.div>
    </div>
  )
}
