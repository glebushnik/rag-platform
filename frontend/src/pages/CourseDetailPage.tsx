import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, ChevronRight, Download, Share2, Check,
  CheckCircle, HelpCircle, Trophy,
  Search, FileText, List, BookMarked, PenTool,
} from 'lucide-react'
import { coursesApi, Course, CourseContent, CourseProgress, QuizItem } from '../api/courses'
import { communityApi } from '../api/community'
import { motion, AnimatePresence } from 'framer-motion'
import { Skeleton, PageFade } from '../components/Skeleton'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

const PROSE_CLS = `prose prose-sm prose-stone dark:prose-invert max-w-none
  prose-headings:font-semibold prose-headings:tracking-tight
  prose-h2:text-base prose-h2:mt-6 prose-h2:mb-3
  prose-h3:text-sm prose-h3:mt-4 prose-h3:mb-2
  prose-p:text-sm prose-p:leading-relaxed prose-p:text-stone-600 dark:prose-p:text-stone-300
  prose-li:text-sm prose-li:text-stone-600 dark:prose-li:text-stone-300
  prose-strong:text-stone-800 dark:prose-strong:text-stone-200
  prose-code:text-xs prose-code:bg-stone-100 dark:prose-code:bg-stone-700 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded
  prose-pre:bg-stone-50 dark:prose-pre:bg-stone-900 prose-pre:rounded-xl prose-pre:text-xs
  prose-table:text-sm`

// Custom components for react-markdown to render GFM tables properly
const MD_COMPONENTS: Record<string, React.FC<any>> = {
  table: ({ children }) => (
    <div className="overflow-x-auto my-4 rounded-xl border border-stone-200 dark:border-stone-700">
      <table className="min-w-full text-sm border-collapse">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-stone-50 dark:bg-stone-800/60">{children}</thead>
  ),
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => (
    <tr className="border-t border-stone-100 dark:border-stone-700 even:bg-stone-50/40 dark:even:bg-stone-800/20">
      {children}
    </tr>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2.5 text-left text-xs font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider whitespace-nowrap">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2.5 text-sm text-stone-600 dark:text-stone-300 align-top leading-relaxed">
      {children}
    </td>
  ),
}

function CourseMarkdown({ children }: { children: string }) {
  return (
    <div className={PROSE_CLS}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  )
}

function ModuleSkeleton({ index }: { index: number }) {
  return (
    <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-100 dark:border-stone-700/50 mb-3 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-5">
        <div className="w-6 h-3.5 rounded bg-stone-100 dark:bg-stone-700 animate-pulse" />
        <div className="h-3.5 rounded bg-stone-100 dark:bg-stone-700 animate-pulse" style={{ width: `${120 + (index % 3) * 40}px` }} />
        <div className="ml-auto flex items-center gap-2 text-xs text-stone-300 dark:text-stone-600">
          <div className="w-1.5 h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 animate-pulse" />
          Генерируется…
        </div>
      </div>
    </div>
  )
}

function QuizSection({ quiz }: { quiz: QuizItem[] }) {
  const [selected, setSelected] = useState<Record<number, number>>({})
  const [revealed, setRevealed] = useState<Set<number>>(new Set())

  if (!quiz || quiz.length === 0) return null

  const isMCQ = quiz.some(q => q.options && q.options.length > 0)

  const handleSelect = (qi: number, optIdx: number) => {
    if (revealed.has(qi)) return
    setSelected(s => ({ ...s, [qi]: optIdx }))
    setRevealed(r => new Set([...r, qi]))
  }

  if (!isMCQ) {
    // Legacy Q&A format
    return (
      <div className="mt-5 p-4 bg-indigo-50/60 dark:bg-indigo-900/10 rounded-xl border border-indigo-100 dark:border-indigo-800/30">
        <div className="flex items-center gap-2 mb-3">
          <HelpCircle size={14} className="text-accent" />
          <span className="text-xs font-semibold text-accent uppercase tracking-wider">Проверь себя</span>
        </div>
        <div className="space-y-2">
          {quiz.map((q, i) => (
            <div key={i} className="bg-white dark:bg-stone-800 rounded-lg p-3 border border-stone-100 dark:border-stone-700">
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                <span className="text-accent mr-1.5">{i + 1}.</span>{q.question}
              </p>
              {q.answer && (
                <p className="mt-2 pt-2 border-t border-stone-100 text-sm text-stone-500 leading-relaxed">{q.answer}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="mt-5 rounded-xl border border-indigo-100 dark:border-indigo-800/30 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-indigo-50/60 dark:bg-indigo-900/10 border-b border-indigo-100 dark:border-indigo-800/30">
        <HelpCircle size={14} className="text-accent" />
        <span className="text-xs font-semibold text-accent uppercase tracking-wider">Мини-тест</span>
        <span className="ml-auto text-xs text-stone-400">{quiz.length} вопросов</span>
      </div>
      <div className="divide-y divide-stone-100 dark:divide-stone-700">
        {quiz.map((q, qi) => {
          const isRevealed = revealed.has(qi)
          const userAnswer = selected[qi]
          const correct = q.correct ?? 0
          return (
            <div key={qi} className="p-4 bg-white dark:bg-stone-800">
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200 mb-3 leading-relaxed">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-accent/10 text-accent text-[11px] font-bold mr-2 shrink-0">{qi + 1}</span>
                {q.question}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {(q.options || []).map((opt, oi) => {
                  const isCorrect = oi === correct
                  const isSelected = userAnswer === oi
                  let cls = 'flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm transition-all cursor-pointer '
                  if (!isRevealed) {
                    cls += 'border-stone-200 dark:border-stone-600 hover:border-accent/40 hover:bg-accent/5'
                  } else if (isCorrect) {
                    cls += 'border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300'
                  } else if (isSelected) {
                    cls += 'border-red-300 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400'
                  } else {
                    cls += 'border-stone-100 dark:border-stone-700 text-stone-400 dark:text-stone-500'
                  }
                  return (
                    <button key={oi} onClick={() => handleSelect(qi, oi)} className={cls}>
                      <span className={`shrink-0 w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                        isRevealed && isCorrect ? 'border-emerald-400 bg-emerald-400 text-white' :
                        isRevealed && isSelected ? 'border-red-400 bg-red-400 text-white' :
                        'border-stone-300 dark:border-stone-600 text-stone-400'
                      }`}>
                        {OPTION_LETTERS[oi]}
                      </span>
                      <span className="text-left">{opt}</span>
                    </button>
                  )
                })}
              </div>
              <AnimatePresence>
                {isRevealed && q.explanation && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed bg-stone-50 dark:bg-stone-900/40 rounded-lg px-3 py-2">
                      💡 {q.explanation}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const DETAIL_STEPS = [
  { step: 1, label: 'Анализ темы', icon: Search },
  { step: 2, label: 'Анализ материалов', icon: FileText },
  { step: 3, label: 'Составление плана', icon: List },
  { step: 4, label: 'Подбор материалов', icon: BookMarked },
  { step: 5, label: 'Написание уроков', icon: PenTool },
]

const STEP_PHRASES: Record<number, string[]> = {
  1: [
    'Анализирую тему и определяю контекст',
    'Изучаю область знаний',
    'Определяю целевую аудиторию курса',
    'Формирую стратегию подачи материала',
    'Ищу релевантные фрагменты в источниках',
    'Просматриваю загруженные документы',
    'Выявляю ключевые концепции темы',
    'Оцениваю глубину охвата темы',
  ],
  2: [
    'Суммаризирую учебные материалы',
    'Выделяю главные идеи из источников',
    'Структурирую собранные знания',
    'Синтезирую информацию для курса',
    'Составляю детальный конспект',
    'Анализирую взаимосвязи между концепциями',
    'Отсеиваю лишнее, оставляю главное',
  ],
  3: [
    'Проектирую структуру курса',
    'Выстраиваю логику изложения материала',
    'Формирую 10 ключевых тем',
    'Определяю прогрессию знаний',
    'Балансирую теорию и практику',
    'Придумываю названия разделов',
    'Выстраиваю порядок изучения',
  ],
  4: [
    'Подбираю материалы для каждой темы',
    'Ищу релевантные примеры',
    'Собираю контекст для каждого урока',
    'Формирую базу знаний для генерации',
    'Систематизирую источники по разделам',
    'Проверяю полноту охвата каждой темы',
  ],
  5: [
    'Пишу первый урок',
    'Генерирую учебный контент',
    'Создаю вопросы для самопроверки',
    'Формирую ключевые тезисы раздела',
    'Обогащаю материал примерами',
    'Пишу практические задания',
    'Добавляю проверочные вопросы',
    'Прорабатываю детали урока',
    'Ещё немного — курс почти готов',
    'Собираю финальную версию',
  ],
}

function GeneratingView({ step, stepName }: { step?: number | null; stepName?: string | null }) {
  const currentStep = step || 1
  const phrases = STEP_PHRASES[currentStep] || STEP_PHRASES[1]
  const [phraseIdx, setPhraseIdx] = useState(0)

  useEffect(() => {
    setPhraseIdx(0)
  }, [currentStep])

  useEffect(() => {
    const t = setInterval(() => setPhraseIdx(i => (i + 1) % phrases.length), 2800)
    return () => clearInterval(t)
  }, [phrases.length])

  const progressPct = Math.round((currentStep / 5) * 100)

  return (
    <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-black relative">
      {/* Video background */}
      <video
        src="/content.mp4"
        autoPlay
        loop
        muted
        playsInline
        className="w-full object-cover"
        style={{ maxHeight: '340px', display: 'block' }}
      />

      {/* Overlay */}
      <div
        className="absolute inset-0 flex flex-col justify-end"
        style={{
          background: 'linear-gradient(to top, rgba(10,10,16,0.88) 0%, rgba(10,10,16,0.35) 55%, transparent 100%)',
        }}
      >
        <div className="px-6 pb-5 pt-10">
          {/* Step icons row */}
          <div className="flex items-center gap-1 mb-4">
            {DETAIL_STEPS.map((ps) => {
              const isDone = currentStep > ps.step
              const isActive = currentStep === ps.step
              const Icon = ps.icon
              return (
                <div key={ps.step} className="flex-1 flex flex-col items-center gap-1">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-500 ${
                    isDone
                      ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40'
                      : isActive
                        ? 'bg-white/15 text-white ring-1 ring-white/40'
                        : 'bg-white/6 text-white/30'
                  }`}>
                    {isDone ? <Check size={12} strokeWidth={2.5} /> : <Icon size={12} />}
                  </div>
                  <span className={`text-[9px] font-medium text-center leading-tight hidden sm:block transition-colors ${
                    isDone ? 'text-emerald-400' : isActive ? 'text-white/80' : 'text-white/25'
                  }`}>
                    {ps.label}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Progress bar */}
          <div className="mb-3">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs font-medium text-white/80">
                {stepName || DETAIL_STEPS[currentStep - 1]?.label}
              </span>
              <span className="text-xs text-white/40">шаг {currentStep} из 5</span>
            </div>
            <div className="h-1 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-white/70 rounded-full transition-all duration-700 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Rotating phrase */}
          <div className="h-6 flex items-center overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.p
                key={`${currentStep}-${phraseIdx}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="text-xs text-white/50"
              >
                {phrases[phraseIdx]}
                <span className="animate-pulse">…</span>
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [course, setCourse] = useState<Course | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [polling, setPolling] = useState(false)
  const [progress, setProgress] = useState<CourseProgress | null>(null)
  const [completedSections, setCompletedSections] = useState<Set<string>>(new Set())
  const [publishing, setPublishing] = useState(false)
  const [published, setPublished] = useState(false)
  const [exporting, setExporting] = useState(false)
  // Index of the module currently being streamed (typewriter animation)
  const [streamingModuleIdx, setStreamingModuleIdx] = useState<number | null>(null)
  const seenTitlesRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!id) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    const load = async () => {
      try {
        const c = await coursesApi.get(id)
        if (cancelled) return

        const modules = c.content?.modules ?? []

        if (c.status === 'generating') {
          // Find modules that weren't there in the previous poll
          const newModules = modules
            .map((m, idx) => ({ m, idx }))
            .filter(({ m }) => !seenTitlesRef.current.has(m.title))

          if (newModules.length > 0) {
            // Animate the first new module (lowest index in sorted list)
            const { idx } = newModules[0]
            setStreamingModuleIdx(idx)
            setExpanded(e => ({ ...e, [idx]: true }))
          }

          // Mark all currently visible modules as seen
          modules.forEach(m => seenTitlesRef.current.add(m.title))

          setPolling(true)
          timer = setTimeout(load, 3000)
        } else {
          // Course finished
          setStreamingModuleIdx(null)
          setPolling(false)
          seenTitlesRef.current.clear()
        }

        setCourse(c)
      } catch {
        if (!cancelled) timer = setTimeout(load, 5000)
      }
    }

    load()

    coursesApi.getProgress(id)
      .then(p => {
        setProgress(p)
        setCompletedSections(new Set(p.completed_sections))
      })
      .catch(() => {})

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [id])

  const content = course?.content as CourseContent | undefined

  const totalSections = content?.modules?.reduce((sum, m) => sum + (m.sections?.length || 0), 0) || 0
  const completedCount = completedSections.size
  const progressPercent = totalSections > 0 ? Math.round((completedCount / totalSections) * 100) : 0

  const toggleSection = async (key: string) => {
    if (!id) return
    const next = new Set(completedSections)
    const completed = !next.has(key)
    if (completed) next.add(key)
    else next.delete(key)
    setCompletedSections(next)
    coursesApi.updateProgress(id, key, completed).catch(() => {})
  }

  const handleExport = async () => {
    if (!id) return
    setExporting(true)
    try {
      const blob = await coursesApi.exportPdf(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${course?.title || 'course'}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      alert('Экспорт временно недоступен')
    } finally {
      setExporting(false)
    }
  }

  const handlePublish = async () => {
    if (!id) return
    setPublishing(true)
    try {
      await communityApi.publish(id)
      setPublished(true)
    } catch {
      alert('Не удалось опубликовать')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageFade
        isLoading={!course}
        skeleton={
          <div className="space-y-4">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-48 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        }
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
        >
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 mb-6 transition-colors"
          >
            <ArrowLeft size={16} strokeWidth={1.8} />
            Назад
          </button>

          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-8 mb-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100 leading-tight">
                  {course?.title}
                </h1>
                <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">Тема: {course?.topic}</p>
              </div>
              <span className={`badge badge-${course?.status} shrink-0`}>{course?.status}</span>
            </div>

            {/* Action buttons */}
            {course?.status === 'ready' && (
              <div className="flex flex-wrap gap-2 mt-5">
                <button
                  onClick={() => navigate(`/courses/${id}/quiz`)}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
                >
                  <Trophy size={14} />
                  Пройти тест (50 вопросов)
                </button>
                <button
                  onClick={handleExport}
                  disabled={exporting}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-700 rounded-xl hover:bg-stone-200 dark:hover:bg-stone-600 active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  <Download size={14} />
                  {exporting ? 'Экспорт...' : 'Экспорт PDF'}
                </button>
                <button
                  onClick={handlePublish}
                  disabled={publishing || published}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-700 rounded-xl hover:bg-stone-200 dark:hover:bg-stone-600 active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  {published ? <><Check size={14} /> Опубликовано</> : <><Share2 size={14} /> {publishing ? 'Публикация...' : 'Опубликовать'}</>}
                </button>
              </div>
            )}

            {/* Progress bar */}
            {course?.status === 'ready' && totalSections > 0 && (
              <div className="mt-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Прогресс: {completedCount} из {totalSections} разделов
                  </span>
                  <span className="text-xs font-bold text-accent">{progressPercent}%</span>
                </div>
                <div className="h-2 bg-stone-100 dark:bg-stone-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {polling && (
              <div className="mt-5">
                <GeneratingView
                  step={course?.generation_step}
                  stepName={course?.generation_step_name}
                />
              </div>
            )}
            {/* Partial count badge during generation */}
            {polling && (content?.modules?.length ?? 0) > 0 && (
              <div className="mt-4 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400 rounded-full border border-emerald-200 dark:border-emerald-800/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Готово {content!.modules.length} из {(content as any)._total_parts ?? '?'} уроков
                </span>
              </div>
            )}

            {content?.description && (
              <p className="mt-5 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{content.description}</p>
            )}

            {content?.learning_objectives && content.learning_objectives.length > 0 && (
              <div className="mt-6">
                <h3 className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-3">
                  Цели обучения
                </h3>
                <ul className="space-y-2">
                  {content.learning_objectives.map((obj, i) => (
                    <li key={i} className="flex gap-2 text-sm text-stone-600 dark:text-stone-300">
                      <span className="text-accent mt-0.5 shrink-0">&mdash;</span>
                      {obj}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {content?.modules?.map((mod, mi) => {
            const isNew = streamingModuleIdx === mi
            return (
              <motion.div
                key={mod.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
                className={`bg-white dark:bg-stone-800 rounded-2xl border mb-3 overflow-hidden transition-colors duration-700 ${
                  isNew && polling
                    ? 'border-indigo-200 dark:border-indigo-700/50'
                    : 'border-stone-200 dark:border-stone-700'
                }`}
              >
                <button
                  onClick={() => setExpanded(e => ({ ...e, [mi]: !e[mi] }))}
                  className="w-full flex items-center justify-between px-6 py-5 text-left hover:bg-stone-50/50 dark:hover:bg-stone-700/30 transition-colors"
                >
                  <div className="min-w-0 mr-4">
                    <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                      <span className="text-stone-400 font-normal">{String(mi + 1).padStart(2, '0')}</span>
                      {mod.title}
                      {isNew && polling && (
                        <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                      )}
                    </h3>
                  </div>
                  {expanded[mi]
                    ? <ChevronDown size={16} className="text-stone-400 shrink-0" />
                    : <ChevronRight size={16} className="text-stone-400 shrink-0" />}
                </button>

                <AnimatePresence>
                  {expanded[mi] && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
                      className="overflow-hidden"
                    >
                      {mod.sections?.map((sec, si) => {
                        const sectionKey = `${mi}-${si}`
                        const isDone = completedSections.has(sectionKey)
                        return (
                          <div key={si} className="px-6 py-5 border-t border-stone-100 dark:border-stone-700">
                            <div className="flex items-start justify-between gap-3 mb-3">
                              <h4 className="font-semibold text-stone-800 dark:text-stone-200 text-sm">{sec.title}</h4>
                              {!polling && (
                                <button
                                  onClick={() => toggleSection(sectionKey)}
                                  className={`shrink-0 p-1 rounded-lg transition-colors ${
                                    isDone
                                      ? 'text-accent bg-accent/10'
                                      : 'text-stone-300 hover:text-accent hover:bg-accent/5 dark:text-stone-600'
                                  }`}
                                  title={isDone ? 'Отметить как непрочитанное' : 'Отметить как прочитанное'}
                                >
                                  <CheckCircle size={18} />
                                </button>
                              )}
                            </div>
                            <CourseMarkdown>{sec.content}</CourseMarkdown>
                            {sec.key_points?.length > 0 && (
                              <div className="mt-4">
                                <p className="text-xs font-medium text-stone-400 uppercase tracking-wider mb-2">
                                  Ключевые тезисы
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {sec.key_points.map((kp, ki) => (
                                    <span key={ki} className="px-2.5 py-1 text-xs text-accent bg-accent/10 rounded-md">
                                      {kp}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            <QuizSection quiz={sec.quiz || []} />
                          </div>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}

          {/* Skeleton placeholders for pending lessons */}
          {polling && (() => {
            const total = (content as any)?._total_parts ?? 0
            const done = content?.modules?.length ?? 0
            const pending = total - done
            if (pending <= 0) return null
            return Array.from({ length: pending }, (_, i) => (
              <ModuleSkeleton key={`skel-${done + i}`} index={done + i} />
            ))
          })()}

          {content?.conclusion && (
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 mt-1">
              <h3 className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-3">
                Заключение
              </h3>
              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{content.conclusion}</p>
            </div>
          )}
        </motion.div>
      </PageFade>
    </div>
  )
}
