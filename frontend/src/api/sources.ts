import api from './client'

export interface Source {
  id: string; name: string; type: string; status: string
  file_size?: number; created_at: string; error_message?: string
}

export const sourcesApi = {
  list: () => api.get<Source[]>('/sources').then(r => r.data),
  upload: (file: File) => {
    const fd = new FormData(); fd.append('file', file)
    return api.post<Source>('/sources/upload', fd).then(r => r.data)
  },
  ingestUrl: (url: string, name?: string) =>
    api.post<Source>('/sources/url', { url, name }).then(r => r.data),
  delete: (id: string) => api.delete(`/sources/${id}`),
}
