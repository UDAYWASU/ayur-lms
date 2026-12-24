import { useEffect, useMemo, useState } from 'react'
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
  const [groupFilter, setGroupFilter] = useState<'all' | 'A' | 'B'>('all')

  const initFetch = useFetch<{ terms: Term[]; defaultTermId: number | '' }>(async () => {
    const t: Term[] = await api('/terms')
    if (isStudent) {
      const h = await api('/me/history')
        const cur = [...h.enrollments].reverse().find((e: any) => ['active', 'provisional'].includes(e.status))
        .reverse()
        .find((e: { status: string; term_id: number }) => e.status === 'active')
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
  const selectedTerm = useMemo(
    () => terms.find(t => t.id === termId) ?? null,
    [terms, termId],
  )
  const slots = slotsFetch.data?.slots ?? []

  const loading = initFetch.loading || (termId !== '' && slotsFetch.loading)
  const slow = (initFetch.slow && initFetch.loading) || (slotsFetch.slow && slotsFetch.loading)
  const noActiveEnrollment = isStudent && !initFetch.loading && !initFetch.error && termId === ''

  return (
    <div className="space-y-5">
      {/* Print-only institutional header for A4 notice-board exports */}
      <div className="hidden print:block print:border-b print:border-line print:pb-3">
        <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
          P. R. Pote Patil Ayurved College &amp; Hospital, Amravati
        </p>
        <div className="mt-1 flex items-baseline justify-between gap-4">
          <h1 className="text-lg font-semibold text-ink">
            Timetable {selectedTerm ? `— ${termLabel(selectedTerm)}` : ''}
          </h1>
          <span className="text-xs text-ink-muted">
            Printed on {new Date().toLocaleDateString('en-IN')}
            {groupFilter !== 'all' ? ` · Group ${groupFilter}` : ''}
          </span>
        </div>
      </div>

      <div className="no-print">
        <PageHeader
          title="Timetable"
          description={
            selectedTerm
              ? `Weekly schedule for ${termLabel(selectedTerm)} across theory, practical, and activity blocks.`
              : 'Weekly schedule across theory, practical, and activity blocks.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!isStudent && terms.length > 0 && (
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

              {slots.length > 0 && (
                <div className="inline-flex rounded-md border border-line bg-surface-subtle p-0.5">
                  {(['all', 'A', 'B'] as const).map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroupFilter(g)}
                      className={`rounded px-2.5 py-1.5 text-xs transition-colors ${
                        groupFilter === g
                          ? 'bg-surface font-medium text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {g === 'all' ? 'All groups' : `Group ${g}`}
                    </button>
                  ))}
                </div>
              )}

              <Button
                type="button"
                onClick={() => window.print()}
                disabled={loading || slots.length === 0}
              >
                Print A4 landscape
              </Button>
            </div>
          }
        />
      </div>

      {slow && <ColdStartNotice />}

      {initFetch.error && !initFetch.loading && (
        <ErrorState message={initFetch.error} onRetry={initFetch.reload} />
      )}
      {slotsFetch.error && !slotsFetch.loading && (
        <ErrorState message={slotsFetch.error} onRetry={slotsFetch.reload} />
      )}

      {loading ? (
        <Card className="space-y-3 p-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-72 w-full" />
        </Card>
      ) : noActiveEnrollment ? (
        <Card className="px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">No active term enrollment found</p>
          <p className="mt-1 text-xs text-ink-muted">
            Your account is not currently assigned to an active batch. Please contact the academic
            office.
          </p>
        </Card>
      ) : (
        <Grid slots={slots} groupFilter={groupFilter} />
      )}
    </div>
  )
}