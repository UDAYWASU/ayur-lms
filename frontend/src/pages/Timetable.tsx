import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Grid, termLabel, type SlotT, type Term } from '../components/Grid'
import { useFetch } from '../hooks/useFetch'
import {
  Button,
  Card,
  ColdStartNotice,
  ErrorState,
  PageHeader,
  Skeleton,
} from '../components/ui'

export default function Timetable() {
  const { session } = useAuth()
  const isStudent = session?.role === 'student'
  const [termId, setTermId] = useState<number | ''>('')

  const initFetch = useFetch<{ terms: Term[]; defaultTermId: number | '' }>(async () => {
    const t: Term[] = await api('/terms')
    if (isStudent) {
      const h = await api('/me/history')
      const cur = [...h.enrollments].reverse().find((e: any) => e.status === 'active')
      return { terms: t, defaultTermId: cur ? cur.term_id : '' }
    }
    return { terms: t, defaultTermId: t[0]?.id ?? '' }
  }, [isStudent])

  useEffect(() => {
    if (initFetch.data && termId === '') {
      setTermId(initFetch.data.defaultTermId)
    }
  }, [initFetch.data, termId])

  const slotsFetch = useFetch<{ slots: SlotT[] }>(
    () => api(`/terms/${termId}/timetable`),
    [termId],
    { enabled: termId !== '' },
  )

  const terms = initFetch.data?.terms ?? []
  const slots = slotsFetch.data?.slots ?? []
  const loading = initFetch.loading || (termId !== '' && slotsFetch.loading && !slotsFetch.data)
  const slow = (initFetch.slow && initFetch.loading) || (slotsFetch.slow && slotsFetch.loading)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Timetable"
        description="Weekly schedule across theory, practical, and activity blocks."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isStudent && (
              <select
                aria-label="Class term"
                className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
                value={termId}
                onChange={e => setTermId(Number(e.target.value))}
              >
                {terms.map(t => (
                  <option key={t.id} value={t.id}>
                    {termLabel(t)}
                  </option>
                ))}
              </select>
            )}
            <Button type="button" onClick={() => window.print()} className="no-print">
              Print A4 landscape
            </Button>
          </div>
        }
      />

      {slow && <ColdStartNotice />}

      {initFetch.error && !initFetch.loading && (
        <ErrorState message={initFetch.error} onRetry={initFetch.reload} />
      )}
      {slotsFetch.error && !slotsFetch.loading && (
        <ErrorState message={slotsFetch.error} onRetry={slotsFetch.reload} />
      )}

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-72 w-full" />
        </Card>
      ) : (
        <Grid slots={slots} />
      )}
    </div>
  )
}