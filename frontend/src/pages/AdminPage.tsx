import { useEffect, useState } from 'react'
import { adminApi } from '../api/courses'
import { Save, RefreshCw, ChevronDown, ChevronUp, AlertCircle, CheckCircle } from 'lucide-react'
import { motion } from 'framer-motion'

interface LlmLog {
  id: string; course_id: string | null; course_title: string | null; model: string
  system_prompt: string; user_prompt: string; response: string | null
  tokens_prompt: number | null; tokens_completion: number | null
  duration_ms: number | null; error: string | null; created_at: string
}

export default function AdminPage() {
  const [tab, setTab] = useState<'prompts' | 'logs'>('logs')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [userPrompt, setUserPrompt] = useState('')
  const [promptSaved, setPromptSaved] = useState(false)
  const [logs, setLogs] = useState<LlmLog[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    if (tab === 'prompts') {
      adminApi.getPrompt('course').then(d => {
        setSystemPrompt(d.system_prompt)
        setUserPrompt(d.user_prompt_template)
      }).catch(() => {})
    } else {
      adminApi.llmLogs().then(setLogs).catch(() => {})
    }
  }, [tab])

  const savePrompt = async () => {
    await adminApi.updatePrompt('course', { system_prompt: systemPrompt, user_prompt_template: userPrompt })
    setPromptSaved(true)
    setTimeout(() => setPromptSaved(false), 2000)
  }

  const refreshLogs = () => adminApi.llmLogs().then(setLogs).catch(() => {})

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Администрирование</h1>
        <p className="mt-1 text-sm text-stone-500">Управление промптами и мониторинг LLM</p>
      </div>

      <div className="inline-flex bg-stone-100 rounded-xl p-1 mb-6">
        {(['logs', 'prompts'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-500 hover:text-stone-700'
            }`}
          >
            {t === 'logs' ? 'Логи LLM' : 'Промпты'}
          </button>
        ))}
      </div>

      {tab === 'prompts' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <div className="bg-white rounded-2xl border border-stone-200 p-6">
            <label className="block text-xs font-semibold text-stone-400 uppercase tracking-wider mb-3">
              Системный промпт
            </label>
            <textarea
              value={systemPrompt}
              onChange={e => setSystemPrompt(e.target.value)}
              rows={4}
              className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono outline-none transition-all resize-y focus:border-accent focus:ring-2 focus:ring-accent/10"
            />
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-6">
            <label className="block text-xs font-semibold text-stone-400 uppercase tracking-wider mb-2">
              Пользовательский промпт
            </label>
            <p className="text-xs text-stone-400 mb-3">
              Переменные:{' '}
              <code className="px-1.5 py-0.5 bg-stone-100 rounded text-stone-600 font-mono">{'{topic}'}</code>{' '}
              <code className="px-1.5 py-0.5 bg-stone-100 rounded text-stone-600 font-mono">{'{context}'}</code>
            </p>
            <textarea
              value={userPrompt}
              onChange={e => setUserPrompt(e.target.value)}
              rows={16}
              className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono outline-none transition-all resize-y focus:border-accent focus:ring-2 focus:ring-accent/10"
            />
          </div>

          <button
            onClick={savePrompt}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
          >
            {promptSaved
              ? <><CheckCircle size={14} /> Сохранено</>
              : <><Save size={14} /> Сохранить</>}
          </button>
        </motion.div>
      )}

      {tab === 'logs' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="flex justify-end mb-4">
            <button
              onClick={refreshLogs}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-500 bg-stone-100 rounded-lg hover:bg-stone-200 transition-colors"
            >
              <RefreshCw size={12} />
              Обновить
            </button>
          </div>

          <div className="space-y-2">
            {logs.length === 0 && (
              <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center">
                <p className="text-sm text-stone-400">Логов пока нет</p>
              </div>
            )}

            {logs.map(log => (
              <div key={log.id} className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <button
                  onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                  className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-stone-50/50 transition-colors"
                >
                  <div className="shrink-0">
                    {log.error
                      ? <AlertCircle size={16} className="text-red-500" />
                      : <CheckCircle size={16} className="text-emerald-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-stone-700 truncate">
                      {log.course_title || 'Без курса'}
                    </p>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {log.model}
                      {log.duration_ms && ` \u00b7 ${(log.duration_ms / 1000).toFixed(1)}s`}
                      {log.tokens_prompt != null && ` \u00b7 ${log.tokens_prompt}+${log.tokens_completion} tok`}
                    </p>
                  </div>
                  <span className="text-xs text-stone-400 shrink-0 tabular-nums">
                    {new Date(log.created_at).toLocaleString('ru')}
                  </span>
                  {expanded === log.id
                    ? <ChevronUp size={14} className="text-stone-400" />
                    : <ChevronDown size={14} className="text-stone-400" />}
                </button>

                {expanded === log.id && (
                  <div className="border-t border-stone-100 px-5 py-5 space-y-4">
                    {log.error && (
                      <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-sm text-red-600">
                        <span className="font-medium">Ошибка:</span> {log.error}
                      </div>
                    )}
                    <LogSection title="Системный промпт" content={log.system_prompt} />
                    <LogSection title="Пользовательский промпт" content={log.user_prompt} maxLines={8} />
                    {log.response && <LogSection title="Ответ LLM" content={log.response} maxLines={10} />}
                  </div>
                )}
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  )
}

function LogSection({ title, content, maxLines }: { title: string; content: string; maxLines?: number }) {
  const [expanded, setExpanded] = useState(false)
  const lines = content.split('\n')
  const truncated = maxLines && !expanded && lines.length > maxLines
  const display = truncated ? lines.slice(0, maxLines).join('\n') + '\n...' : content

  return (
    <div>
      <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-2">{title}</p>
      <pre className="bg-stone-50 rounded-xl px-4 py-3 text-xs font-mono text-stone-600 whitespace-pre-wrap break-words">
        {display}
      </pre>
      {maxLines && lines.length > maxLines && (
        <button
          onClick={() => setExpanded(v => !v)}
          className="text-xs text-accent font-medium mt-1.5 hover:underline underline-offset-2"
        >
          {expanded ? 'Свернуть' : `Показать все (${lines.length} строк)`}
        </button>
      )}
    </div>
  )
}
