import csv, io
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session , aliased
from ..db import get_db
from ..models import ClassTerm, Enrollment, Group, Role, Subject, User
from ..security import require
from .users import set_temp_password

router = APIRouter(tags=["academics"])
admin = require(Role.super_admin)
anyone = require(*Role)
staff = require(Role.super_admin, Role.principal, Role.hod, Role.teacher)

class NewTerm(BaseModel):
    batch_no: int
    phase: int = Field(ge=1, le=3)
    start_date: date
    end_date: date | None = None

@router.get("/subjects")
def subjects(db: Session = Depends(get_db), _=Depends(anyone)):
    return [{"id": s.id, "code": s.code, "name": s.name, "phase": s.phase}
            for s in db.scalars(select(Subject).order_by(Subject.phase, Subject.code))]

@router.get("/terms")
def terms(db: Session = Depends(get_db), _=Depends(anyone)):
    return [{"id": t.id, "batch_no": t.batch_no, "phase": t.phase, "start_date": t.start_date,
             "is_active": t.is_active}
            for t in db.scalars(select(ClassTerm).order_by(ClassTerm.phase, ClassTerm.batch_no))]

@router.post("/terms")
def add_term(body: NewTerm, db: Session = Depends(get_db), _=Depends(admin)):
    t = ClassTerm(**body.model_dump())
    db.add(t)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "This batch and phase already exists")
    return {"id": t.id}

MENTOR_ROLES = (Role.teacher, Role.hod, Role.principal)

@router.get("/terms/{term_id}/students")
def students(term_id: int, db: Session = Depends(get_db), _=Depends(staff)):
    M = aliased(User)
    q = (select(Enrollment, User, M.name).join(User, User.id == Enrollment.student_id)
         .outerjoin(M, M.id == User.mentor_id)
         .where(Enrollment.term_id == term_id).order_by(Enrollment.roll_no))
    return [{"enrollment_id": e.id, "student_id": u.id, "login_id": u.login_id, "name": u.name,
             "roll_no": e.roll_no, "group": e.batch_group, "status": e.status,
             "mentor_id": u.mentor_id, "mentor": mentor} for e, u, mentor in db.execute(q)]

@router.get("/mentors/eligible")
def eligible_mentors(db: Session = Depends(get_db), _=Depends(admin)):
    q = select(User).where(User.role.in_(MENTOR_ROLES), User.is_active).order_by(User.name)
    return [{"id": u.id, "name": u.name, "login_id": u.login_id, "role": u.role} for u in db.scalars(q)]

def find_mentor(db, login_id):
    if not login_id or not login_id.strip():
        return None
    m = db.scalar(select(User).where(User.login_id == login_id.strip()))
    if not m or m.role not in MENTOR_ROLES or not m.is_active:
        raise ValueError(f"mentor '{login_id}' is not an active teacher, HOD or principal")
    return m.id

def add_student(db, me, term_id, login_id, name, roll, group, mentor_login):
    login_id, name, roll = login_id.strip(), name.strip(), roll.strip()
    if not (login_id and name and roll):
        raise ValueError("blank value")
    g = group.strip()
    group = Group("all" if g.lower() == "all" else g.upper())
    mentor_id = find_mentor(db, mentor_login)
    u = db.scalar(select(User).where(User.login_id == login_id))
    if u and u.role != Role.student:
        raise ValueError(f"{login_id} is not a student")
    temp = None
    if not u:
        u = User(login_id=login_id, name=name, role=Role.student, created_by=me.id)
        temp = set_temp_password(u)
        db.add(u)
        db.flush()
    if mentor_id:
        u.mentor_id = mentor_id
    db.add(Enrollment(student_id=u.id, term_id=term_id, roll_no=roll, batch_group=group))
    db.flush()
    return {"login_id": login_id, "temp_password": temp} if temp else None

@router.post("/terms/{term_id}/students/import")
def import_students(term_id: int, file: UploadFile, db: Session = Depends(get_db), me: User = Depends(admin)):
    """CSV header: login_id,name,roll_no,group,mentor (mentor = a login ID, optional). All or nothing."""
    if not db.get(ClassTerm, term_id):
        raise HTTPException(404, "Term not found")
    created, line = [], 1
    try:
        rows = csv.DictReader(io.StringIO(file.file.read().decode("utf-8-sig")))
        for line, r in enumerate(rows, start=2):
            acc = add_student(db, me, term_id, r["login_id"], r["name"], r["roll_no"], r["group"], r.get("mentor"))
            if acc:
                created.append(acc)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, f"Line {line}: duplicate roll number or already enrolled")
    except (KeyError, ValueError, AttributeError) as e:
        db.rollback()
        raise HTTPException(400, f"Line {line}: {e}")
    db.commit()
    return {"new_accounts": created}

class NewStudent(BaseModel):
    login_id: str
    name: str
    roll_no: str
    group: Group
    mentor: str | None = None   # mentor's login ID

@router.post("/terms/{term_id}/students")
def add_one(term_id: int, body: NewStudent, db: Session = Depends(get_db), me: User = Depends(admin)):
    if not db.get(ClassTerm, term_id):
        raise HTTPException(404, "Term not found")
    try:
        acc = add_student(db, me, term_id, body.login_id, body.name, body.roll_no, body.group.value, body.mentor)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate roll number or already enrolled")
    except ValueError as e:
        db.rollback()
        raise HTTPException(400, str(e))
    return {"new_account": acc}

class AssignMentor(BaseModel):
    student_ids: list[int] = Field(min_length=1)
    mentor_id: int | None = None   # null removes the mentor

@router.post("/mentors/assign")
def assign_mentor(body: AssignMentor, db: Session = Depends(get_db), _=Depends(admin)):
    if body.mentor_id is not None:
        m = db.get(User, body.mentor_id)
        if not m or m.role not in MENTOR_ROLES or not m.is_active:
            raise HTTPException(400, "Mentor must be an active teacher, HOD or principal")
    studs = db.scalars(select(User).where(User.id.in_(body.student_ids), User.role == Role.student)).all()
    for u in studs:
        u.mentor_id = body.mentor_id
    db.commit()
    return {"updated": len(studs)}