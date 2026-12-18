const BASE = import.meta.env.VITE_API_URL

export class ApiError extends Error {
  constructor(public status: number, public detail: any) {
    super(typeof detail === 'string' ? detail : 'Request failed')
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem('token')
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  if (res.status === 401 && token) {
    localStorage.clear()
    location.href = '/login'
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const d = data?.detail
    throw new ApiError(res.status, Array.isArray(d) ? d.map((x: any) => x.msg).join(', ') : d ?? 'Request failed')
  }
  return data
}


export async function upload<T = any>(path: string, file: File): Promise<T> {
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(BASE + path, {
    method: 'POST', body: fd, headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.detail ?? 'Upload failed')
  return data
}