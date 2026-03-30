import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react'
import { coursesApi, Course, CourseContent } from '../api/courses'
import { motion } from 'framer-motion'
import { Skeleton } from '../components/Skeleton'

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [course, setCourse] = useState<Course | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [polling, setPolling] = useState(false)

  useEffect(() => {
    if (!id) return
    const load = async () => {
      const c = await coursesApi.get(id)
      setCourse(c)
      if (c.status === 'generating') {
        setPolling(true)
        setTimeout(load, 3000)
      } else {
        setPolling(false)
      }
    }
    load()
  }, [id])

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    )
  }

  const content = course.content as CourseContent | undefined

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
      className="max-w-3xl mx-auto"
    >
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 mb-6 transition-colors"
      >
        <ArrowLeft size={16} strokeWidth={1.8} />
        Назад
      </button>

      <div className="bg-white rounded-2xl border border-stone-200 p-8 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 leading-tight">
              {course.title}
            </h1>
            <p className="mt-2 text-sm text-stone-500">Тема: {course.topic}</p>
          </div>
          <span className={`badge badge-${course.status} shrink-0`}>{course.status}</span>
        </div>

        {polling && (
          <div className="flex items-center gap-3 mt-5 px-4 py-3 bg-accent/5 rounded-xl">
            <span className="h-4 w-4 border-2 border-accent/30 border-t-accent rounded-full animate-spin" />
            <span className="text-sm text-accent font-medium">Генерируется... обновление автоматически</span>
          </div>
        )}

        {content?.description && (
          <p className="mt-5 text-sm text-stone-600 leading-relaxed">{content.description}</p>
        )}

        {content?.learning_objectives && content.learning_objectives.length > 0 && (
          <div className="mt-6">
            <h3 className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-3">
              Цели обучения
            </h3>
            <ul className="space-y-2">
              {content.learning_objectives.map((obj, i) => (
                <li key={i} className="flex gap-2 text-sm text-stone-600">
                  <span className="text-accent mt-0.5 shrink-0">&mdash;</span>
                  {obj}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {content?.modules?.map((mod, mi) => (
        <div key={mi} className="bg-white rounded-2xl border border-stone-200 mb-3 overflow-hidden">
          <button
            onClick={() => setExpanded(e => ({ ...e, [mi]: !e[mi] }))}
            className="w-full flex items-center justify-between px-6 py-5 text-left hover:bg-stone-50/50 transition-colors"
          >
            <div className="min-w-0 mr-4">
              <h3 className="font-semibold text-stone-900 text-sm">
                <span className="text-stone-400 font-normal mr-2">{String(mi + 1).padStart(2, '0')}</span>
                {mod.title}
              </h3>
              {mod.description && (
                <p className="text-xs text-stone-400 mt-1 truncate">{mod.description}</p>
              )}
            </div>
            {expanded[mi]
              ? <ChevronDown size={16} className="text-stone-400 shrink-0" />
              : <ChevronRight size={16} className="text-stone-400 shrink-0" />}
          </button>

          {expanded[mi] && mod.sections?.map((sec, si) => (
            <div key={si} className="px-6 py-5 border-t border-stone-100">
              <h4 className="font-semibold text-stone-800 text-sm mb-3">{sec.title}</h4>
              <p className="text-sm text-stone-600 leading-relaxed whitespace-pre-wrap">{sec.content}</p>
              {sec.key_points?.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-stone-400 uppercase tracking-wider mb-2">
                    Ключевые тезисы
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sec.key_points.map((kp, ki) => (
                      <span
                        key={ki}
                        className="px-2.5 py-1 text-xs text-accent bg-accent/10 rounded-md"
                      >
                        {kp}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}

      {content?.conclusion && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 mt-1">
          <h3 className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-3">
            Заключение
          </h3>
          <p className="text-sm text-stone-600 leading-relaxed">{content.conclusion}</p>
        </div>
      )}
    </motion.div>
  )
}
