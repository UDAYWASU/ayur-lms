import { useCallback, useEffect, useRef, useState } from 'react'

export type FetchState<T> = {
  data: T | null
  loading: boolean
  error: string | null
  slow: boolean
  reload: () => void
}

export function useFetch<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[] = [],
  options?: { enabled?: boolean; slowThresholdMs?: number },
): FetchState<T> {
  const enabled = options?.enabled ?? true
  const slowThresholdMs = options?.slowThresholdMs ?? 4000

  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState<boolean>(enabled)
  const [error, setError] = useState<string | null>(null)
  const [slow, setSlow] = useState<boolean>(false)
  const [tick, setTick] = useState(0)

  const reqIdRef = useRef(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const reload = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      setSlow(false)
      return
    }

    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    setSlow(false)

    const timer = window.setTimeout(() => {
      if (reqId === reqIdRef.current) setSlow(true)
    }, slowThresholdMs)

    fetcherRef
      .current()
      .then(result => {
        if (reqId !== reqIdRef.current) return
        setData(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (reqId !== reqIdRef.current) return
        const msg = err instanceof Error ? err.message : 'Something went wrong.'
        setError(msg)
      })
      .finally(() => {
        window.clearTimeout(timer)
        if (reqId !== reqIdRef.current) return
        setLoading(false)
        setSlow(false)
      })

    return () => {
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, tick, slowThresholdMs])

  return { data, loading, error, slow, reload }
}