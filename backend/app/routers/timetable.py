from datetime import date, time
from itertools import combinations
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import (ClassTerm, Group, Kind, Offering, Role, Slot, Subject,
                      TimetableVersion as Version, User, VersionStatus)
from ..security import require

router = APIRouter(tags=["timetable"])
admin = require(Role.super_admin)
anyone = require(*Role)

class NewVersion(BaseModel):
    term_id: int
    effective_from: date
    copy_from: int | None = None

class SlotIn(BaseModel):
    weekday: int = Field(ge=0, le=5)
    start_time: time
    end_time: time
    subject_id: int | None = None
    label: str | None = None
    batch_group: Group = Group.all
    kind: Kind
    teacher_ids: list[int] = []

    @model_validator(mode="after")
    def check(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        if not (self.subject_id or self.label):
            raise ValueError("Give a subject or a label")
        return self

def get_draft(db: Session, version_id: int):
    v = db.get(Version, version_id)
    if not v or v.status != VersionStatus.draft:
        raise HTTPException(400, "Only drafts can be edited. Copy the version first.")
    return v

def slots_of(db: Session, version_id: int):
    return db.scalars(select(Slot).where(Slot.version_id == version_id)
                      .order_by(Slot.weekday, Slot.start_time)).all()

def version_on(db: Session, term_id: int, day: date):
    return db.scalar(select(Version).where(
        Version.term_id == term_id, Version.status == VersionStatus.published,
        Version.effective_from <= day,
    ).order_by(Version.effective_from.desc(), Version.id.desc()).limit(1))

def show(db: Session, v: Version):
    out = []
    for s in slots_of(db, v.id):
        sub = db.get(Subject, db.get(Offering, s.offering_id).subject_id) if s.offering_id else None
        out.append({"id": s.id, "weekday": s.weekday, "start_time": s.start_time, "end_time": s.end_time,
                    "subject_id": sub and sub.id, "code": sub and sub.code, "label": s.label,
                    "batch_group": s.batch_group, "kind": s.kind,
                    "teachers": [{"id": t.id, "name": t.name} for t in s.teachers]})
    return {"version_id": v.id, "effective_from": v.effective_from, "status": v.status, "slots": out}

def fill(db: Session, slot: Slot, v: Version, body: SlotIn):
    slot.offering_id = None
    if body.subject_id:
        sub = db.get(Subject, body.subject_id)
        if not sub or sub.phase != db.get(ClassTerm, v.term_id).phase:
            raise HTTPException(400, "Subject does not belong to this professional")
        off = db.scalar(select(Offering).where(Offering.term_id == v.term_id, Offering.subject_id == sub.id))
        if not off:
            off = Offering(term_id=v.term_id, subject_id=sub.id)
            db.add(off)
            db.flush()
        slot.offering_id = off.id
    teachers = db.scalars(select(User).where(
        User.id.in_(body.teacher_ids), User.role.in_([Role.teacher, Role.hod]))).all()
    if len(teachers) != len(set(body.teacher_ids)):
        raise HTTPException(400, "Invalid teacher")
    slot.teachers = list(teachers)
    for k, val in body.model_dump(exclude={"subject_id", "teacher_ids"}).items():
        setattr(slot, k, val)

def find_clashes(db: Session, v: Version):
    mine = slots_of(db, v.id)
    others = []
    for t in db.scalars(select(ClassTerm).where(ClassTerm.is_active, ClassTerm.id != v.term_id)):
        if other := version_on(db, t.id, v.effective_from):
            others += slots_of(db, other.id)
    pairs = list(combinations(mine, 2)) + [(a, b) for a in mine for b in others]
    found = []
    for a, b in pairs:
        if a.weekday != b.weekday or a.start_time >= b.end_time or b.start_time >= a.end_time:
            continue
        when = f"day {a.weekday} at {max(a.start_time, b.start_time):%H:%M}"
        for t in set(a.teachers) & set(b.teachers):
            found.append(f"{t.name} is double-booked, {when}")
        if a.version_id == b.version_id and (
                Group.all in (a.batch_group, b.batch_group) or a.batch_group == b.batch_group):
            found.append(f"Same students have two classes, {when}")
    return found

@router.get("/terms/{term_id}/timetable")
def timetable(term_id: int, on: date | None = None, db: Session = Depends(get_db), _=Depends(anyone)):
    v = version_on(db, term_id, on or date.today())
    return show(db, v) if v else {"slots": []}

@router.get("/terms/{term_id}/versions")
def versions(term_id: int, db: Session = Depends(get_db), _=Depends(admin)):
    q = select(Version).where(Version.term_id == term_id).order_by(Version.id.desc())
    return [{"id": v.id, "effective_from": v.effective_from, "status": v.status} for v in db.scalars(q)]

@router.get("/versions/{version_id}")
def get_version(version_id: int, db: Session = Depends(get_db), _=Depends(admin)):
    if not (v := db.get(Version, version_id)):
        raise HTTPException(404, "Not found")
    return show(db, v)

@router.post("/versions")
def new_version(body: NewVersion, db: Session = Depends(get_db), _=Depends(admin)):
    if not db.get(ClassTerm, body.term_id):
        raise HTTPException(404, "Term not found")
    v = Version(term_id=body.term_id, effective_from=body.effective_from)
    db.add(v)
    db.flush()
    if body.copy_from:
        src = db.get(Version, body.copy_from)
        if not src or src.term_id != body.term_id:
            raise HTTPException(400, "Can only copy from the same term")
        for s in slots_of(db, src.id):
            db.add(Slot(version_id=v.id, weekday=s.weekday, start_time=s.start_time, end_time=s.end_time,
                        offering_id=s.offering_id, label=s.label, batch_group=s.batch_group,
                        kind=s.kind, teachers=list(s.teachers)))
    db.commit()
    return {"id": v.id}

@router.post("/versions/{version_id}/slots")
def add_slot(version_id: int, body: SlotIn, db: Session = Depends(get_db), _=Depends(admin)):
    v = get_draft(db, version_id)
    slot = Slot(version_id=v.id)
    fill(db, slot, v, body)
    db.add(slot)
    db.commit()
    return {"id": slot.id}

@router.put("/slots/{slot_id}")
def edit_slot(slot_id: int, body: SlotIn, db: Session = Depends(get_db), _=Depends(admin)):
    if not (slot := db.get(Slot, slot_id)):
        raise HTTPException(404, "Not found")
    fill(db, slot, get_draft(db, slot.version_id), body)
    db.commit()
    return {"ok": True}

@router.delete("/slots/{slot_id}")
def delete_slot(slot_id: int, db: Session = Depends(get_db), _=Depends(admin)):
    if not (slot := db.get(Slot, slot_id)):
        raise HTTPException(404, "Not found")
    get_draft(db, slot.version_id)
    db.delete(slot)
    db.commit()
    return {"ok": True}

@router.post("/versions/{version_id}/publish")
def publish(version_id: int, force: bool = False, db: Session = Depends(get_db), _=Depends(admin)):
    v = get_draft(db, version_id)
    clashes = find_clashes(db, v)
    if clashes and not force:
        raise HTTPException(409, {"clashes": clashes})
    v.status = VersionStatus.published
    db.commit()
    return {"published": True, "warnings": clashes}