import csv, io
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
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

@router.get("/terms/{term_id}/students")
def students(term_id: int, db: Session = Depends(get_db), _=Depends(staff)):
    q = (select(Enrollment, User).join(User, User.id == Enrollment.student_id)
         .where(Enrollment.term_id == term_id).order_by(Enrollment.roll_no))
    return [{"enrollment_id": e.id, "student_id": u.id, "login_id": u.login_id, "name": u.name,
             "roll_no": e.roll_no, "group": e.batch_group, "status": e.status} for e, u in db.execute(q)]

@router.post("/terms/{term_id}/students/import")
def import_students(term_id: int, file: UploadFile, db: Session = Depends(get_db), me: User = Depends(admin)):
    """CSV header: login_id,name,roll_no,group. All rows are saved, or none."""
    if not db.get(ClassTerm, term_id):
        raise HTTPException(404, "Term not found")
    created, line = [], 1
    try:
        rows = csv.DictReader(io.StringIO(file.file.read().decode("utf-8-sig")))
        for line, r in enumerate(rows, start=2):
            login_id, name, roll = (r[k].strip() for k in ("login_id", "name", "roll_no"))
            if not (login_id and name and roll):
                raise ValueError("blank value")
            group = Group(r["group"].strip().upper())
            u = db.scalar(select(User).where(User.login_id == login_id))
            if u and u.role != Role.student:
                raise ValueError(f"{login_id} is not a student")
            if not u:
                u = User(login_id=login_id, name=name, role=Role.student, created_by=me.id)
                temp = set_temp_password(u)
                db.add(u)
                db.flush()
                created.append({"login_id": login_id, "temp_password": temp})
            db.add(Enrollment(student_id=u.id, term_id=term_id, roll_no=roll, batch_group=group))
            db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, f"Line {line}: duplicate roll number or already enrolled")
    except (KeyError, ValueError, AttributeError) as e:
        db.rollback()
        raise HTTPException(400, f"Line {line}: {e}")
    db.commit()
    return {"new_accounts": created}