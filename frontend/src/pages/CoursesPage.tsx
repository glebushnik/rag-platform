import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Trash2, BookOpen, ArrowRight, X, Code, BarChart2, Briefcase } from 'lucide-react'
import { coursesApi, Course, Direction, Tone } from '../api/courses'
import { sourcesApi, Source } from '../api/sources'
import { motion, AnimatePresence } from 'framer-motion'
import { CardSkeleton } from '../components/Skeleton'

const DIRECTION_ICONS: Record<string, any> = { programming: Code, data_science: BarChart2, management: Briefcase }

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

  const load = async () => {
    const [c, s, d, t] = await Promise.all([
      coursesApi.list().catch(() => []),
      sourcesApi.list().catch(() => []),
      coursesApi.directions().catch(() => []),
      coursesApi.tones().catch(() => []),
    ])
    setCourses(c); setSources(s.filter((s: Source) => s.status === 'ready'))
    setDirections(d); setTones(t)
  }

  useEffect(() => { load() }, [])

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
    if (!confirm('Удалить курс?')) return
    await coursesApi.delete(id); await load()
  }

  return (
    <div>
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Курсы</h1>
          <p className="mt-1 text-sm text-stone-500">Генерируйте курсы из источников знаний</p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
        >
          <Plus size={15} strokeWidth={2} />
          Создать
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
            <div className="bg-white rounded-2xl border border-stone-200 p-6 mb-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-semibold text-stone-900">Новый курс</h2>
                <button
                  onClick={() => setShowForm(false)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-5">
                <div>
                  <label className="block text-xs font-medium text-stone-500 mb-1.5">Тема курса</label>
                  <input
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    placeholder="Например: Основы машинного обучения"
                    required
                    className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  />
                </div>

                {directions.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-2">Направление</label>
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
                                : 'border-stone-200 hover:border-stone-300 bg-white'
                            }`}
                          >
                            <Icon
                              size={18}
                              className={active ? 'text-accent' : 'text-stone-400'}
                              strokeWidth={1.8}
                            />
                            <p className={`text-sm font-medium mt-2 ${active ? 'text-accent' : 'text-stone-700'}`}>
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
                    <label className="block text-xs font-medium text-stone-500 mb-2">Стиль</label>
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
                                : 'border-stone-200 hover:border-stone-300 bg-white'
                            }`}
                          >
                            <p className={`text-sm font-medium ${active ? 'text-accent' : 'text-stone-700'}`}>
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
                    <label className="block text-xs font-medium text-stone-500 mb-2">Источники</label>
                    <div className="flex flex-wrap gap-2">
                      {sources.map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSource(s.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            selectedSources.includes(s.id)
                              ? 'bg-accent text-white'
                              : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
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
                    className="px-4 py-2.5 text-sm font-medium text-stone-500 bg-stone-100 rounded-xl hover:bg-stone-200 transition-colors"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {courses === null
          ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)
          : courses.length === 0
          ? (
            <div className="col-span-full py-20 text-center">
              <BookOpen size={40} className="mx-auto text-stone-200 mb-4" strokeWidth={1.5} />
              <p className="text-sm text-stone-500">Курсов пока нет</p>
              <p className="text-xs text-stone-400 mt-1">Создайте первый курс из ваших источников</p>
            </div>
          )
          : courses.map((c, i) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
              className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col transition-shadow hover:shadow-md group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 bg-accent/10 rounded-lg">
                  <BookOpen size={16} className="text-accent" strokeWidth={1.8} />
                </div>
                <span className={`badge badge-${c.status}`}>{c.status}</span>
              </div>

              <h3 className="font-semibold text-stone-900 text-sm leading-snug mb-1">{c.title}</h3>
              <p className="text-xs text-stone-400 mb-4">
                {new Date(c.created_at).toLocaleDateString('ru')}
              </p>

              <div className="flex gap-2 mt-auto">
                {c.status === 'ready' && (
                  <Link
                    to={`/courses/${c.id}`}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-accent bg-accent/10 rounded-lg hover:bg-accent/20 transition-colors"
                  >
                    Открыть <ArrowRight size={12} />
                  </Link>
                )}
                <button
                  onClick={() => handleDelete(c.id)}
                  className="p-2 text-stone-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))}
      </div>
    </div>
  )
}
