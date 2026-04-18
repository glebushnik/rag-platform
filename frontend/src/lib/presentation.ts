export const BRAND = {
  name: 'Northpath',
  label: 'Knowledge operations workspace',
  description:
    'Northpath помогает командам собирать внутренние материалы, ссылки и программы обучения в одном рабочем контуре.',
}

export const ROUTES = {
  landing: '/',
  auth: '/auth',
  app: '/app',
  sources: '/app/sources',
  courses: '/app/courses',
  admin: '/app/admin',
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'В очереди',
  processing: 'В обработке',
  ready: 'Готово',
  generating: 'Собирается',
  error: 'Нужна проверка',
}

export function getStatusLabel(status: string) {
  return STATUS_LABELS[status] ?? status
}

export function getSourceTypeLabel(type: string) {
  const normalized = type.toLowerCase()

  if (normalized.includes('pdf')) return 'PDF'
  if (normalized.includes('doc')) return 'DOCX'
  if (normalized.includes('ppt')) return 'PPTX'
  if (normalized.includes('txt') || normalized.includes('plain')) return 'TXT'
  if (
    normalized.includes('url') ||
    normalized.includes('http') ||
    normalized.includes('html') ||
    normalized.includes('web')
  ) {
    return 'Веб-страница'
  }

  return type.toUpperCase()
}

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(date: string) {
  return new Date(date).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
