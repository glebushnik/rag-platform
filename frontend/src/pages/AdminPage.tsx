import { useEffect, useState } from 'react'
import { adminApi, LLMProvider, LLMStepConfig } from '../api/courses'
import {
  Save, RefreshCw, ChevronDown, ChevronUp, AlertCircle, CheckCircle,
  Key, ToggleLeft, ToggleRight, Cpu, Eye, EyeOff,
} from 'lucide-react'
import { motion } from 'framer-motion'

interface LlmLog {
  id: string; course_id: string | null; course_title: string | null; model: string
  system_prompt: string; user_prompt: string; response: string | null
  tokens_prompt: number | null; tokens_completion: number | null
  duration_ms: number | null; error: string | null; created_at: string
}

// Recommended model presets for each step
const STEP_META: Record<string, { label: string; hint: string }> = {
  classify:  { label: 'Классификация темы (шаг 0)', hint: 'Анализ темы и генерация контент-директивы. Быстрая модель.' },
  summarize: { label: 'Суммаризация (шаг 1)', hint: 'Сжатие чанков в конспект. Быстрая, дешёвая модель.' },
  outline:   { label: 'Структура курса (шаг 2)', hint: 'Генерация 10 частей + заголовка. Хорошо структурирующая модель.' },
  lesson:    { label: 'Контент урока (шаг 3)', hint: 'Markdown + Quiz для каждой части. Самая качественная модель.' },
}

const OPENROUTER_MODELS = [
  { id: 'qwen/qwen3-8b',              label: 'Qwen3 8B — ультрабыстрый, бесплатный' },
  { id: 'qwen/qwen3.6-flash',         label: 'Qwen 3.6 Flash — быстрый, <1 мин латенси' },
  { id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash — быстрый, <1 мин латенси' },
  { id: 'google/gemini-2.0-flash-001', label: 'Gemini 2.0 Flash — структура, скорость' },
  { id: 'qwen/qwen3.6-max-preview',   label: 'Qwen 3.6 Max Preview — качество' },
  { id: 'deepseek/deepseek-v4-pro',   label: 'DeepSeek V4 Pro — максимальное качество' },
]

const YANDEX_MODELS = [
  { id: 'deepseek-v32/latest',   label: 'DeepSeek V32 (дефолт)' },
  { id: 'yandexgpt/latest',      label: 'YandexGPT Pro' },
  { id: 'yandexgpt-lite/latest', label: 'YandexGPT Lite' },
  { id: 'llama-lite/latest',     label: 'Llama Lite' },
]

type Tab = 'logs' | 'prompts' | 'providers'

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('providers')

  // Prompts state
  const [systemPrompt, setSystemPrompt] = useState('')
  const [userPrompt, setUserPrompt] = useState('')
  const [promptSaved, setPromptSaved] = useState(false)

  // Logs state
  const [logs, setLogs] = useState<LlmLog[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)

  // Providers state
  const [providers, setProviders] = useState<LLMProvider[]>([])
  const [stepConfigs, setStepConfigs] = useState<LLMStepConfig[]>([])
  const [providerEdits, setProviderEdits] = useState<Record<string, {
    api_key: string; api_base: string; folder_id: string; enabled: boolean
  }>>({})
  const [stepEdits, setStepEdits] = useState<Record<string, { provider_id: string; model: string }>>({})
  const [showKey, setShowKey] = useState<Record<string, boolean>>({})
  const [savingProvider, setSavingProvider] = useState<string | null>(null)
  const [savedProvider, setSavedProvider] = useState<string | null>(null)
  const [savingStep, setSavingStep] = useState<string | null>(null)
  const [savedStep, setSavedStep] = useState<string | null>(null)

  useEffect(() => {
    if (tab === 'prompts') {
      adminApi.getPrompt('course').then(d => {
        setSystemPrompt(d.system_prompt)
        setUserPrompt(d.user_prompt_template)
      }).catch(() => {})
    } else if (tab === 'logs') {
      adminApi.llmLogs().then(setLogs).catch(() => {})
    } else if (tab === 'providers') {
      loadProviders()
    }
  }, [tab])

  const loadProviders = async () => {
    const [pvs, scs] = await Promise.all([
      adminApi.getLLMProviders().catch(() => [] as LLMProvider[]),
      adminApi.getLLMStepConfigs().catch(() => [] as LLMStepConfig[]),
    ])
    setProviders(pvs)
    setStepConfigs(scs)
    // Init edit state with current values
    const pe: typeof providerEdits = {}
    pvs.forEach(p => {
      pe[p.id] = { api_key: '', api_base: p.api_base, folder_id: p.folder_id, enabled: p.enabled }
    })
    setProviderEdits(pe)
    const se: typeof stepEdits = {}
    scs.forEach(s => {
      se[s.step_name] = { provider_id: s.provider_id, model: s.model }
    })
    setStepEdits(se)
  }

  const savePrompt = async () => {
    await adminApi.updatePrompt('course', { system_prompt: systemPrompt, user_prompt_template: userPrompt })
    setPromptSaved(true)
    setTimeout(() => setPromptSaved(false), 2000)
  }

  const saveProvider = async (providerId: string) => {
    const edit = providerEdits[providerId]
    if (!edit) return
    setSavingProvider(providerId)
    try {
      const payload: Parameters<typeof adminApi.updateLLMProvider>[1] = {
        api_base: edit.api_base,
        enabled: edit.enabled,
      }
      if (edit.api_key) payload.api_key = edit.api_key
      if (providerId === 'yandex') payload.folder_id = edit.folder_id
      await adminApi.updateLLMProvider(providerId, payload)
      setSavedProvider(providerId)
      setTimeout(() => setSavedProvider(null), 2000)
      // Clear key field, reload providers
      setProviderEdits(prev => ({ ...prev, [providerId]: { ...prev[providerId], api_key: '' } }))
      await loadProviders()
    } finally {
      setSavingProvider(null)
    }
  }

  const saveStep = async (stepName: string) => {
    const edit = stepEdits[stepName]
    if (!edit) return
    setSavingStep(stepName)
    try {
      await adminApi.updateLLMStepConfig(stepName, edit)
      setSavedStep(stepName)
      setTimeout(() => setSavedStep(null), 2000)
    } finally {
      setSavingStep(null)
    }
  }

  const getModelsForProvider = (providerId: string) =>
    providerId === 'openrouter' ? OPENROUTER_MODELS : YANDEX_MODELS

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Администрирование</h1>
        <p className="mt-1 text-sm text-stone-500">Управление провайдерами LLM, промптами и мониторинг</p>
      </div>

      <div className="inline-flex bg-stone-100 rounded-xl p-1 mb-6">
        {(['providers', 'logs', 'prompts'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-500 hover:text-stone-700'
            }`}
          >
            {t === 'providers' ? 'Провайдеры LLM' : t === 'logs' ? 'Логи LLM' : 'Промпты'}
          </button>
        ))}
      </div>

      {/* ── Providers tab ── */}
      {tab === 'providers' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>

          {/* Provider cards */}
          <h2 className="text-sm font-semibold text-stone-400 uppercase tracking-wider mb-3">
            API-провайдеры
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {providers.map(provider => {
              const edit = providerEdits[provider.id] ?? { api_key: '', api_base: provider.api_base, folder_id: provider.folder_id, enabled: provider.enabled }
              const isSaving = savingProvider === provider.id
              const isSaved = savedProvider === provider.id
              const keyVisible = showKey[provider.id]

              return (
                <div key={provider.id} className="bg-white rounded-2xl border border-stone-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                        <Cpu size={15} className="text-indigo-500" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-stone-800">{provider.display_name}</p>
                        <p className="text-xs text-stone-400">{provider.id}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setProviderEdits(prev => ({
                          ...prev,
                          [provider.id]: { ...prev[provider.id], enabled: !prev[provider.id].enabled },
                        }))
                      }}
                      className="flex items-center gap-1.5 text-xs font-medium transition-colors"
                    >
                      {edit.enabled
                        ? <><ToggleRight size={18} className="text-emerald-500" /><span className="text-emerald-600">Включён</span></>
                        : <><ToggleLeft size={18} className="text-stone-400" /><span className="text-stone-400">Выключен</span></>}
                    </button>
                  </div>

                  <div className="space-y-3">
                    {/* API Key */}
                    <div>
                      <label className="block text-xs font-medium text-stone-400 mb-1.5">
                        <Key size={11} className="inline mr-1" />
                        API-ключ {provider.api_key_set && <span className="text-emerald-500">(установлен: {provider.api_key_preview})</span>}
                      </label>
                      <div className="relative">
                        <input
                          type={keyVisible ? 'text' : 'password'}
                          value={edit.api_key}
                          onChange={e => setProviderEdits(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], api_key: e.target.value } }))}
                          placeholder={provider.api_key_set ? 'Оставьте пустым, чтобы не менять' : 'Введите API-ключ'}
                          className="w-full pr-9 pl-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition-all font-mono"
                        />
                        <button
                          onClick={() => setShowKey(prev => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                        >
                          {keyVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>

                    {/* API Base */}
                    <div>
                      <label className="block text-xs font-medium text-stone-400 mb-1.5">Base URL</label>
                      <input
                        type="text"
                        value={edit.api_base}
                        onChange={e => setProviderEdits(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], api_base: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition-all font-mono"
                      />
                    </div>

                    {/* Folder ID — Yandex only */}
                    {provider.id === 'yandex' && (
                      <div>
                        <label className="block text-xs font-medium text-stone-400 mb-1.5">Folder ID (Yandex)</label>
                        <input
                          type="text"
                          value={edit.folder_id}
                          onChange={e => setProviderEdits(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], folder_id: e.target.value } }))}
                          placeholder="b1g..."
                          className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition-all font-mono"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => saveProvider(provider.id)}
                    disabled={isSaving}
                    className="mt-4 flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-500 rounded-xl hover:bg-indigo-600 active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    {isSaved
                      ? <><CheckCircle size={14} /> Сохранено</>
                      : isSaving
                        ? <><RefreshCw size={14} className="animate-spin" /> Сохраняю…</>
                        : <><Save size={14} /> Сохранить</>}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Step routing table */}
          <h2 className="text-sm font-semibold text-stone-400 uppercase tracking-wider mb-3">
            Распределение шагов по моделям
          </h2>
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden mb-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-stone-400 uppercase tracking-wider w-64">Шаг генерации</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-stone-400 uppercase tracking-wider w-44">Провайдер</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-stone-400 uppercase tracking-wider">Модель</th>
                  <th className="px-4 py-3 w-28" />
                </tr>
              </thead>
              <tbody>
                {Object.entries(STEP_META).map(([stepName, meta]) => {
                  const edit = stepEdits[stepName] ?? { provider_id: 'yandex', model: '' }
                  const models = getModelsForProvider(edit.provider_id)
                  const isSaving = savingStep === stepName
                  const isSaved = savedStep === stepName

                  return (
                    <tr key={stepName} className="border-b border-stone-50 last:border-0">
                      <td className="px-5 py-4">
                        <p className="font-medium text-stone-700">{meta.label}</p>
                        <p className="text-xs text-stone-400 mt-0.5">{meta.hint}</p>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={edit.provider_id}
                          onChange={e => {
                            const newProvider = e.target.value
                            const defaultModel = newProvider === 'openrouter'
                              ? OPENROUTER_MODELS[0].id
                              : YANDEX_MODELS[0].id
                            setStepEdits(prev => ({
                              ...prev,
                              [stepName]: { provider_id: newProvider, model: defaultModel },
                            }))
                          }}
                          className="w-full px-2.5 py-1.5 text-sm bg-stone-50 border border-stone-200 rounded-lg outline-none focus:border-indigo-300 transition-all"
                        >
                          {providers.map(p => (
                            <option key={p.id} value={p.id}>{p.display_name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={edit.model}
                          onChange={e => setStepEdits(prev => ({
                            ...prev,
                            [stepName]: { ...prev[stepName], model: e.target.value },
                          }))}
                          className="w-full px-2.5 py-1.5 text-sm bg-stone-50 border border-stone-200 rounded-lg outline-none focus:border-indigo-300 transition-all font-mono"
                        >
                          {!models.find(m => m.id === edit.model) && edit.model && (
                            <option value={edit.model}>{edit.model}</option>
                          )}
                          {models.map(m => (
                            <option key={m.id} value={m.id}>{m.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <button
                          onClick={() => saveStep(stepName)}
                          disabled={isSaving}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 active:scale-[0.98] transition-all disabled:opacity-60"
                        >
                          {isSaved
                            ? <><CheckCircle size={12} /> Ок</>
                            : isSaving
                              ? <><RefreshCw size={12} className="animate-spin" /> …</>
                              : <><Save size={12} /> Сохранить</>}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Recommended defaults hint */}
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-indigo-700 space-y-1">
            <p><span className="font-semibold">Рекомендуемое распределение (OpenRouter, быстрая генерация):</span></p>
            <p>
              Классификация + Суммаризация + Структура → <code className="bg-indigo-100 px-1 rounded">qwen/qwen3.6-flash</code> или <code className="bg-indigo-100 px-1 rounded">deepseek/deepseek-v4-flash</code> (латенси &lt;1 мин) ·
              Уроки → <code className="bg-indigo-100 px-1 rounded">deepseek/deepseek-v4-pro</code> (максимальное качество контента)
            </p>
            <p className="text-indigo-500">Уроки генерируются параллельно (4 потока) — итоговое время ≈ время одного урока × ~3.</p>
          </div>
        </motion.div>
      )}

      {/* ── Prompts tab ── */}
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
              className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono outline-none transition-all resize-y focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100"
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
              className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-sm font-mono outline-none transition-all resize-y focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <button
            onClick={savePrompt}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-500 rounded-xl hover:bg-indigo-600 active:scale-[0.98] transition-all"
          >
            {promptSaved
              ? <><CheckCircle size={14} /> Сохранено</>
              : <><Save size={14} /> Сохранить</>}
          </button>
        </motion.div>
      )}

      {/* ── Logs tab ── */}
      {tab === 'logs' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="flex justify-end mb-4">
            <button
              onClick={() => adminApi.llmLogs().then(setLogs).catch(() => {})}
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
                      {log.duration_ms && ` · ${(log.duration_ms / 1000).toFixed(1)}s`}
                      {log.tokens_prompt != null && ` · ${log.tokens_prompt}+${log.tokens_completion} tok`}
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
          className="text-xs text-indigo-500 font-medium mt-1.5 hover:underline underline-offset-2"
        >
          {expanded ? 'Свернуть' : `Показать все (${lines.length} строк)`}
        </button>
      )}
    </div>
  )
}
