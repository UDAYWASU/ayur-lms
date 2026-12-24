from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import LeaveRequest, LeaveStatus as LS, Role, User
from ..security import require

router = APIRouter(prefix="/leaves", tags=["leaves"])
applicant = require(Role.student, Role.teacher, Role.hod)
reviewer = require(Role.super_admin, Role.principal, Role.hod, Role.teacher)

class Apply(BaseModel):
    from_date: date
    to_date: date
    reason: str = Field(min_length=3, max_length=500)

    @model_validator(mode="after")
    def ok(self):
        if self.to_date < self.from_date or (self.to_date - self.from_date).days > 60:
            raise ValueError("Choose a valid range of up to 60 days")
        return self

class Decide(BaseModel):
    approve: bool
    note: str | None = None

def can_decide(me, a):
    return me.role == Role.principal or (a.role == Role.student and a.mentor_id == me.id)

def view(db, l, a, me=None):
    by = db.get(User, l.decided_by) if l.decided_by else None
    d = {"id": l.id, "applicant": a.name, "role": a.role, "from_date": l.from_date, "to_date": l.to_date,
         "days": (l.to_date - l.from_date).days + 1, "reason": l.reason, "status": l.status,
         "decided_by": by.name if by else None, "note": l.decision_note}
    if me:
        d["can_decide"] = l.status == LS.pending and can_decide(me, a)
    return d

@router.post("")
def apply(b: Apply, u: User = Depends(applicant), db: Session = Depends(get_db)):
    l = LeaveRequest(applicant_id=u.id, **b.model_dump())
    db.add(l)
    db.commit()
    return {"id": l.id}

@router.get("/mine")
def mine(u: User = Depends(applicant), db: Session = Depends(get_db)):
    q = select(LeaveRequest).where(LeaveRequest.applicant_id == u.id).order_by(LeaveRequest.id.desc())
    return [view(db, l, u) for l in db.scalars(q)]

@router.get("/inbox")
def inbox(status: LS | None = None, me: User = Depends(reviewer), db: Session = Depends(get_db)):
    q = select(LeaveRequest, User).join(User, User.id == LeaveRequest.applicant_id).order_by(LeaveRequest.id.desc())
    if me.role not in (Role.principal, Role.super_admin):
        q = q.where(User.role == Role.student, User.mentor_id == me.id)
    if status:
        q = q.where(LeaveRequest.status == status)
    return [view(db, l, a, me) for l, a in db.execute(q.limit(300))]

@router.post("/{lid}/decide")
def decide(lid: int, b: Decide, me: User = Depends(reviewer), db: Session = Depends(get_db)):
    l = db.get(LeaveRequest, lid)
    if not l:
        raise HTTPException(404, "Not found")
    if not can_decide(me, db.get(User, l.applicant_id)):
        raise HTTPException(403, "You cannot decide this request")
    if l.status != LS.pending:
        raise HTTPException(400, "Already decided")
    l.status = LS.approved if b.approve else LS.rejected
    l.decided_by, l.decision_note = me.id, (b.note or "").strip() or None
    db.commit()
    return {"status": l.status}

@router.post("/{lid}/cancel")
def cancel(lid: int, u: User = Depends(applicant), db: Session = Depends(get_db)):
    l = db.get(LeaveRequest, lid)
    if not l or l.applicant_id != u.id or l.status != LS.pending:
        raise HTTPException(400, "Only your pending requests can be cancelled")
    l.status = LS.cancelled
    db.commit()
    return {"ok": True}