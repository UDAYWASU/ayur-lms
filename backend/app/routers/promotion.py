from collections import Counter
from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import (Backlog, ClassTerm, EnrollStatus as ES, Enrollment, Group, Role,
                      Subject, User)
from ..security import require
from .content import allow, anyone, get_or_404

router = APIRouter(tags=["promotion"])
admin = require(Role.super_admin)

class Item(BaseModel):
    enrollment_id: int
    failed_subject_ids: list[int] = []
    roll_no: str | None = None   # new roll number, if the student moves ahead
    group: Group | None = None

class Promote(BaseModel):
    target_term_id: int | None = None   # same batch, next professional (not needed after III)
    items: list[Item]
    close_term: bool = False

def uncleared(db, student_id, phase):
    return db.scalar(select(Backlog.id).join(Subject, Subject.id == Backlog.subject_id).where(
        Backlog.student_id == student_id, Backlog.cleared.is_(False), Subject.phase == phase).limit(1))

class ProvItem(BaseModel):
    enrollment_id: int
    roll_no: str | None = None   # blank keeps the old roll number
    group: Group | None = None

class Prov(BaseModel):
    target_term_id: int
    items: list[ProvItem] = []

@router.post("/terms/{term_id}/provisional")
def provisional(term_id: int, body: Prov, db: Session = Depends(get_db), _=Depends(admin)):
    """Moves active students to the next professional until results arrive.
    Roll numbers: the ones sent in items, otherwise their old ones."""
    src = get_or_404(db, ClassTerm, term_id)
    target = db.get(ClassTerm, body.target_term_id)
    if src.phase >= 3 or not target or target.batch_no != src.batch_no or target.phase != src.phase + 1:
        raise HTTPException(400, "Pick the next professional of the same batch")
    active = db.scalars(select(Enrollment).where(
        Enrollment.term_id == term_id, Enrollment.status == ES.active)).all()
    if not active:
        raise HTTPException(400, "No active students in this class")
    custom = {i.enrollment_id: i for i in body.items}
    for e in active:
        c = custom.get(e.id)
        roll = c.roll_no.strip() if c and c.roll_no and c.roll_no.strip() else e.roll_no
        db.add(Enrollment(student_id=e.student_id, term_id=target.id, roll_no=roll,
                          batch_group=c.group if c and c.group else e.batch_group, status=ES.provisional))
        e.status = ES.awaiting_result
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A student or roll number already exists in the next class")
    return {"moved": len(active)}


@router.post("/terms/{term_id}/promote")
def promote(term_id: int, body: Promote, dry_run: bool = True, db: Session = Depends(get_db),
            _=Depends(admin)):
    """Defaults to a dry run. Send dry_run=false to save. Handles provisional students too."""
    src = get_or_404(db, ClassTerm, term_id)
    target = None
    if src.phase < 3:
        target = db.get(ClassTerm, body.target_term_id) if body.target_term_id else None
        if not target or target.batch_no != src.batch_no or target.phase != src.phase + 1:
            raise HTTPException(400, "Create the next professional for this batch and pass its id")
    pending = {e.id: e for e in db.scalars(select(Enrollment).where(
        Enrollment.term_id == term_id, Enrollment.status.in_([ES.active, ES.awaiting_result])))}
    if sorted(i.enrollment_id for i in body.items) != sorted(pending):
        raise HTTPException(400, "Send a result for every pending student, exactly once")
    valid = set(db.scalars(select(Subject.id).where(Subject.phase == src.phase)))
    summary = Counter()
    for it in body.items:
        e, fails = pending[it.enrollment_id], set(it.failed_subject_ids)
        if not fails <= valid:
            raise HTTPException(400, "A failed subject is not from this professional")
        for sid in fails:
            b = db.scalar(select(Backlog).where(Backlog.student_id == e.student_id, Backlog.subject_id == sid))
            if b:
                b.cleared, b.cleared_on = False, None
            else:
                db.add(Backlog(student_id=e.student_id, subject_id=sid, origin_term_id=term_id))
        prov = target and db.scalar(select(Enrollment).where(
            Enrollment.student_id == e.student_id, Enrollment.term_id == target.id,
            Enrollment.status == ES.provisional))
        if len(fails) > 2 or (fails and src.phase == 3):
            e.status = ES.detained
            if prov:
                prov.status = ES.reverted
            summary["detained"] += 1
        elif src.phase == 3:
            e.status = ES.passed
            summary["passed"] += 1
        else:
            roll = (it.roll_no or "").strip()
            if prov:
                if roll:
                    prov.roll_no = roll
                if it.group:
                    prov.batch_group = it.group
                prov.status = ES.active
            else:
                if not (roll and it.group):
                    raise HTTPException(400, f"Enrollment {e.id}: roll_no and group are required")
                db.add(Enrollment(student_id=e.student_id, term_id=target.id, roll_no=roll, batch_group=it.group))
            e.status = ES.promoted
            summary["promoted_with_backlog" if fails else "promoted"] += 1
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate roll number in the next professional")
    if body.close_term:
        src.is_active = False
    if dry_run:
        db.rollback()
        return {"dry_run": True, "summary": summary}
    db.commit()
    return {"dry_run": False, "summary": summary}

class Place(BaseModel):
    login_id: str
    roll_no: str
    group: Group

@router.post("/terms/{term_id}/place")
def place(term_id: int, b: Place, db: Session = Depends(get_db), _=Depends(admin)):
    """Puts a detained student into a junior batch's class."""
    target = get_or_404(db, ClassTerm, term_id)
    u = db.scalar(select(User).where(User.login_id == b.login_id.strip(), User.role == Role.student))
    if not u:
        raise HTTPException(404, "Student not found")
    if db.scalar(select(Enrollment.id).where(
            Enrollment.student_id == u.id, Enrollment.status.in_([ES.active, ES.provisional])).limit(1)):
        raise HTTPException(409, "Student is already in a class")
    last = db.scalar(select(Enrollment).where(
        Enrollment.student_id == u.id, Enrollment.status == ES.detained).order_by(Enrollment.id.desc()))
    if not last:
        raise HTTPException(400, "Only detained students can be placed. New students use the CSV import.")
    phase = db.get(ClassTerm, last.term_id).phase
    if target.phase == phase + 1 and uncleared(db, u.id, phase):
        raise HTTPException(400, "Clear the backlog of the previous professional first")
    if target.phase not in (phase, phase + 1):
        raise HTTPException(400, "Choose the same professional (repeat) or the next one")
    db.add(Enrollment(student_id=u.id, term_id=term_id, roll_no=b.roll_no.strip(), batch_group=b.group))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Roll number already used in this class")
    return {"ok": True}

@router.post("/backlogs/{bid}/clear")
def clear_backlog(bid: int, db: Session = Depends(get_db), _=Depends(admin)):
    b = get_or_404(db, Backlog, bid)
    b.cleared, b.cleared_on = True, date.today()
    db.commit()
    return {"ok": True}

@router.post("/enrollments/{eid}/mark-passed")
def mark_passed(eid: int, db: Session = Depends(get_db), _=Depends(admin)):
    """For III Professional students who cleared everything in a supplementary."""
    e = get_or_404(db, Enrollment, eid)
    if e.status != ES.detained or db.get(ClassTerm, e.term_id).phase != 3:
        raise HTTPException(400, "Only detained III Professional students")
    if db.scalar(select(Backlog.id).where(Backlog.student_id == e.student_id, Backlog.cleared.is_(False)).limit(1)):
        raise HTTPException(400, "Backlogs remain")
    e.status = ES.passed
    db.commit()
    return {"ok": True}

def history(db, student_id):
    enrolls = db.execute(select(Enrollment, ClassTerm).join(ClassTerm, ClassTerm.id == Enrollment.term_id)
                         .where(Enrollment.student_id == student_id).order_by(Enrollment.id)).all()
    backlogs = db.execute(select(Backlog, Subject.code).join(Subject, Subject.id == Backlog.subject_id)
                          .where(Backlog.student_id == student_id)).all()
    return {"enrollments": [{"term_id": t.id, "batch_no": t.batch_no, "phase": t.phase,
                             "roll_no": e.roll_no, "group": e.batch_group, "status": e.status}
                            for e, t in enrolls],
            "backlogs": [{"id": b.id, "subject": c, "cleared": b.cleared} for b, c in backlogs]}

@router.get("/students/{student_id}/history")
def student_history(student_id: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    allow(u.role in (Role.super_admin, Role.principal, Role.hod) or u.id == student_id)
    return history(db, student_id)

@router.get("/me/history")
def my_history(u: User = Depends(require(Role.student)), db: Session = Depends(get_db)):
    return history(db, u.id)