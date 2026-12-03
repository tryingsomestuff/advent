export type Profile = {
  nickname: string
  solved: Record<string, number[]>
  stars: number
}

export type DayInfo = { day: number; title: string; phaseCount: number }

export type Challenge = {
  day: number
  title: string
  phaseTitles: string[]
  phases: { title: string; prompt: string }[]
}

export type LeaderboardRow = { nickname: string; stars: number; lastStarAt: string }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: { key?: string | null; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.key) headers.Authorization = `Bearer ${options.key}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${import.meta.env.BASE_URL}api${path}`, {
    method: options.body !== undefined ? 'POST' : 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'Erreur du serveur.')
  return data as T
}

export const api = {
  register: (nickname: string) => request<{ key: string; profile: Profile }>('/register', { body: { nickname } }),
  me: (key: string) => request<{ profile: Profile }>('/me', { key }),
  days: () => request<{ openDay: number; days: DayInfo[] }>('/days'),
  day: (day: number, key: string | null) => request<Challenge>(`/days/${day}`, { key }),
  answer: (day: number, answer: string, key: string) =>
    request<{ correct: boolean; profile: Profile }>(`/days/${day}/answer`, { key, body: { answer } }),
  leaderboard: () => request<{ leaderboard: LeaderboardRow[] }>('/leaderboard'),
}
