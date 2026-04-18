import api from './client'

export interface QuizItem {
  question: string
  answer: string
}
export interface CourseSection {
  title: string
  content: string
  key_points: string[]
  quiz?: QuizItem[]
}
export interface CourseModule {
  title: string
  description?: string
  sections: CourseSection[]
}
export interface CourseContent {
  title: string; description: string; learning_objectives: string[]
  modules: CourseModule[]
  conclusion: string
}
export interface Course {
  id: string; title: string; topic: string; status: string
  content?: CourseContent; created_at: string
  generation_step?: number | null
  generation_step_name?: string | null
}
export interface Direction { id: string; title: string; description: string; icon: string }
export interface Tone { id: string; title: string; description: string }

export interface CourseProgress {
  completed_sections: string[]
  total_sections: number
  percent: number
}

export const coursesApi = {
  list: () => api.get<Course[]>('/courses').then(r => r.data),
  get: (id: string) => api.get<Course>(`/courses/${id}`).then(r => r.data),
  create: (topic: string, sourceIds?: string[], directionId?: string, toneId?: string) =>
    api.post<Course>('/courses', {
      topic, source_ids: sourceIds,
      direction_id: directionId, tone_id: toneId ?? 'normal',
    }).then(r => r.data),
  delete: (id: string) => api.delete(`/courses/${id}`),
  directions: () => api.get<Direction[]>('/directions').then(r => r.data),
  tones: () => api.get<Tone[]>('/tones').then(r => r.data),
  favorites: () => api.get<Course[]>('/courses/favorites').then(r => r.data),
  toggleFavorite: (courseId: string) =>
    api.post<{ is_favorite: boolean }>(`/courses/${courseId}/favorite`).then(r => r.data),
  getProgress: (courseId: string) =>
    api.get<CourseProgress>(`/courses/${courseId}/progress`).then(r => r.data),
  updateProgress: (courseId: string, sectionKey: string, completed: boolean) =>
    api.put(`/courses/${courseId}/progress`, { section_key: sectionKey, completed }).then(r => r.data),
  exportPdf: (courseId: string) =>
    api.get(`/courses/${courseId}/export/pdf`, { responseType: 'blob' }).then(r => r.data),
}

export const adminApi = {
  getPrompt: (name: string) => api.get(`/admin/prompts/${name}`).then(r => r.data),
  updatePrompt: (name: string, data: { system_prompt: string; user_prompt_template: string }) =>
    api.put(`/admin/prompts/${name}`, data).then(r => r.data),
  llmLogs: (limit = 50) => api.get(`/admin/llm-logs?limit=${limit}`).then(r => r.data),
}
