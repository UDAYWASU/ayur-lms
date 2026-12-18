from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import (Attempt, Enrollment, Offering, Question, Result, Role, Subject, Test,
                      TestKind, TestType, User)
from ..security import require
from .content import LIVE, allow, anyone, author, can_manage, can_view, enrollment_of, get_or_404, learner

router = APIRouter(tags=["assessments"])
staff = require(Role.super_admin, Role.principal, Role.hod, Role.teacher)
GRACE = timedelta(seconds=60)

def now():
    return datetime.now(timezone.utc)

def deadline(t, a):
    return min(a.started_at + timedelta(minutes=t.duration_min), t.closes_at)

def managed(db, u, tid):
    t = get_or_404(db, Test, tid)
    allow(can_manage(db, u, t.offering_id))
    return t

def roster(db, t):
    term = db.get(Offering, t.offering_id).term_id
    return db.execute(select(Enrollment, User.name).join(User, User.id == Enrollment.student_id)
                      .where(Enrollment.term_id == term, Enrollment.status.in_(LIVE))
                      .order_by(Enrollment.roll_no)).all()

def result_row(db, tid, eid):
    r = db.scalar(select(Result).where(Result.test_id == tid, Result.enrollment_id == eid))
    if not r:
        r = Result(test_id=tid, enrollment_id=eid)
        db.add(r)
    return r

def grade(db, t, a, answers):
    qs = db.scalars(select(Question).where(Question.test_id == t.id)).all()
    score = sum(q.marks for q in qs if answers.get(str(q.id)) == q.correct)
    a.answers, a.submitted_at = answers, now()
    result_row(db, t.id, a.enrollment_id).marks = score
    return score

def finalize_expired(db, t):
    if t.kind != TestKind.mcq:
        return
    for a in db.scalars(select(Attempt).where(Attempt.test_id == t.id, Attempt.submitted_at.is_(None))):
        if now() > deadline(t, a) + GRACE:
            grade(db, t, a, {})
    db.commit()

class NewTest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    kind: TestKind
    test_type: TestType
    max_marks: int = Field(0, ge=0, le=1000)
    held_on: date | None = None
    duration_min: int | None = Field(None, ge=1, le=300)
    opens_at: datetime | None = None
    closes_at: datetime | None = None

    @model_validator(mode="after")
    def check(self):
        if self.kind == TestKind.written and self.max_marks < 1:
            raise ValueError("max_marks is required for a written test")
        if self.kind == TestKind.mcq:
            if not (self.duration_min and self.opens_at and self.closes_at and self.closes_at > self.opens_at):
                raise ValueError("MCQ needs duration_min, opens_at and a later closes_at")
            self.max_marks = 0  # calculated from questions
        return self

@router.post("/offerings/{oid}/tests")
def add_test(oid: int, b: NewTest, u: User = Depends(author), db: Session = Depends(get_db)):
    allow(can_manage(db, u, oid))
    t = Test(offering_id=oid, created_by=u.id, **b.model_dump())
    db.add(t)
    db.commit()
    return {"id": t.id}

@router.get("/offerings/{oid}/tests")
def tests(oid: int, u: User = Depends(anyone), db: Session = Depends(get_db)):
    allow(can_view(db, u, oid))
    e = enrollment_of(db, u, oid) if u.role == Role.student else None
    out = []
    for t in db.scalars(select(Test).where(Test.offering_id == oid).order_by(Test.id.desc())):
        if e and not t.published:
            continue
        row = {"id": t.id, "title": t.title, "kind": t.kind, "test_type": t.test_type,
               "max_marks": t.max_marks, "held_on": t.held_on, "duration_min": t.duration_min,
               "opens_at": t.opens_at, "closes_at": t.closes_at,
               "published": t.published, "results_released": t.results_released}
        if e and t.kind == TestKind.mcq:
            a = db.scalar(select(Attempt).where(Attempt.test_id == t.id, Attempt.enrollment_id == e.id))
            row["my_status"] = None if not a else "submitted" if a.submitted_at else "in_progress"
        out.append(row)
    return out

class Q(BaseModel):
    text: str = Field(min_length=3)
    options: list[str] = Field(min_length=2, max_length=6)
    correct: int
    marks: int = Field(1, ge=1, le=20)

    @model_validator(mode="after")
    def ok(self):
        if not 0 <= self.correct < len(self.options):
            raise ValueError("correct must be the index of an option")
        return self

@router.put("/tests/{tid}/questions")
def set_questions(tid: int, body: list[Q], u: User = Depends(author), db: Session = Depends(get_db)):
    t = managed(db, u, tid)
    if t.kind != TestKind.mcq:
        raise HTTPException(400, "Not an MCQ test")
    if db.scalar(select(Attempt.id).where(Attempt.test_id == tid).limit(1)):
        raise HTTPException(409, "Students have already started this test")
    db.execute(delete(Question).where(Question.test_id == tid))
    db.add_all(Question(test_id=tid, position=i, **q.model_dump()) for i, q in enumerate(body))
    t.max_marks = sum(q.marks for q in body)
    db.commit()
    return {"max_marks": t.max_marks}

@router.get("/tests/{tid}/questions")
def get_questions(tid: int, u: User = Depends(author), db: Session = Depends(get_db)):
    managed(db, u, tid)
    return [{"id": q.id, "text": q.text, "options": q.options, "correct": q.correct, "marks": q.marks}
            for q in db.scalars(select(Question).where(Question.test_id == tid).order_by(Question.position))]

@router.post("/tests/{tid}/publish")
def publish(tid: int, on: bool = True, u: User = Depends(author), db: Session = Depends(get_db)):
    t = managed(db, u, tid)
    if on and t.kind == TestKind.mcq and t.max_marks == 0:
        raise HTTPException(400, "Add questions first")
    if not on and t.kind == TestKind.mcq and db.scalar(select(Attempt.id).where(Attempt.test_id == tid).limit(1)):
        raise HTTPException(409, "Students have already started this test")
    t.published = on
    db.commit()
    return {"published": on}

@router.post("/tests/{tid}/release")
def release(tid: int, on: bool = True, u: User = Depends(author), db: Session = Depends(get_db)):
    t = managed(db, u, tid)
    if on and t.kind == TestKind.mcq:
        if now() < t.closes_at:
            raise HTTPException(400, "Wait until the test closes")
        finalize_expired(db, t)
    t.results_released = on
    db.commit()
    return {"results_released": on}

def student_mcq(db, u, tid):
    t = get_or_404(db, Test, tid)
    e = enrollment_of(db, u, t.offering_id)
    allow(e and t.published and t.kind == TestKind.mcq)
    a = db.scalar(select(Attempt).where(Attempt.test_id == tid, Attempt.enrollment_id == e.id))
    return t, e, a

@router.post("/tests/{tid}/start")
def start(tid: int, u: User = Depends(learner), db: Session = Depends(get_db)):
    t, e, a = student_mcq(db, u, tid)
    if a and a.submitted_at:
        raise HTTPException(400, "Already submitted")
    if not a:
        if not t.opens_at <= now() < t.closes_at:
            raise HTTPException(400, "The test is not open")
        a = Attempt(test_id=tid, enrollment_id=e.id, started_at=now(), answers={})
        db.add(a)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            a = student_mcq(db, u, tid)[2]
    if now() > deadline(t, a):
        raise HTTPException(400, "Time is up")
    qs = db.scalars(select(Question).where(Question.test_id == tid).order_by(Question.position))
    return {"deadline": deadline(t, a), "questions": [
        {"id": q.id, "text": q.text, "options": q.options, "marks": q.marks} for q in qs]}

class Answers(BaseModel):
    answers: dict[int, int]  # question_id -> chosen option index

@router.post("/tests/{tid}/submit")
def submit(tid: int, b: Answers, u: User = Depends(learner), db: Session = Depends(get_db)):
    t, e, a = student_mcq(db, u, tid)
    if not a or a.submitted_at:
        raise HTTPException(400, "Nothing to submit")
    late = now() > deadline(t, a) + GRACE
    score = grade(db, t, a, {} if late else {str(k): v for k, v in b.answers.items()})
    db.commit()
    if late:
        raise HTTPException(400, "Time was up. Your attempt was recorded without answers.")
    return {"submitted": True, **({"score": score, "max_marks": t.max_marks} if t.results_released else {})}

@router.put("/tests/{tid}/marks")
def set_marks(tid: int, body: dict[int, float | None], u: User = Depends(author), db: Session = Depends(get_db)):
    """enrollment_id -> marks, or null for absent."""
    t = managed(db, u, tid)
    if t.kind != TestKind.written:
        raise HTTPException(400, "Marks are entered only for written tests")
    if not set(body) <= {e.id for e, _ in roster(db, t)}:
        raise HTTPException(400, "Unknown student in this class")
    if any(v is not None and not 0 <= v <= t.max_marks for v in body.values()):
        raise HTTPException(400, f"Marks must be between 0 and {t.max_marks}")
    for eid, v in body.items():
        result_row(db, tid, eid).marks = v
    db.commit()
    return {"saved": len(body)}

@router.get("/tests/{tid}/results")
def results(tid: int, u: User = Depends(staff), db: Session = Depends(get_db)):
    t = get_or_404(db, Test, tid)
    allow(can_view(db, u, t.offering_id))
    finalize_expired(db, t)
    saved = {r.enrollment_id: r for r in db.scalars(select(Result).where(Result.test_id == tid))}
    rows = []
    for e, name in roster(db, t):
        r = saved.get(e.id)
        rows.append({"enrollment_id": e.id, "roll_no": e.roll_no, "name": name,
                     "state": "not_entered" if not r else "absent" if r.marks is None else "scored",
                     "marks": r.marks if r else None})
    got = [r["marks"] for r in rows if r["state"] == "scored"]
    return {"max_marks": t.max_marks, "results": rows, "stats": {
        "appeared": len(got), "average": round(sum(got) / len(got), 2) if got else None,
        "highest": max(got, default=None)}}

@router.get("/me/results")
def my_results(u: User = Depends(learner), db: Session = Depends(get_db)):
    q = (select(Result.marks, Test.title, Test.test_type, Test.max_marks, Subject.code)
         .join(Test, Test.id == Result.test_id).join(Offering, Offering.id == Test.offering_id)
         .join(Subject, Subject.id == Offering.subject_id)
         .join(Enrollment, Enrollment.id == Result.enrollment_id)
         .where(Enrollment.student_id == u.id, Test.results_released).order_by(Test.id.desc()))
    return [{"title": t, "type": ty, "subject": c, "marks": m, "max_marks": mx, "absent": m is None}
            for m, t, ty, mx, c in db.execute(q)]