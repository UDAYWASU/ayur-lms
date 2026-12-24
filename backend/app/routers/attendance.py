from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import (Attendance, ClassSession, ClassTerm, EnrollStatus, Enrollment, Group,
                      Offering, Role, SessionStatus as St, Slot, Subject, User,AttStatus, Kind,LeaveRequest, LeaveStatus)
from ..security import require
from .timetable import slots_of, version_on
from ..stats import overall, report
from .. import storage
from .content import Sign, own_key, signed

router = APIRouter(tags=["attendance"])
IST = timezone(timedelta(hours=5, minutes=30))
WINDOW = timedelta(hours=24)
staff = require(Role.super_admin, Role.principal, Role.hod, Role.teacher)
marker = require(Role.super_admin, Role.hod, Role.teacher)
manager = require(Role.super_admin, Role.hod)
monitor = require(Role.super_admin, Role.principal, Role.hod)
student = require(Role.student)

def now():
    return datetime.now(IST)

def ensure_sessions(db: Session, day: date):
    """Creates that day's classes from the published timetable, once."""
    if day > now().date():
        return
    for t in db.scalars(select(ClassTerm).where(ClassTerm.is_active, ClassTerm.start_date <= day)).all():
        if t.end_date and day > t.end_date:
            continue
        exists = db.scalar(select(ClassSession.id).join(Offering)
                           .where(Offering.term_id == t.id, ClassSession.on_date == day).limit(1))
        v = None if exists else version_on(db, t.id, day)
        if v:
            db.add_all(ClassSession(slot_id=s.id, offering_id=s.offering_id, on_date=day,
                                    start_time=s.start_time, end_time=s.end_time,
                                    batch_group=s.batch_group, kind=s.kind)
                       for s in slots_of(db, v.id) if s.weekday == day.weekday() and s.offering_id)
    try:
        db.commit()
    except IntegrityError:  # another request created them first
        db.rollback()

def teachers_of(db, s):
    slot = db.get(Slot, s.slot_id) if s.slot_id else None
    return slot.teachers if slot else []

def oversees(db, u, s):
    return u.role == Role.super_admin or (
        u.role == Role.hod and any(t.department_id == u.department_id for t in teachers_of(db, s)))

def may_take(db, u, s):
    if s.taken_by:
        return u.id == s.taken_by
    return u.id in [t.id for t in teachers_of(db, s)]

def visible(db, u, s):
    return u.role == Role.principal or oversees(db, u, s) or may_take(db, u, s)

def get_session(db, session_id):
    if not (s := db.get(ClassSession, session_id)):
        raise HTTPException(404, "Class not found")
    return s

def roster(db, s):
    q = (select(Enrollment, User).join(User, User.id == Enrollment.student_id)
         .join(Offering, Offering.term_id == Enrollment.term_id)
         .where(Offering.id == s.offering_id, Enrollment.status.in_([EnrollStatus.active, EnrollStatus.provisional]))
         .order_by(Enrollment.roll_no))
    if s.batch_group != Group.all:
        q = q.where(Enrollment.batch_group == s.batch_group)
    return db.execute(q).all()

def brief(db, s):
    off = db.get(Offering, s.offering_id)
    term = db.get(ClassTerm, off.term_id)
    taker = db.get(User, s.taken_by) if s.taken_by else None
    return {"id": s.id, "date": s.on_date, "start_time": s.start_time, "end_time": s.end_time,
            "subject": db.get(Subject, off.subject_id).code, "batch_no": term.batch_no,
            "phase": term.phase, "group": s.batch_group, "kind": s.kind, "status": s.status,
            "teachers": [t.name for t in teachers_of(db, s)], "taken_by": taker and taker.name,
            "topic": s.topic}

def sessions_between(db, u, start, end):
    for i in range((end - start).days + 1):
        ensure_sessions(db, start + timedelta(days=i))
    q = (select(ClassSession).where(ClassSession.on_date.between(start, end))
         .order_by(ClassSession.on_date, ClassSession.start_time))
    return [s for s in db.scalars(q) if visible(db, u, s)]

@router.get("/sessions")
def day_sessions(on: date | None = None, u: User = Depends(staff), db: Session = Depends(get_db)):
    day = on or now().date()
    return [brief(db, s) for s in sessions_between(db, u, day, day)]

@router.get("/sessions/{session_id}")
def detail(session_id: int, u: User = Depends(staff), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    if not visible(db, u, s):
        raise HTTPException(403, "Not allowed")
    marks = {r.enrollment_id: r for r in db.scalars(select(Attendance).where(Attendance.session_id == s.id))}
    leave = set(db.scalars(select(LeaveRequest.applicant_id).where(
        LeaveRequest.status == LeaveStatus.approved, LeaveRequest.from_date <= s.on_date,
        LeaveRequest.to_date >= s.on_date)))
    return {**brief(db, s), "has_photo": bool(s.photo_key), "students": [
        {"enrollment_id": e.id, "roll_no": e.roll_no, "name": x.name, "on_leave": x.id in leave,
         "status": marks[e.id].status if e.id in marks else None,
         "reason": marks[e.id].reason if e.id in marks else None}
        for e, x in roster(db, s)]}

class Item(BaseModel):
    status: AttStatus
    reason: str | None = None

class Mark(BaseModel):
    topic: str = Field(min_length=3, max_length=500)
    kind: Kind | None = None            # lecture type actually conducted
    records: dict[int, Item]            # enrollment_id -> status
    photo_key: str | None = None

@router.put("/sessions/{session_id}/attendance")
def mark(session_id: int, body: Mark, u: User = Depends(marker), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    if u.role != Role.super_admin:
        if not may_take(db, u, s):
            raise HTTPException(403, "This is not your class")
        if s.status in (St.cancelled, St.missed):
            raise HTTPException(400, f"Class is marked {s.status.value}")
        start = datetime.combine(s.on_date, s.start_time, IST)
        end = datetime.combine(s.on_date, s.end_time, IST)
        if now() < start:
            raise HTTPException(400, "Class has not started")
        if now() > (s.marked_at or end) + WINDOW:
            raise HTTPException(403, "The 24 hour window is over")
    if set(body.records) != {e.id for e, _ in roster(db, s)}:
        raise HTTPException(400, "Send every student of this class exactly once")
    if any(v.status == AttStatus.excused and len((v.reason or "").strip()) < 3 for v in body.records.values()):
        raise HTTPException(400, "Excused students need a written reason")
    if not body.photo_key and not s.photo_key:
        raise HTTPException(400, "Attach a photo of the class before submitting")
    old_photo = s.photo_key
    if body.photo_key:
        own_key(body.photo_key, f"sessions/{s.id}/photo")
        s.photo_key = body.photo_key
    if u.role != Role.super_admin:
        s.taken_by = u.id
    regular = [t.id for t in teachers_of(db, s)]
    s.status = St.substituted if s.taken_by and s.taken_by not in regular else St.conducted
    s.topic = body.topic.strip()
    if body.kind:
        s.kind = body.kind
    s.marked_at = s.marked_at or now()
    db.execute(delete(Attendance).where(Attendance.session_id == s.id))
    db.add_all(Attendance(session_id=s.id, enrollment_id=k, status=v.status,
                          reason=v.reason.strip() if v.status == AttStatus.excused else None)
               for k, v in body.records.items())
    db.commit()
    if old_photo and body.photo_key and old_photo != body.photo_key:
        storage.remove(old_photo)
    return {"status": s.status}

class Substitute(BaseModel):
    teacher_id: int

@router.post("/sessions/{session_id}/substitute")
def substitute(session_id: int, body: Substitute, u: User = Depends(manager), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    t = db.get(User, body.teacher_id)
    if not oversees(db, u, s):
        raise HTTPException(403, "Not your department")
    if s.marked_at or s.status != St.scheduled:
        raise HTTPException(400, "Class is already closed")
    if not t or not t.is_active or t.role not in (Role.teacher, Role.hod):
        raise HTTPException(400, "Invalid teacher")
    s.taken_by = t.id
    db.commit()
    return {"ok": True}

class SetStatus(BaseModel):
    status: Literal["scheduled", "cancelled", "missed"]
    reason: str | None = None

@router.post("/sessions/{session_id}/status")
def set_status(session_id: int, body: SetStatus, u: User = Depends(manager), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    if not oversees(db, u, s):
        raise HTTPException(403, "Not your department")
    if s.marked_at and u.role != Role.super_admin:
        raise HTTPException(400, "Attendance is already marked")
    db.execute(delete(Attendance).where(Attendance.session_id == s.id))
    s.status, s.topic, s.marked_at = St(body.status), body.reason, None
    if s.status == St.scheduled:
        s.taken_by = None
    db.commit()
    return {"status": s.status}

@router.get("/monitoring")
def monitoring(start: date, end: date, u: User = Depends(monitor), db: Session = Depends(get_db)):
    if not 0 <= (end - start).days <= 31:
        raise HTTPException(400, "Choose a range of up to 31 days")
    rows = sessions_between(db, u, start, end)
    return {"summary": Counter(s.status.value for s in rows), "sessions": [brief(db, s) for s in rows]}

# def report(db, term_id, student_id=None):
#     q = (select(User.id, User.name, Enrollment.roll_no, Subject.code, ClassSession.kind,
#                 ClassSession.start_time, ClassSession.end_time, Attendance.present)
#          .select_from(Attendance)
#          .join(ClassSession, ClassSession.id == Attendance.session_id)
#          .join(Enrollment, Enrollment.id == Attendance.enrollment_id)
#          .join(User, User.id == Enrollment.student_id)
#          .join(Offering, Offering.id == ClassSession.offering_id)
#          .join(Subject, Subject.id == Offering.subject_id)
#          .where(Enrollment.term_id == term_id,
#                 ClassSession.status.in_([St.conducted, St.substituted])))
#     if student_id:
#         q = q.where(User.id == student_id)
#     totals = {}
#     for uid, name, roll, code, kind, a, b, present in db.execute(q):
#         hours = ((b.hour * 60 + b.minute) - (a.hour * 60 + a.minute)) / 60
#         r = totals.setdefault((uid, code, kind), {"name": name, "roll_no": roll, "subject": code,
#                                                   "kind": kind, "attended": 0, "total": 0})
#         r["total"] += hours
#         r["attended"] += hours if present else 0
#     return [{**r, "percent": round(100 * r["attended"] / r["total"], 1),
#              "short": r["attended"] < 0.75 * r["total"]}
#             for r in sorted(totals.values(), key=lambda r: (r["roll_no"], r["subject"], r["kind"]))]

@router.get("/terms/{term_id}/attendance-report")
def term_report(term_id: int, db: Session = Depends(get_db), _=Depends(staff)):
    return report(db, term_id)

@router.get("/me/attendance")
def my_attendance(u: User = Depends(student), db: Session = Depends(get_db)):
    out = []
    for t in db.scalars(select(Enrollment.term_id).where(Enrollment.student_id == u.id)).all():
        subs = report(db, t, u.id)
        out.append({"term_id": t, "subjects": subs, "overall": overall(subs)})
    return out

@router.post("/sessions/{session_id}/photo-url")
def photo_url(session_id: int, body: Sign, u: User = Depends(marker), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    if u.role != Role.super_admin and not may_take(db, u, s):
        raise HTTPException(403, "This is not your class")
    return signed(f"sessions/{session_id}/photo", body)

@router.get("/sessions/{session_id}/photo")
def class_photo(session_id: int, u: User = Depends(staff), db: Session = Depends(get_db)):
    s = get_session(db, session_id)
    if not visible(db, u, s):
        raise HTTPException(403, "Not allowed")
    if not s.photo_key:
        raise HTTPException(404, "No photo")
    return {"url": storage.download_url(s.photo_key, "class-photo.jpg")}