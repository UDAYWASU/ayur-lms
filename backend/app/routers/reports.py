from collections import defaultdict
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from .. import stats
from ..db import get_db
from ..models import (ClassSession, EnrollStatus as ES, Enrollment, Role, SessionStatus as St,
                      User, slot_teachers,AttStatus)
from ..security import require
from .attendance import ensure_sessions, now
from collections import Counter, defaultdict


router = APIRouter(prefix="/reports", tags=["reports"])
admin = require(Role.super_admin)

def span(start, end, limit=366):
    end = end or now().date()
    start = start or end - timedelta(days=29)
    if not 0 <= (end - start).days <= limit:
        raise HTTPException(400, f"Choose a range of up to {limit} days")
    return start, end

@router.get("/shortage")
def shortage(term_id: int | None = None, start: date | None = None, end: date | None = None,
             db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    return [r for r in stats.summarize(stats.fetch(db, term_id, None, s, e)) if r["short"]]

@router.get("/bunks")
def bunk_report(term_id: int | None = None, start: date | None = None, end: date | None = None,
                db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    return stats.bunks(stats.fetch(db, term_id, None, s, e))

@router.get("/excused")
def excused_report(term_id: int | None = None, start: date | None = None, end: date | None = None,
                   db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    return stats.excused(stats.fetch(db, term_id, None, s, e))

@router.get("/daily")
def daily(term_id: int | None = None, start: date | None = None, end: date | None = None,
          db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    g = {}
    for r in stats.fetch(db, term_id, None, s, e):
        x = g.setdefault((r.term_id, r.on_date), {"term_id": r.term_id, "date": r.on_date,
                                                   "sess": set(), "present": 0, "absent": 0, "excused": 0})
        x["sess"].add(r.sess)
        x[r.status.value] += 1
    out = []
    for x in sorted(g.values(), key=lambda x: (x["date"], x["term_id"]), reverse=True):
        n = x["present"] + x["absent"] + x["excused"]
        out.append({"term_id": x["term_id"], "date": x["date"], "sessions": len(x.pop("sess")),
                    "present": x["present"], "absent": x["absent"], "excused": x["excused"],
                    "percent": round(100 * (x["present"] + x["excused"]) / n, 1)})
    return out

@router.get("/teachers")
def teachers(start: date | None = None, end: date | None = None,
             db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end, 62)
    d = s
    while d <= min(e, now().date()):
        ensure_sessions(db, d)
        d += timedelta(days=1)
    planned = defaultdict(list)
    for slot_id, tid in db.execute(select(slot_teachers.c.slot_id, slot_teachers.c.teacher_id)):
        planned[slot_id].append(tid)
    key = {St.conducted: "conducted", St.missed: "missed", St.cancelled: "cancelled",
           St.substituted: "substituted_out"}
    acc = defaultdict(lambda: defaultdict(int))
    for x in db.scalars(select(ClassSession).where(ClassSession.on_date.between(s, e))):
        for tid in planned.get(x.slot_id, []):
            acc[tid]["scheduled"] += 1
            acc[tid][key.get(x.status, "pending")] += 1
        if x.status == St.substituted and x.taken_by:
            acc[x.taken_by]["substituted_in"] += 1
    names = {u.id: u.name for u in db.scalars(select(User).where(User.id.in_(list(acc))))}
    return sorted(({"teacher": names.get(t, "?"), **{k: a[k] for k in (
        "scheduled", "conducted", "missed", "cancelled", "substituted_out", "substituted_in", "pending")}}
        for t, a in acc.items()), key=lambda r: r["teacher"])

@router.get("/mentors")
def mentors(term_id: int | None = None, start: date | None = None, end: date | None = None,
            db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    short = defaultdict(int)
    for r in stats.summarize(stats.fetch(db, term_id, None, s, e)):
        if r["short"]:
            short[r["student_id"]] += 1
    q = (select(User.id, User.mentor_id).join(Enrollment, Enrollment.student_id == User.id)
         .where(Enrollment.status.in_([ES.active, ES.provisional])))
    if term_id:
        q = q.where(Enrollment.term_id == term_id)
    names = {u.id: u.name for u in db.scalars(select(User).where(
        User.role.in_([Role.teacher, Role.hod, Role.principal])))}
    acc = {}
    for sid, mid in db.execute(q).all():
        x = acc.setdefault(mid, {"mentor": names.get(mid, "Unassigned"), "mentees": 0,
                                 "students_short": 0, "shortage_entries": 0})
        x["mentees"] += 1
        if short[sid]:
            x["students_short"] += 1
            x["shortage_entries"] += short[sid]
    return sorted(acc.values(), key=lambda x: (x["mentor"] == "Unassigned", x["mentor"]))





BANDS = [(0, 50, "<50"), (50, 60, "50-60"), (60, 70, "60-70"), (70, 75, "70-75"), (75, 85, "75-85"), (85, 101, "85+")]
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
COLORS = {"present": "#047857", "absent": "#dc2626", "excused": "#f59e0b"}

def pct(a, n):
    return round(100 * a / n, 1) if n else None

@router.get("/analytics")
def analytics(term_id: int | None = None, start: date | None = None, end: date | None = None,
              db: Session = Depends(get_db), _=Depends(admin)):
    s, e = span(start, end)
    rows = stats.fetch(db, term_id, None, s, e)
    if not rows:
        return {"empty": True}
    stud, daily, wd, hr = (defaultdict(lambda: [0, 0]) for _ in range(4))
    names, mix = {}, Counter()
    for r in rows:
        a = r.status != AttStatus.absent
        mix[r.status.value] += 1
        for acc, k in ((stud, r.sid), (daily, r.on_date), (wd, r.on_date.weekday()), (hr, r.start_time.hour)):
            acc[k][0] += a
            acc[k][1] += 1
        names[r.sid] = (r.name, r.roll_no, r.term_id)
    summary, bk = stats.summarize(rows), stats.bunks(rows)
    ov = stats.overall(summary)
    short, border, nshort, subj = set(), set(), Counter(), defaultdict(lambda: [0, 0])
    for x in summary:
        if x["short"]:
            short.add(x["student_id"])
            nshort[x["student_id"]] += 1
        elif x["percent"] < x["required"] + 5:
            border.add(x["student_id"])
        subj[(x["subject"], x["kind"])][0] += x["attended"]
        subj[(x["subject"], x["kind"])][1] += x["total"]
    border -= short
    bcount = Counter(b["student_id"] for b in bk)
    hot = Counter(m.split()[0] for b in bk for m in b["missed"])
    students = sorted(({"name": names[i][0], "roll_no": names[i][1], "term_id": names[i][2],
                        "percent": pct(*v), "short_subjects": nshort[i], "bunks": bcount[i]}
                       for i, v in stud.items()), key=lambda x: x["percent"])
    series = [{"date": d.isoformat(), "percent": pct(*v)} for d, v in sorted(daily.items())]
    for i, p in enumerate(series):
        w = [q["percent"] for q in series[max(0, i - 6): i + 1]]
        p["avg7"] = round(sum(w) / len(w), 1)
    weekday = [{"name": DAYS[k], "percent": pct(*v), "classes": v[1]} for k, v in sorted(wd.items())]
    hour = [{"name": f"{k:02d}:00", "percent": pct(*v), "classes": v[1]} for k, v in sorted(hr.items())]

    def sp(c, k):
        v = subj.get((c, k))
        return pct(*v) if v else None
    subjects = [{"name": c, "theory": sp(c, "theory"), "practical": sp(c, "practical")}
                for c in sorted({k[0] for k in subj})]

    sessions = len({r.sess for r in rows})
    tot_a, tot_n = sum(v[0] for v in stud.values()), sum(v[1] for v in stud.values())
    overall_pct = pct(tot_a, tot_n)
    ins = [f"Overall attendance is {overall_pct}% across {sessions} classes and {len(stud)} students."]
    ranked = sorted((pct(*v), k) for k, v in subj.items())
    if len(ranked) > 1:
        (lp, (lc, lk)), (hp, (hc, hk)) = ranked[0], ranked[-1]
        ins.append(f"Weakest subject: {lc} ({lk}) at {lp}%. Strongest: {hc} ({hk}) at {hp}%.")
    if len(weekday) > 1:
        lo, hi = min(weekday, key=lambda x: x["percent"]), max(weekday, key=lambda x: x["percent"])
        if hi["percent"] - lo["percent"] >= 3:
            ins.append(f"{lo['name']} has the lowest attendance ({lo['percent']}%), "
                       f"{round(hi['percent'] - lo['percent'], 1)} points below {hi['name']}.")
    am = [sum(v[i] for k, v in hr.items() if k < 13) for i in (0, 1)]
    pm = [sum(v[i] for k, v in hr.items() if k >= 13) for i in (0, 1)]
    if am[1] and pm[1]:
        gap = round(pct(*am) - pct(*pm), 1)
        if abs(gap) >= 3:
            ins.append(f"Afternoon classes ({pct(*pm)}%) are {abs(gap)} points "
                       f"{'below' if gap > 0 else 'above'} morning classes ({pct(*am)}%).")
    if len(series) >= 6:
        h = len(series) // 2
        f1 = sum(q["percent"] for q in series[:h]) / h
        f2 = sum(q["percent"] for q in series[h:]) / (len(series) - h)
        if abs(f2 - f1) >= 2:
            ins.append(f"Attendance {'rose' if f2 > f1 else 'fell'} by {round(abs(f2 - f1), 1)} points "
                       "from the first to the second half of this period.")
    ins.append(f"{len(short)} students ({pct(len(short), len(stud))}%) are below the minimum in at least one "
               f"subject; {len(border)} more are within 5 points of it.")
    if bk:
        top3 = sum(c for _, c in bcount.most_common(3))
        ins.append(f"{len(bk)} bunking incidents by {len(bcount)} students; the 3 most frequent account for "
                   f"{pct(top3, len(bk))}% of them.")
        ins.append(f"Students most often leave during {hot.most_common(1)[0][0]} classes.")
    if mix["excused"]:
        ins.append(f"{mix['excused']} excused entries ({pct(mix['excused'], len(rows))}% of all records).")

    return {
        "empty": False, "insights": ins, "daily": series, "weekday": weekday, "hour": hour, "subjects": subjects,
        "kpi": {"overall": overall_pct, "theory": ov["theory"], "practical": ov["practical"], "classes": sessions,
                "students": len(stud), "short": len(short), "borderline": len(border),
                "bunks": len(bk), "excused": mix["excused"]},
        "bands": [{"name": lbl, "value": sum(1 for x in students if a <= x["percent"] < b),
                   "fill": "#dc2626" if b <= 75 else "#047857"} for a, b, lbl in BANDS],
        "mix": [{"name": k.title(), "value": v, "fill": COLORS[k]} for k, v in mix.items()],
        "offenders": [{"name": f"{names[i][1]} {names[i][0]}", "value": c} for i, c in bcount.most_common(10)],
        "hotspots": [{"name": c, "value": n} for c, n in hot.most_common(8)],
        "at_risk": [x for x in students if x["short_subjects"]][:15],
    }