import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { coursesApi, QuizData, QuizItem, QuizSubmitResult, LeaderboardEntry } from '../api/courses'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, Trophy, Clock, CheckCircle, XCircle,
  RotateCcw, Medal, ChevronUp, ChevronDown,
} from 'lucide-react'

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

function fmt(s: number) {
  const m = Math.floor(s / 60).toString().padStart(2, '0')
  const sec = (s % 60).toString().padStart(2, '0')
  return `${m}:${sec}`
}

function ScoreRing({ percent }: { percent: number }) {
  const r = 52
  const circ = 2 * Math.PI * r
  const dash = (percent / 100) * circ
  return (
    <svg width="128" height="128" viewBox="0 0 128 128">
      <circle cx="64" cy="64" r={r} fill="none" stroke="#e5e7eb" strokeWidth="10" />
      <circle
        cx="64" cy="64" r={r} fill="none"
        stroke={percent >= 80 ? '#10b981' : percent >= 60 ? '#6C7FD8' : '#f59e0b'}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        strokeDashoffset={circ / 4}
        style={{ transition: 'stroke-dasharray 1s ease' }}
      />
      <text x="64" y="60" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1a1d23">{percent}%</text>
      <text x="64" y="78" textAnchor="middle" fontSize="11" fill="#6b7280">результат</text>
    </svg>
  )
}

export default function QuizPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [quiz, setQuiz] = useState<QuizData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Answers: index of selected option per question (-1 = unanswered)
  const [answers, setAnswers] = useState<number[]>([])
  const [timeLeft, setTimeLeft] = useState(900)
  const [started, setStarted] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<QuizSubmitResult | null>(null)
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([])
  const [expandedQ, setExpandedQ] = useState<Set<number>>(new Set())

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef<number>(0)

  useEffect(() => {
    if (!id) return
    coursesApi.getQuiz(id)
      .then(data => {
        setQuiz(data)
        setAnswers(new Array(data.questions.length).fill(-1))
        setTimeLeft(data.time_limit_seconds)
      })
      .catch(e => {
        const detail = e?.response?.data?.detail
        setError(typeof detail === 'string' ? detail : 'Не удалось загрузить тест')
      })
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (!started || submitted) return
    startTimeRef.current = Date.now()
    timerRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(timerRef.current!)
          handleSubmit(true)
          return 0
        }
        return t - 1
      })
    }, 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [started, submitted])

  const handleSubmit = async (auto = false) => {
    if (!id || !quiz || submitting || submitted) return
    if (timerRef.current) clearInterval(timerRef.current)

    const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000)
    const finalAnswers = answers.map(a => a === -1 ? 0 : a)

    setSubmitting(true)
    try {
      const res = await coursesApi.submitQuiz(id, {
        answers: finalAnswers,
        time_spent_seconds: elapsed,
      })
      setResult(res)
      setSubmitted(true)
      const lb = await coursesApi.getLeaderboard(id)
      setLeaderboard(lb)
    } catch (e: any) {
      alert(e?.response?.data?.detail || 'Ошибка при отправке результата')
    } finally {
      setSubmitting(false)
    }
  }

  const answeredCount = answers.filter(a => a !== -1).length
  const progressPct = quiz ? Math.round((answeredCount / quiz.questions.length) * 100) : 0
  const timePct = quiz ? Math.round((timeLeft / quiz.time_limit_seconds) * 100) : 100
  const isUrgent = timeLeft < 120

  if (loading) return (
    <div className="max-w-2xl mx-auto pt-16 text-center text-stone-400">Загрузка теста…</div>
  )

  if (error) return (
    <div className="max-w-xl mx-auto pt-12">
      <button onClick={() => navigate(`/courses/${id}`)} className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 mb-6 transition-colors">
        <ArrowLeft size={16} />Назад к курсу
      </button>
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto mb-4">
          <Trophy size={24} className="text-amber-400" />
        </div>
        <h2 className="text-base font-semibold text-stone-800 mb-2">Тест недоступен</h2>
        <p className="text-sm text-stone-500 leading-relaxed mb-6">{error}</p>
        <button
          onClick={() => navigate(`/courses/${id}`)}
          className="px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover transition-all"
        >
          Вернуться к курсу
        </button>
      </div>
    </div>
  )

  // ── Results screen ──────────────────────────────────────────────────────────
  if (submitted && result) {
    const correctAnswers = result.correct_answers
    return (
      <div className="max-w-2xl mx-auto pb-16">
        <button onClick={() => navigate(`/courses/${id}`)} className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 mb-6 transition-colors">
          <ArrowLeft size={16} />Назад к курсу
        </button>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {/* Score card */}
          <div className="bg-white rounded-2xl border border-stone-200 p-8 mb-4 text-center">
            <div className="flex justify-center mb-4">
              <ScoreRing percent={result.percent} />
            </div>
            <h2 className="text-xl font-bold text-stone-900 mb-1">
              {result.percent >= 80 ? '🎉 Отличный результат!' : result.percent >= 60 ? '👍 Хороший результат' : '📚 Стоит повторить материал'}
            </h2>
            <p className="text-stone-500 text-sm mb-4">
              Правильных ответов: <strong className="text-stone-800">{result.score} из {result.total}</strong>
            </p>
            <div className="flex items-center justify-center gap-6 text-sm">
              <div className="flex items-center gap-1.5 text-stone-500">
                <Clock size={14} />
                {fmt(Math.round((Date.now() - startTimeRef.current) / 1000))}
              </div>
              <div className="flex items-center gap-1.5 text-amber-600">
                <Medal size={14} />
                #{result.rank} в рейтинге
              </div>
            </div>
            <button
              onClick={() => navigate(`/courses/${id}/quiz`)}
              className="mt-6 flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-accent border border-accent/30 rounded-xl hover:bg-accent/5 transition-all mx-auto"
            >
              <RotateCcw size={14} />Пройти ещё раз
            </button>
          </div>

          {/* Leaderboard */}
          {leaderboard.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 p-6 mb-4">
              <div className="flex items-center gap-2 mb-4">
                <Trophy size={16} className="text-amber-500" />
                <h3 className="font-semibold text-stone-800">Рейтинг</h3>
              </div>
              <div className="space-y-2">
                {leaderboard.map((entry, i) => (
                  <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-xl ${entry.rank === result.rank ? 'bg-accent/8 border border-accent/20' : ''}`}>
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      i === 0 ? 'bg-amber-100 text-amber-600' :
                      i === 1 ? 'bg-stone-100 text-stone-500' :
                      i === 2 ? 'bg-orange-100 text-orange-600' :
                      'bg-stone-50 text-stone-400'
                    }`}>
                      {i < 3 ? ['🥇','🥈','🥉'][i] : entry.rank}
                    </span>
                    <span className="flex-1 text-sm text-stone-700 font-medium truncate">{entry.user_name}</span>
                    <span className="text-sm font-semibold text-stone-800">{entry.score}/{entry.total}</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      entry.percent >= 80 ? 'bg-emerald-100 text-emerald-700' :
                      entry.percent >= 60 ? 'bg-indigo-100 text-indigo-700' :
                      'bg-stone-100 text-stone-500'
                    }`}>{entry.percent}%</span>
                    <span className="text-xs text-stone-400 w-12 text-right">{fmt(entry.time_spent_seconds ?? 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Answer review */}
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-100">
              <h3 className="font-semibold text-stone-800">Разбор ответов</h3>
            </div>
            <div className="divide-y divide-stone-100">
              {quiz?.questions.map((q, qi) => {
                const userAns = answers[qi] === -1 ? 0 : answers[qi]
                const correct = correctAnswers[qi] ?? q.correct ?? 0
                const isRight = userAns === correct
                const isExpanded = expandedQ.has(qi)
                return (
                  <div key={qi}>
                    <button
                      onClick={() => setExpandedQ(s => {
                        const n = new Set(s)
                        n.has(qi) ? n.delete(qi) : n.add(qi)
                        return n
                      })}
                      className="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-stone-50 transition-colors"
                    >
                      {isRight
                        ? <CheckCircle size={16} className="shrink-0 text-emerald-500" />
                        : <XCircle size={16} className="shrink-0 text-red-400" />}
                      <span className="flex-1 text-sm text-stone-700 leading-snug line-clamp-2">{q.question}</span>
                      {isExpanded ? <ChevronUp size={14} className="text-stone-400 shrink-0" /> : <ChevronDown size={14} className="text-stone-400 shrink-0" />}
                    </button>
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
                          transition={{ duration: 0.2 }} className="overflow-hidden"
                        >
                          <div className="px-5 pb-4 space-y-1.5">
                            {(q.options || []).map((opt, oi) => {
                              const isCorrect = oi === correct
                              const isUser = oi === userAns
                              return (
                                <div key={oi} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                                  isCorrect ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                                  isUser && !isCorrect ? 'bg-red-50 text-red-700 border border-red-200' :
                                  'text-stone-500'
                                }`}>
                                  <span className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border ${
                                    isCorrect ? 'bg-emerald-500 border-emerald-500 text-white' :
                                    isUser ? 'bg-red-400 border-red-400 text-white' :
                                    'border-stone-300 text-stone-400'
                                  }`}>{OPTION_LETTERS[oi]}</span>
                                  {opt}
                                </div>
                              )
                            })}
                            {q.explanation && (
                              <p className="text-xs text-stone-500 bg-stone-50 rounded-lg px-3 py-2 mt-2 leading-relaxed">
                                💡 {q.explanation}
                              </p>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          </div>
        </motion.div>
      </div>
    )
  }

  // ── Pre-start screen ────────────────────────────────────────────────────────
  if (!started) {
    return (
      <div className="max-w-xl mx-auto pt-8">
        <button onClick={() => navigate(`/courses/${id}`)} className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 mb-6 transition-colors">
          <ArrowLeft size={16} />Назад к курсу
        </button>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center mx-auto mb-5">
              <Trophy size={28} className="text-accent" />
            </div>
            <h1 className="text-xl font-bold text-stone-900 mb-2">Тест по курсу</h1>
            <p className="text-stone-500 text-sm mb-6 leading-relaxed max-w-sm mx-auto">
              {quiz?.course_title}
            </p>
            <div className="grid grid-cols-3 gap-3 mb-8">
              <div className="bg-stone-50 rounded-xl p-4">
                <p className="text-2xl font-bold text-stone-800">{quiz?.total_questions}</p>
                <p className="text-xs text-stone-400 mt-1">вопросов</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-4">
                <p className="text-2xl font-bold text-stone-800">15</p>
                <p className="text-xs text-stone-400 mt-1">минут</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-4">
                <p className="text-2xl font-bold text-stone-800">4</p>
                <p className="text-xs text-stone-400 mt-1">варианта</p>
              </div>
            </div>
            <p className="text-xs text-stone-400 mb-5">
              Выберите один правильный ответ для каждого вопроса. Таймер начнётся при нажатии «Начать».
            </p>
            <button
              onClick={() => setStarted(true)}
              className="w-full py-3 text-sm font-semibold text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
            >
              Начать тест
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  // ── Quiz screen ─────────────────────────────────────────────────────────────
  return (
    <div className="max-w-2xl mx-auto pb-32">
      {/* Sticky header */}
      <div className="sticky top-0 z-40 bg-white/90 backdrop-blur-sm border-b border-stone-200 -mx-4 px-4 py-3 mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-stone-500">
            Отвечено: <span className="text-stone-800 font-semibold">{answeredCount}</span> / {quiz?.questions.length}
          </span>
          <div className={`flex items-center gap-1.5 text-sm font-mono font-semibold ${isUrgent ? 'text-red-500' : 'text-stone-700'}`}>
            <Clock size={14} className={isUrgent ? 'animate-pulse' : ''} />
            {fmt(timeLeft)}
          </div>
        </div>
        <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-1000 ${isUrgent ? 'bg-red-400' : 'bg-accent'}`}
            style={{ width: `${timePct}%` }}
          />
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-4">
        {quiz?.questions.map((q: QuizItem, qi: number) => {
          const selected = answers[qi]
          return (
            <div key={qi} className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-start gap-3 mb-4">
                <span className="shrink-0 w-7 h-7 rounded-xl bg-accent/10 text-accent text-xs font-bold flex items-center justify-center mt-0.5">
                  {qi + 1}
                </span>
                <p className="text-sm font-medium text-stone-800 leading-relaxed">{q.question}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 ml-10">
                {(q.options || []).map((opt, oi) => (
                  <button
                    key={oi}
                    onClick={() => {
                      const next = [...answers]
                      next[qi] = oi
                      setAnswers(next)
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm text-left transition-all ${
                      selected === oi
                        ? 'border-accent bg-accent/8 text-accent font-medium'
                        : 'border-stone-200 text-stone-700 hover:border-accent/40 hover:bg-accent/5'
                    }`}
                  >
                    <span className={`shrink-0 w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                      selected === oi
                        ? 'border-accent bg-accent text-white'
                        : 'border-stone-300 text-stone-400'
                    }`}>
                      {OPTION_LETTERS[oi]}
                    </span>
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* Submit bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-stone-200 px-4 py-4 z-40">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <div className="flex-1">
            <div className="flex justify-between text-xs text-stone-500 mb-1">
              <span>{answeredCount} из {quiz?.questions.length} вопросов</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
              <div className="h-full bg-accent rounded-full transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
          <button
            onClick={() => handleSubmit()}
            disabled={submitting}
            className="shrink-0 px-6 py-2.5 text-sm font-semibold text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-60"
          >
            {submitting ? 'Отправка…' : answeredCount < (quiz?.questions.length ?? 0) ? `Завершить (${quiz!.questions.length - answeredCount} без ответа)` : 'Завершить тест'}
          </button>
        </div>
      </div>
    </div>
  )
}
