import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus, Trash2, BookOpen, ArrowRight, X, Search, Wrench, GraduationCap, Zap,
  Star, FileText, Brain, List, BookMarked, PenTool, Check, AlertTriangle,
} from 'lucide-react'
import { coursesApi, Course, Direction, Tone } from '../api/courses'
import { sourcesApi, Source } from '../api/sources'
import { motion, AnimatePresence } from 'framer-motion'
import { CardSkeleton, PageFade } from '../components/Skeleton'

function ConfirmDeleteModal({
  course,
  onConfirm,
  onCancel,
}: {
  course: Course
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(15, 15, 20, 0.35)', backdropFilter: 'blur(6px)' }}
        onClick={onCancel}
      >
        <motion.div
          key="modal"
          initial={{ opacity: 0, scale: 0.93, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.93, y: 16 }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
          onClick={e => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl p-6"
          style={{
            background: 'rgba(255,255,255,0.72)',
            backdropFilter: 'blur(24px) saturate(180%)',
            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
            border: '1px solid rgba(255,255,255,0.5)',
            boxShadow: '0 20px 60px rgba(108,127,216,0.15), 0 1px 0 rgba(255,255,255,0.9) inset',
          }}
        >
          {/* Icon */}
          <div className="flex justify-center mb-5">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(239,68,68,0.1)' }}>
              <AlertTriangle size={26} className="text-red-500" strokeWidth={1.8} />
            </div>
          </div>

          {/* Text */}
          <h2 className="text-base font-bold text-center text-stone-900 mb-2 tracking-tight">
            Удалить курс?
          </h2>
          <p className="text-sm text-center text-stone-500 leading-relaxed mb-1">
            Курс будет удалён безвозвратно:
          </p>
          <p className="text-sm text-center font-semibold text-stone-800 mb-6 line-clamp-2 px-2">
            «{course.title}»
          </p>

          {/* Buttons */}
          <div className="flex gap-2.5">
            <button
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium text-stone-600 transition-all"
              style={{
                background: 'rgba(120,113,108,0.08)',
                border: '1px solid rgba(120,113,108,0.15)',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(120,113,108,0.14)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'rgba(120,113,108,0.08)')}
            >
              Отмена
            </button>
            <button
              onClick={onConfirm}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all active:scale-[0.97]"
              style={{
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
              }}
              onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 6px 20px rgba(239,68,68,0.45)')}
              onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 4px 14px rgba(239,68,68,0.35)')}
            >
              Удалить
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

const DIRECTION_ICONS: Record<string, any> = {
  'general': BookOpen,
  'deep-dive': Search,
  'practical': Wrench,
  'exam-prep': GraduationCap,
  'quick-start': Zap,
}

const PIPELINE_STEPS = [
  { step: 1, label: 'Поиск', icon: Search },
  { step: 2, label: 'Анализ', icon: FileText },
  { step: 3, label: 'План', icon: List },
  { step: 4, label: 'Подбор', icon: BookMarked },
  { step: 5, label: 'Уроки', icon: PenTool },
]

function GenerationPipeline({ currentStep }: { currentStep: number | null | undefined }) {
  const step = currentStep || 0

  return (
    <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-700">
      <div className="flex items-center justify-between gap-1">
        {PIPELINE_STEPS.map((ps, i) => {
          const Icon = ps.icon
          const isDone = step > ps.step
          const isActive = step === ps.step
          const isPending = step < ps.step

          return (
            <div key={ps.step} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-500 ${
                    isDone
                      ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600'
                      : isActive
                        ? 'bg-accent/15 text-accent shadow-sm shadow-accent/20'
                        : 'bg-stone-100 dark:bg-stone-700 text-stone-300 dark:text-stone-500'
                  }`}
                >
                  {isDone ? (
                    <Check size={13} strokeWidth={2.5} />
                  ) : (
                    <Icon size={13} strokeWidth={isActive ? 2.2 : 1.8} />
                  )}
                  {isActive && (
                    <span className="absolute inset-0 rounded-lg border-2 border-accent/30 animate-pulse" />
                  )}
                </div>
                <span className={`text-[9px] font-medium leading-none transition-colors ${
                  isDone ? 'text-emerald-600' : isActive ? 'text-accent' : 'text-stone-300 dark:text-stone-500'
                }`}>
                  {ps.label}
                </span>
              </div>
              {i < PIPELINE_STEPS.length - 1 && (
                <div className="flex-1 mx-1 mt-[-14px]">
                  <div className="h-0.5 rounded-full bg-stone-100 dark:bg-stone-700 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: isDone ? '100%' : isActive ? '50%' : '0%',
                        background: isDone
                          ? 'rgb(16 185 129)'
                          : 'linear-gradient(90deg, rgb(108 127 216) 0%, transparent 100%)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CourseCard({
  course, isFavorite, onToggleFavorite, onDelete, index,
}: {
  course: Course
  isFavorite: boolean
  onToggleFavorite: () => void
  onDelete: () => void
  index: number
}) {
  const isGenerating = course.status === 'generating'
  const isReady = course.status === 'ready'
  const isError = course.status === 'error'

  const modulesCount = course.content?.modules?.length || 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
      className={`bg-white dark:bg-stone-800 rounded-2xl border p-5 flex flex-col transition-all hover:shadow-md group ${
        isGenerating
          ? 'border-accent/20 dark:border-accent/20'
          : isError
            ? 'border-red-200 dark:border-red-800/40'
            : 'border-stone-200 dark:border-stone-700'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2 rounded-lg ${
          isGenerating
            ? 'bg-accent/10'
            : isError
              ? 'bg-red-50 dark:bg-red-900/20'
              : 'bg-accent/10'
        }`}>
          {isGenerating ? (
            <Brain size={16} className="text-accent animate-pulse" strokeWidth={1.8} />
          ) : (
            <BookOpen
              size={16}
              className={isError ? 'text-red-400' : 'text-accent'}
              strokeWidth={1.8}
            />
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleFavorite}
            className={`p-1.5 rounded-lg transition-colors ${
              isFavorite
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/10'
                : 'text-stone-300 hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10'
            }`}
          >
            <Star size={14} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
          <span className={`badge badge-${course.status}`}>{course.status}</span>
        </div>
      </div>

      {/* Title & date */}
      <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm leading-snug mb-1 line-clamp-2">
        {course.title}
      </h3>
      <div className="flex items-center gap-2 mb-3">
        <p className="text-xs text-stone-400">
          {new Date(course.created_at).toLocaleDateString('ru')}
        </p>
        {isReady && modulesCount > 0 && (
          <span className="text-xs text-stone-400">
            &middot; {modulesCount} {modulesCount === 1 ? 'часть' : modulesCount < 5 ? 'части' : 'частей'}
          </span>
        )}
      </div>

      {/* Generation pipeline */}
      {isGenerating && (
        <GenerationPipeline currentStep={course.generation_step} />
      )}

      {/* Step name label while generating */}
      {isGenerating && course.generation_step_name && (
        <div className="flex items-center gap-2 mt-3">
          <span className="h-3 w-3 border-2 border-accent/30 border-t-accent rounded-full animate-spin" />
          <span className="text-xs text-accent font-medium">{course.generation_step_name}...</span>
        </div>
      )}

      {/* Error message */}
      {isError && (
        <p className="text-xs text-red-400 mt-1">Ошибка при генерации</p>
      )}

      {/* Actions */}
      <div className="flex gap-2 mt-auto pt-3">
        {isReady && (
          <Link
            to={`/courses/${course.id}`}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-accent bg-accent/10 rounded-lg hover:bg-accent/20 transition-colors"
          >
            Открыть <ArrowRight size={12} />
          </Link>
        )}
        {isGenerating && (
          <Link
            to={`/courses/${course.id}`}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-500 bg-stone-50 dark:bg-stone-700 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-600 transition-colors"
          >
            Подробнее <ArrowRight size={12} />
          </Link>
        )}
        <button
          onClick={onDelete}
          className="p-2 text-stone-300 hover:text-red-500 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </motion.div>
  )
}

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [sources, setSources] = useState<Source[]>([])
  const [directions, setDirections] = useState<Direction[]>([])
  const [tones, setTones] = useState<Tone[]>([])
  const [showForm, setShowForm] = useState(false)
  const [topic, setTopic] = useState('')
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [selectedDirection, setSelectedDirection] = useState<string | undefined>()
  const [selectedTone, setSelectedTone] = useState('normal')
  const [creating, setCreating] = useState(false)
  const [favorites, setFavorites] = useState<Set<string>>(new Set())
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null)
  const [showFavOnly, setShowFavOnly] = useState(false)

  const load = useCallback(async () => {
    const [c, s, d, t] = await Promise.all([
      coursesApi.list().catch(() => []),
      sourcesApi.list().catch(() => []),
      coursesApi.directions().catch(() => []),
      coursesApi.tones().catch(() => []),
    ])
    setCourses(c); setSources(s.filter((s: Source) => s.status === 'ready'))
    setDirections(d); setTones(t)

    coursesApi.favorites()
      .then(favs => setFavorites(new Set(favs.map(f => f.id))))
      .catch(() => {})
  }, [])

  useEffect(() => { load() }, [load])

  // Poll for generating courses
  useEffect(() => {
    if (!courses) return
    const hasGenerating = courses.some(c => c.status === 'generating')
    if (!hasGenerating) return
    const interval = setInterval(load, 4000)
    return () => clearInterval(interval)
  }, [courses, load])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setCreating(true)
    try {
      await coursesApi.create(topic, selectedSources.length ? selectedSources : undefined,
        selectedDirection, selectedTone)
      setTopic(''); setSelectedSources([]); setSelectedDirection(undefined)
      setSelectedTone('normal'); setShowForm(false); await load()
    } catch (err: any) { alert(err.response?.data?.detail || 'Ошибка') }
    finally { setCreating(false) }
  }

  const toggleSource = (id: string) =>
    setSelectedSources(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  const handleDelete = async (id: string) => {
    await coursesApi.delete(id)
    setCourseToDelete(null)
    await load()
  }

  const handleToggleFavorite = async (courseId: string) => {
    const next = new Set(favorites)
    if (next.has(courseId)) next.delete(courseId)
    else next.add(courseId)
    setFavorites(next)
    coursesApi.toggleFavorite(courseId).catch(() => {
      setFavorites(new Set(favorites))
    })
  }

  const displayed = courses
    ? showFavOnly ? courses.filter(c => favorites.has(c.id)) : courses
    : null

  return (
    <div>
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">Курсы</h1>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">Генерируйте курсы из источников знаний</p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
        >
          <Plus size={15} strokeWidth={2} />
          Создать
        </button>
      </div>

      {/* Favorites filter */}
      <div className="flex items-center gap-2 mb-5">
        <button
          onClick={() => setShowFavOnly(false)}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
            !showFavOnly
              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm border border-stone-200 dark:border-stone-700'
              : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
          }`}
        >
          Все курсы
        </button>
        <button
          onClick={() => setShowFavOnly(true)}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
            showFavOnly
              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm border border-stone-200 dark:border-stone-700'
              : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
          }`}
        >
          <Star size={12} />
          Избранное
          {favorites.size > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-accent/10 text-accent rounded-md font-bold">
              {favorites.size}
            </span>
          )}
        </button>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 mb-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-semibold text-stone-900 dark:text-stone-100">Новый курс</h2>
                <button
                  onClick={() => setShowForm(false)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-5">
                <div>
                  <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">Тема курса</label>
                  <input
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    placeholder="Например: Основы машинного обучения"
                    required
                    className="w-full px-4 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-600 rounded-xl text-sm text-stone-900 dark:text-stone-100 outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  />
                </div>

                {directions.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">Направление</label>
                    <div className="grid grid-cols-3 gap-2">
                      {directions.map(d => {
                        const Icon = DIRECTION_ICONS[d.id] || BookOpen
                        const active = selectedDirection === d.id
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setSelectedDirection(active ? undefined : d.id)}
                            className={`p-3.5 rounded-xl border-2 text-left transition-all ${
                              active
                                ? 'border-accent bg-accent/5'
                                : 'border-stone-200 dark:border-stone-600 hover:border-stone-300 bg-white dark:bg-stone-900'
                            }`}
                          >
                            <Icon
                              size={18}
                              className={active ? 'text-accent' : 'text-stone-400'}
                              strokeWidth={1.8}
                            />
                            <p className={`text-sm font-medium mt-2 ${active ? 'text-accent' : 'text-stone-700 dark:text-stone-300'}`}>
                              {d.title}
                            </p>
                            <p className="text-xs text-stone-400 mt-0.5">{d.description}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {tones.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">Стиль</label>
                    <div className="flex gap-2">
                      {tones.map(t => {
                        const active = selectedTone === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTone(t.id)}
                            className={`flex-1 p-3 rounded-xl border-2 text-left transition-all ${
                              active
                                ? 'border-accent bg-accent/5'
                                : 'border-stone-200 dark:border-stone-600 hover:border-stone-300 bg-white dark:bg-stone-900'
                            }`}
                          >
                            <p className={`text-sm font-medium ${active ? 'text-accent' : 'text-stone-700 dark:text-stone-300'}`}>
                              {t.title}
                            </p>
                            <p className="text-xs text-stone-400 mt-0.5">{t.description}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {sources.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">Источники</label>
                    <div className="flex flex-wrap gap-2">
                      {sources.map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSource(s.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            selectedSources.includes(s.id)
                              ? 'bg-accent text-white'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
                          }`}
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={creating}
                    className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {creating ? (
                      <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      'Создать курс'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2.5 text-sm font-medium text-stone-500 bg-stone-100 dark:bg-stone-700 rounded-xl hover:bg-stone-200 dark:hover:bg-stone-600 transition-colors"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PageFade
        isLoading={courses === null}
        skeleton={
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
          </div>
        }
      >
        {displayed !== null && displayed.length === 0 ? (
          <div className="col-span-full py-20 text-center">
            <BookOpen size={40} className="mx-auto text-stone-200 dark:text-stone-600 mb-4" strokeWidth={1.5} />
            <p className="text-sm text-stone-500 dark:text-stone-400">
              {showFavOnly ? 'Нет избранных курсов' : 'Курсов пока нет'}
            </p>
            <p className="text-xs text-stone-400 mt-1">
              {showFavOnly ? 'Добавьте курсы в избранное' : 'Создайте первый курс из ваших источников'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayed?.map((c, i) => (
              <CourseCard
                key={c.id}
                course={c}
                isFavorite={favorites.has(c.id)}
                onToggleFavorite={() => handleToggleFavorite(c.id)}
                onDelete={() => setCourseToDelete(c)}
                index={i}
              />
            ))}
          </div>
        )}
      </PageFade>

      {courseToDelete && (
        <ConfirmDeleteModal
          course={courseToDelete}
          onConfirm={() => handleDelete(courseToDelete.id)}
          onCancel={() => setCourseToDelete(null)}
        />
      )}
    </div>
  )
}
