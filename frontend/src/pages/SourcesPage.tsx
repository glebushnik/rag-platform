import { useEffect, useState, useRef } from 'react'
import { Upload, Link as LinkIcon, Trash2, X, Database } from 'lucide-react'
import { sourcesApi, Source } from '../api/sources'
import { motion, AnimatePresence } from 'framer-motion'
import { TableRowSkeleton, PageFade } from '../components/Skeleton'

export default function SourcesPage() {
  const [sources, setSources] = useState<Source[] | null>(null)
  const [uploading, setUploading] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [urlName, setUrlName] = useState('')
  const [showUrlForm, setShowUrlForm] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = () => sourcesApi.list().then(setSources).catch(() => setSources([]))

  useEffect(() => { load() }, [])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setUploading(true)
    try { await sourcesApi.upload(file); await load() }
    catch (err: any) { alert(err.response?.data?.detail || 'Ошибка загрузки') }
    finally { setUploading(false); e.target.value = '' }
  }

  const handleUrlIngest = async (e: React.FormEvent) => {
    e.preventDefault(); setUploading(true)
    try {
      await sourcesApi.ingestUrl(urlInput, urlName || undefined)
      setUrlInput(''); setUrlName(''); setShowUrlForm(false); await load()
    }
    catch (err: any) { alert(err.response?.data?.detail || 'Ошибка') }
    finally { setUploading(false) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить источник?')) return
    await sourcesApi.delete(id); await load()
  }

  const formatSize = (bytes?: number) => {
    if (!bytes) return '\u2014'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  return (
    <div>
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Источники знаний</h1>
          <p className="mt-1 text-sm text-stone-500">Загружайте документы или добавляйте URL</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowUrlForm(v => !v)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-600 bg-stone-100 rounded-xl hover:bg-stone-200 active:scale-[0.98] transition-all"
          >
            <LinkIcon size={15} strokeWidth={1.8} />
            URL
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <Upload size={15} strokeWidth={1.8} />
            Загрузить
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt,.pptx"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>
      </div>

      <AnimatePresence>
        {showUrlForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="bg-white rounded-2xl border border-stone-200 p-5 mb-5">
              <form onSubmit={handleUrlIngest} className="flex gap-3 items-end">
                <div className="flex-[2]">
                  <label className="block text-xs font-medium text-stone-500 mb-1.5">URL</label>
                  <input
                    value={urlInput}
                    onChange={e => setUrlInput(e.target.value)}
                    placeholder="https://..."
                    required
                    className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-medium text-stone-500 mb-1.5">Название</label>
                  <input
                    value={urlName}
                    onChange={e => setUrlName(e.target.value)}
                    placeholder="Опционально"
                    className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
                  />
                </div>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  Добавить
                </button>
                <button
                  type="button"
                  onClick={() => setShowUrlForm(false)}
                  className="p-2.5 text-stone-400 hover:text-stone-600 rounded-xl hover:bg-stone-100 transition-colors"
                >
                  <X size={16} />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-stone-100">
              {['Название', 'Тип', 'Размер', 'Статус', 'Дата', ''].map(h => (
                <th
                  key={h}
                  className="px-5 py-3.5 text-left text-xs font-medium text-stone-400 uppercase tracking-wider"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <PageFade
              isLoading={sources === null}
              skeleton={
                <>{Array.from({ length: 5 }).map((_, i) => <TableRowSkeleton key={i} />)}</>
              }
            >
              {sources !== null && sources.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-20 px-8 text-center">
                    <Database size={32} className="mx-auto text-stone-200 dark:text-stone-600 mb-3" strokeWidth={1.5} />
                    <p className="text-sm text-stone-400">Нет источников</p>
                    <p className="text-xs text-stone-300 dark:text-stone-500 mt-1">Загрузите первый документ для начала работы</p>
                  </td>
                </tr>
              ) : (
                sources?.map(s => (
                  <tr
                    key={s.id}
                    className="border-b border-stone-50 hover:bg-stone-50/50 transition-colors"
                  >
                    <td className="px-5 py-4 text-sm text-stone-700 max-w-[240px] truncate">{s.name}</td>
                    <td className="px-5 py-4">
                      <span className="inline-block px-2 py-0.5 text-xs font-medium text-accent bg-accent/10 rounded-md">
                        {s.type}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs text-stone-400 tabular-nums">{formatSize(s.file_size)}</td>
                    <td className="px-5 py-4"><span className={`badge badge-${s.status}`}>{s.status}</span></td>
                    <td className="px-5 py-4 text-xs text-stone-400">{new Date(s.created_at).toLocaleDateString('ru')}</td>
                    <td className="px-5 py-4">
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1.5 text-stone-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </PageFade>
          </tbody>
        </table>
      </div>
    </div>
  )
}
