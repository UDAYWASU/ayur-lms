from collections import defaultdict
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from .. import stats
from ..db import get_db
from ..models import (ClassSession, EnrollStatus as ES, Enrollment, Role, SessionStatus as St,
                      User, slot_teachers)
from ..security import require
from .attendance import ensure_sessions, now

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
         .where(Enrollment.status == ES.active))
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