from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select
from sqlalchemy.orm import Session
from .. import stats
from ..db import get_db
from ..models import (Assignment, EnrollStatus as ES, Enrollment, Offering, Result, Role, Subject,
                      Submission, Test, User)
from ..security import require
from .promotion import history

router = APIRouter(tags=["mentor"])
viewer = require(Role.super_admin, Role.principal, Role.hod, Role.teacher)

@router.get("/mentees")
def mentees(me: User = Depends(viewer), db: Session = Depends(get_db)):
    pairs = db.execute(select(User, Enrollment).join(Enrollment, Enrollment.student_id == User.id)
                       .where(User.mentor_id == me.id, Enrollment.status.in_([ES.active, ES.provisional]))
                       .order_by(Enrollment.roll_no)).all()
    ids = [u.id for u, _ in pairs]
    by = defaultdict(list)
    for r in (stats.fetch(db, None, ids) if ids else []):
        by[r.sid].append(r)
    out = []
    for u, e in pairs:
        rs = [r for r in by[u.id] if r.term_id == e.term_id]
        summ = stats.summarize(rs)
        o = stats.overall(summ)
        out.append({"student_id": u.id, "name": u.name, "login_id": u.login_id, "roll_no": e.roll_no,
                    "term_id": e.term_id, "theory": o["theory"]["percent"],
                    "practical": o["practical"]["percent"],
                    "short_subjects": sum(1 for r in summ if r["short"]),
                    "bunks": len(stats.bunks(rs)), "excused": len(stats.excused(rs))})
    return out

@router.get("/mentees/{sid}")
def mentee(sid: int, term_id: int | None = None, me: User = Depends(viewer), db: Session = Depends(get_db)):
    st = db.get(User, sid)
    if not st or st.role != Role.student:
        raise HTTPException(404, "Student not found")
    if me.role not in (Role.super_admin, Role.principal) and st.mentor_id != me.id:
        raise HTTPException(403, "Not your mentee")
    enrolls = db.scalars(select(Enrollment).where(Enrollment.student_id == sid)
                         .order_by(Enrollment.id.desc())).all()
    if not enrolls:
        raise HTTPException(404, "Not enrolled in any class")
    cur = (next((e for e in enrolls if e.term_id == term_id), None)
           or next((e for e in enrolls if e.status in (ES.active, ES.provisional)), enrolls[0]))
    rows = stats.fetch(db, cur.term_id, [sid])
    summ = stats.summarize(rows)
    mentor = db.get(User, st.mentor_id) if st.mentor_id else None
    aq = (select(Assignment.title, Assignment.due_at, Assignment.max_marks, Subject.code,
                 Submission.id, Submission.late, Submission.marks, Submission.remarks)
          .join(Offering, Offering.id == Assignment.offering_id)
          .join(Subject, Subject.id == Offering.subject_id)
          .outerjoin(Submission, and_(Submission.assignment_id == Assignment.id,
                                      Submission.enrollment_id == cur.id))
          .where(Offering.term_id == cur.term_id).order_by(Assignment.due_at.desc()))
    tq = (select(Test.title, Test.test_type, Test.max_marks, Subject.code, Result.id, Result.marks)
          .join(Offering, Offering.id == Test.offering_id)
          .join(Subject, Subject.id == Offering.subject_id)
          .outerjoin(Result, and_(Result.test_id == Test.id, Result.enrollment_id == cur.id))
          .where(Offering.term_id == cur.term_id, Test.published).order_by(Test.id.desc()))
    return {
        "student": {"id": st.id, "name": st.name, "login_id": st.login_id,
                    "mentor": mentor.name if mentor else None},
        "term_id": cur.term_id, "history": history(db, sid),
        "subjects": summ, "overall": stats.overall(summ),
        "bunks": stats.bunks(rows), "excused": stats.excused(rows),
        "assignments": [{"title": t, "due_at": d, "max_marks": m, "subject": c,
                         "submitted": sid_ is not None, "late": bool(late), "marks": mk, "remarks": rm}
                        for t, d, m, c, sid_, late, mk, rm in db.execute(aq)],
        "tests": [{"title": t, "type": ty, "max_marks": m, "subject": c,
                   "state": "not_entered" if rid is None else "absent" if mk is None else "scored",
                   "marks": mk} for t, ty, m, c, rid, mk in db.execute(tq)],
    }