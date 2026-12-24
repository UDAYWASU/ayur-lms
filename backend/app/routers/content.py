from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from .. import storage
from ..db import get_db
from ..models import (Assignment, ClassTerm, EnrollStatus as ES, Enrollment, Material, Offering,
                      Role, Slot, Subject, Submission, User, slot_teachers)
from ..security import require

router = APIRouter(tags=["content"])
anyone = require(*Role)
author = require(Role.super_admin, Role.hod, Role.teacher)
learner = require(Role.student)
LIVE = [ES.active, ES.carrying, ES.provisional]

def get_or_404(db, model, id):
    if not (x := db.get(model, id)):
        raise HTTPException(404, "Not found")
    return x

def teacher_ids(db, oid):
    return set(db.scalars(select(slot_teachers.c.teacher_id)
                          .join(Slot, Slot.id == slot_teachers.c.slot_id).where(Slot.offering_id == oid)))

def can_manage(db, u, oid):
    if u.role == Role.super_admin:
        return True
    ids = teacher_ids(db, oid)
    if u.role == Role.teacher:
        return u.id in ids
    if u.role == Role.hod:
        return u.id in ids or db.scalar(select(User.id).where(
            User.id.in_(ids), User.department_id == u.department_id).limit(1)) is not None
    return False

def enrollment_of(db, u, oid):
    return db.scalar(select(Enrollment).where(
        Enrollment.student_id == u.id, Enrollment.status.in_(LIVE),
        Enrollment.term_id == get_or_404(db, Offering, oid).term_id))

def can_view(db, u, oid):
    if u.role == Role.principal:
        return True
    return enrollment_of(db, u, oid) is not None if u.role == Role.student else can_manage(db, u, oid)

def allow(ok):
    if not ok:
        raise HTTPException(403, "Not allowed")

def own_key(key, prefix):
    if not key.startswith(prefix + "/"):
        raise HTTPException(400, "Invalid file")
    storage.check(key)

@router.get("/my-offerings")
def my_offerings(u: User = Depends(anyone), db: Session = Depends(get_db)):
    q = (select(Offering, ClassTerm, Subject)
         .join(ClassTerm, ClassTerm.id == Offering.term_id)
         .join(Subject, Subject.id == Offering.subject_id).where(ClassTerm.is_active)
         .order_by(ClassTerm.phase, ClassTerm.batch_no, Subject.code))
    if u.role == Role.student:
        q = q.join(Enrollment, Enrollment.term_id == Offering.term_id).where(
            Enrollment.student_id == u.id, Enrollment.status.in_(LIVE))
    rows = db.execute(q).all()
    if u.role in (Role.teacher, Role.hod):
        rows = [r for r in rows if can_manage(db, u, r[0].id)]
    return [{"id": o.id, "subject": s.code, "subject_name": s.name, "batch_no": t.batch_no,
             "phase": t.phase} for o, t, s in rows]

class Sign(BaseModel):
    filename: str
    content_type: str
    size: int = Field(gt=0)

def signed(prefix, b: Sign):
    if b.content_type not in storage.ALLOWED or b.size > storage.MAX:
        raise HTTPException(400, "Allowed: PDF, PNG, JPEG, DOCX, PPTX up to 25 MB")
    key = storage.new_key(prefix, b.filename)
    return {"key": key, "url": storage.upload_url(key, b.content_type, b.size),
            "content_type": b.content_type}

@router.post("/offerings/{oid}/upload-url")
def staff_upload(oid: int, body: Sign, kind: str = "materials", u: User = Depends(author),
                 db: Session = Depends(get_db)):
    allow(can_manage(db, u, oid) and kind in ("materials", "assignments"))
    return signed(f"offerings/{oid}/{kind}", body)

@router.post("/assignments/{aid}/upload-url")
def student_upload(aid: int, body: Sign, u: User = Depends(learner), db: Session = Depends(get_db)):
    a = get_or_404(db, Assignment, aid)
    allow(enrollment_of(db, u, a.offering_id))
    return signed(f"offerings/{a.offering_id}/submissions/{aid}", body)

class NewMaterial(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    file_key: str | None = None
    file_name: str | None = None
    link: str | None = Field(None, pattern=r"^https?://")

@router.post("/offerings/{oid}/materials")
def add_material(oid: int, b: NewMaterial, u: User = Depends(author), db: Session = Depends(get_db)):
    allow(can_manage(db, u, oid))
    if bool(b.file_key) == bool(b.link) or (b.file_key and not b.file_name):
        raise HTTPException(400, "Provide either a file or a link")
    if b.file_key:
        own_key(b.file_key, f"offerings/{oid}/materials")
    m = Material(offering_id=oid, uploaded_by=u.id, **b.model_dump())
    db.add(m)
    db.commit()
    return {"id": m.id}

@router.get("/offerings/{oid}/materials")
def materials(oid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    allow(can_view(db, u, oid))
    q = select(Material, User.name).join(User, User.id == Material.uploaded_by) \
        .where(Material.offering_id == oid).order_by(Material.created_at.desc())
    return [{"id": m.id, "title": m.title, "description": m.description, "file_name": m.file_name,
             "link": m.link, "by": n, "created_at": m.created_at} for m, n in db.execute(q)]

@router.get("/materials/{mid}/download")
def material_url(mid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    m = get_or_404(db, Material, mid)
    allow(can_view(db, u, m.offering_id))
    return {"url": m.link or storage.download_url(m.file_key, m.file_name)}

@router.delete("/materials/{mid}")
def delete_material(mid: int, u: User = Depends(author), db: Session = Depends(get_db)):
    m = get_or_404(db, Material, mid)
    allow(can_manage(db, u, m.offering_id))
    storage.remove(m.file_key)
    db.delete(m)
    db.commit()
    return {"ok": True}

class NewAssignment(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    due_at: datetime
    max_marks: int = Field(gt=0, le=1000)
    file_key: str | None = None
    file_name: str | None = None

@router.post("/offerings/{oid}/assignments")
def add_assignment(oid: int, b: NewAssignment, u: User = Depends(author), db: Session = Depends(get_db)):
    allow(can_manage(db, u, oid))
    if b.file_key:
        own_key(b.file_key, f"offerings/{oid}/assignments")
        if not b.file_name:
            raise HTTPException(400, "file_name required")
    a = Assignment(offering_id=oid, created_by=u.id, **b.model_dump())
    db.add(a)
    db.commit()
    return {"id": a.id}

@router.get("/offerings/{oid}/assignments")
def assignments(oid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    allow(can_view(db, u, oid))
    mine = enrol = None
    if u.role == Role.student:
        enrol = enrollment_of(db, u, oid)
        mine = {s.assignment_id: s for s in db.scalars(
            select(Submission).where(Submission.enrollment_id == enrol.id))}
    out = []
    for a in db.scalars(select(Assignment).where(Assignment.offering_id == oid).order_by(Assignment.due_at.desc())):
        row = {"id": a.id, "title": a.title, "description": a.description, "due_at": a.due_at,
               "max_marks": a.max_marks, "file_name": a.file_name}
        if mine is not None:
            s = mine.get(a.id)
            row["submission"] = s and {"id": s.id, "file_name": s.file_name, "late": s.late,
                                       "marks": s.marks, "remarks": s.remarks}
        out.append(row)
    return out

@router.get("/assignments/{aid}/download")
def assignment_file(aid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    a = get_or_404(db, Assignment, aid)
    allow(can_view(db, u, a.offering_id))
    if not a.file_key:
        raise HTTPException(404, "No attachment")
    return {"url": storage.download_url(a.file_key, a.file_name)}

@router.delete("/assignments/{aid}")
def delete_assignment(aid: int, u: User = Depends(author), db: Session = Depends(get_db)):
    a = get_or_404(db, Assignment, aid)
    allow(can_manage(db, u, a.offering_id))
    if db.scalar(select(Submission.id).where(Submission.assignment_id == aid).limit(1)):
        raise HTTPException(409, "Students have already submitted")
    storage.remove(a.file_key)
    db.delete(a)
    db.commit()
    return {"ok": True}

class Submit(BaseModel):
    file_key: str
    file_name: str

@router.post("/assignments/{aid}/submit")
def submit(aid: int, b: Submit, u: User = Depends(learner), db: Session = Depends(get_db)):
    a = get_or_404(db, Assignment, aid)
    e = enrollment_of(db, u, a.offering_id)
    allow(e)
    own_key(b.file_key, f"offerings/{a.offering_id}/submissions/{aid}")
    s = db.scalar(select(Submission).where(Submission.assignment_id == aid, Submission.enrollment_id == e.id))
    if s and s.marks is not None:
        raise HTTPException(400, "Already graded")
    now = datetime.now(timezone.utc)
    if s:
        storage.remove(s.file_key)
    else:
        s = Submission(assignment_id=aid, enrollment_id=e.id)
        db.add(s)
    s.file_key, s.file_name, s.submitted_at, s.late = b.file_key, b.file_name, now, now > a.due_at
    db.commit()
    return {"late": s.late}

@router.get("/assignments/{aid}/submissions")
def submissions(aid: int, u: User = Depends(author), db: Session = Depends(get_db)):
    a = get_or_404(db, Assignment, aid)
    allow(can_manage(db, u, a.offering_id))
    term_id = db.get(Offering, a.offering_id).term_id
    subs = {s.enrollment_id: s for s in db.scalars(select(Submission).where(Submission.assignment_id == aid))}
    q = (select(Enrollment, User.name).join(User, User.id == Enrollment.student_id)
         .where(Enrollment.term_id == term_id, Enrollment.status.in_(LIVE)).order_by(Enrollment.roll_no))
    return [{"roll_no": e.roll_no, "name": n,
             "submission": (s := subs.get(e.id)) and {
                 "id": s.id, "file_name": s.file_name, "submitted_at": s.submitted_at,
                 "late": s.late, "marks": s.marks, "remarks": s.remarks}}
            for e, n in db.execute(q)]

@router.get("/submissions/{sid}/download")
def submission_file(sid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    s = get_or_404(db, Submission, sid)
    a = db.get(Assignment, s.assignment_id)
    owner = u.role == Role.student and db.get(Enrollment, s.enrollment_id).student_id == u.id
    allow(owner or (u.role != Role.student and can_manage(db, u, a.offering_id)))
    return {"url": storage.download_url(s.file_key, s.file_name)}

class Grade(BaseModel):
    marks: int = Field(ge=0)
    remarks: str | None = None

@router.post("/submissions/{sid}/grade")
def grade(sid: int, b: Grade, u: User = Depends(author), db: Session = Depends(get_db)):
    s = get_or_404(db, Submission, sid)
    a = db.get(Assignment, s.assignment_id)
    allow(can_manage(db, u, a.offering_id))
    if b.marks > a.max_marks:
        raise HTTPException(400, f"Maximum is {a.max_marks}")
    s.marks, s.remarks, s.graded_by = b.marks, b.remarks, u.id
    db.commit()
    return {"ok": True}