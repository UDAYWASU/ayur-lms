import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Grid, termLabel, type SlotT, type Term } from '../components/Grid'

export default function Timetable() {
  const { session } = useAuth()
  const [terms, setTerms] = useState<Term[]>([])
  const [termId, setTermId] = useState<number | ''>('')
  const [slots, setSlots] = useState<SlotT[]>([])
  const [err, setErr] = useState('')
  const isStudent = session?.role === 'student'

  useEffect(() => {
    (async () => {
      const t: Term[] = await api('/terms')
      setTerms(t)
      if (isStudent) {
        const h = await api('/me/history')
        const cur = [...h.enrollments].reverse().find((e: any) => e.status === 'active')
        if (cur) setTermId(cur.term_id)
      } else if (t[0]) setTermId(t[0].id)
    })().catch(e => setErr(e.message))
  }, [isStudent])

  useEffect(() => {
    if (termId) api(`/terms/${termId}/timetable`).then(d => setSlots(d.slots)).catch(e => setErr(e.message))
  }, [termId])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">Timetable</h1>
        {!isStudent && (
          <select className="rounded border p-1" value={termId} onChange={e => setTermId(Number(e.target.value))}>
            {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}
          </select>
        )}
      </div>
      {err && <p className="text-red-600">{err}</p>}
      <Grid slots={slots} />
    </div>
  )
}