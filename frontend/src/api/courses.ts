import api from './client'

export interface QuizItem {
  question: string
  // MCQ format (new courses)
  options?: string[]
  correct?: number
  explanation?: string
  // Legacy Q&A format (old courses)
  answer?: string
  // Source info (from quiz endpoint)
  module_title?: string
  module_index?: number
}

export interface QuizData {
  course_id: string
  course_title: string
  total_questions: number
  time_limit_seconds: number
  questions: QuizItem[]
}

export interface QuizSubmitResult {
  score: number
  total: number
  percent: number
  correct_answers: number[]
  rank: number
}

export interface LeaderboardEntry {
  rank: number
  user_name: string
  score: number
  total: number
  percent: number
  time_spent_seconds: number
  created_at: string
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
  getQuiz: (courseId: string) =>
    api.get<QuizData>(`/courses/${courseId}/quiz`).then(r => r.data),
  submitQuiz: (courseId: string, data: { answers: number[]; time_spent_seconds: number; user_name?: string }) =>
    api.post<QuizSubmitResult>(`/courses/${courseId}/quiz/submit`, data).then(r => r.data),
  getLeaderboard: (courseId: string) =>
    api.get<LeaderboardEntry[]>(`/courses/${courseId}/quiz/leaderboard`).then(r => r.data),
}

export interface LLMProvider {
  id: string
  display_name: string
  api_key_set: boolean
  api_key_preview: string
  api_base: string
  folder_id: string
  enabled: boolean
  updated_at: string
}

export interface LLMStepConfig {
  step_name: string
  provider_id: string
  model: string
  provider_name: string
  updated_at: string
}

export const adminApi = {
  getPrompt: (name: string) => api.get(`/admin/prompts/${name}`).then(r => r.data),
  updatePrompt: (name: string, data: { system_prompt: string; user_prompt_template: string }) =>
    api.put(`/admin/prompts/${name}`, data).then(r => r.data),
  llmLogs: (limit = 50) => api.get(`/admin/llm-logs?limit=${limit}`).then(r => r.data),
  getLLMProviders: () => api.get<LLMProvider[]>('/admin/llm-providers').then(r => r.data),
  updateLLMProvider: (
    id: string,
    data: { api_key?: string; api_base?: string; folder_id?: string; enabled?: boolean },
  ) => api.put(`/admin/llm-providers/${id}`, data).then(r => r.data),
  getLLMStepConfigs: () => api.get<LLMStepConfig[]>('/admin/llm-step-configs').then(r => r.data),
  updateLLMStepConfig: (stepName: string, data: { provider_id: string; model: string }) =>
    api.put(`/admin/llm-step-configs/${stepName}`, data).then(r => r.data),
}
