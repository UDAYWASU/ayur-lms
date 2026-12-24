import csv, io, secrets
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import (Attempt, Attendance, Backlog, Department, Enrollment, LeaveRequest, Result,
                      Role, Submission, User)
from ..security import hasher, require

router = APIRouter(tags=["users"])

CAN_CREATE = {
    Role.super_admin: {Role.principal, Role.hod, Role.teacher},
    Role.principal: {Role.hod},
    Role.hod: {Role.teacher},
}
issuer = require(*CAN_CREATE)

class NewUser(BaseModel):
    login_id: str
    name: str
    role: Role
    department_id: int | None = None

class NewDepartment(BaseModel):
    name: str

class EditUser(BaseModel):
    login_id: str = Field(min_length=3)
    name: str = Field(min_length=2)
    department_id: int | None = None

def set_temp_password(u: User):
    temp = secrets.token_urlsafe(8)
    u.password_hash = hasher.hash(temp)
    u.must_change_password = True
    return temp

def make_user(db, me, login_id, name, role, dept):
    if not login_id.strip() or not name.strip():
        raise ValueError("blank value")
    if role not in CAN_CREATE[me.role]:
        raise ValueError(f"You cannot create a {role.value}")
    if me.role == Role.hod:
        dept = me.department_id
    if role in (Role.hod, Role.teacher) and not (dept and db.get(Department, dept)):
        raise ValueError("A valid department is required")
    if role not in (Role.hod, Role.teacher):
        dept = None
    u = User(login_id=login_id.strip(), name=name.strip(), role=role, department_id=dept, created_by=me.id)
    temp = set_temp_password(u)
    db.add(u)
    db.flush()
    return u, temp

@router.post("/departments")
def add_department(body: NewDepartment, db: Session = Depends(get_db),
                   _=Depends(require(Role.super_admin))):
    d = Department(name=body.name.strip())
    db.add(d)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Department exists")
    return {"id": d.id, "name": d.name}

@router.get("/departments")
def departments(db: Session = Depends(get_db), _=Depends(issuer)):
    return [{"id": d.id, "name": d.name} for d in db.scalars(select(Department).order_by(Department.name))]

@router.post("/users")
def create_user(body: NewUser, me: User = Depends(issuer), db: Session = Depends(get_db)):
    try:
        u, temp = make_user(db, me, body.login_id, body.name, body.role, body.department_id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Login ID already exists")
    except ValueError as e:
        db.rollback()
        raise HTTPException(400, str(e))
    return {"id": u.id, "login_id": u.login_id, "temp_password": temp}

@router.post("/users/import")
def import_users(file: UploadFile, me: User = Depends(issuer), db: Session = Depends(get_db)):
    """CSV header: login_id,name,role,department. role is optional if you can create only one role.
    department is a department name (ignored for HODs importing teachers). All rows are saved, or none."""
    allowed = CAN_CREATE[me.role]
    depts = {d.name.lower(): d.id for d in db.scalars(select(Department))}
    created, line = [], 1
    try:
        for line, r in enumerate(csv.DictReader(io.StringIO(file.file.read().decode("utf-8-sig"))), start=2):
            raw = (r.get("role") or "").strip().lower()
            role = Role(raw) if raw else (next(iter(allowed)) if len(allowed) == 1 else None)
            if role is None:
                raise ValueError("role is required")
            dname = (r.get("department") or "").strip().lower()
            dept = depts.get(dname) if dname else None
            if dname and dept is None:
                raise ValueError(f"unknown department '{r['department']}'")
            u, temp = make_user(db, me, r["login_id"], r["name"], role, dept)
            created.append({"login_id": u.login_id, "name": u.name, "role": role.value, "temp_password": temp})
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, f"Line {line}: login ID already exists")
    except (KeyError, ValueError, AttributeError) as e:
        db.rollback()
        raise HTTPException(400, f"Line {line}: {e}")
    db.commit()
    return {"new_accounts": created}

def manageable(user_id: int, me: User = Depends(issuer), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u or u.id == me.id or (me.role != Role.super_admin and u.created_by != me.id):
        raise HTTPException(404, "User not found")
    return u

@router.get("/users")
def list_users(me: User = Depends(issuer), db: Session = Depends(get_db)):
    q = select(User).order_by(User.name)
    if me.role != Role.super_admin:
        q = q.where(User.created_by == me.id)
    return [{"id": u.id, "login_id": u.login_id, "name": u.name, "role": u.role,
             "is_active": u.is_active, "department_id": u.department_id} for u in db.scalars(q)]

@router.put("/users/{user_id}")
def edit_user(b: EditUser, u: User = Depends(manageable), me: User = Depends(issuer),
              db: Session = Depends(get_db)):
    if u.role in (Role.hod, Role.teacher) and me.role != Role.hod:
        if not (b.department_id and db.get(Department, b.department_id)):
            raise HTTPException(400, "A valid department is required")
        u.department_id = b.department_id
    u.login_id, u.name = b.login_id.strip(), b.name.strip()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Login ID already exists")
    return {"ok": True}

@router.delete("/users/{user_id}")
def delete_user(u: User = Depends(manageable), db: Session = Depends(get_db)):
    try:
        if u.role == Role.student:
            eids = db.scalars(select(Enrollment.id).where(Enrollment.student_id == u.id)).all()
            if eids and any(db.scalar(select(col).where(link.in_(eids)).limit(1)) is not None for col, link in (
                    (Attendance.session_id, Attendance.enrollment_id), (Submission.id, Submission.enrollment_id),
                    (Result.id, Result.enrollment_id), (Attempt.id, Attempt.enrollment_id))):
                raise HTTPException(409, "This student has attendance, submissions or results. Disable the account instead.")
            db.execute(delete(Enrollment).where(Enrollment.student_id == u.id))
            db.execute(delete(Backlog).where(Backlog.student_id == u.id))
        db.execute(delete(LeaveRequest).where(LeaveRequest.applicant_id == u.id))
        db.execute(update(User).where(User.mentor_id == u.id).values(mentor_id=None))
        db.delete(u)
        db.flush()
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This user has linked records (timetable slots, classes taken, accounts they created). Disable them instead.")
    return {"ok": True}

@router.post("/users/{user_id}/reset-password")
def reset(u: User = Depends(manageable), db: Session = Depends(get_db)):
    temp = set_temp_password(u)
    db.commit()
    return {"temp_password": temp}

@router.post("/users/{user_id}/toggle-active")
def toggle(u: User = Depends(manageable), db: Session = Depends(get_db)):
    u.is_active = not u.is_active
    db.commit()
    return {"is_active": u.is_active}