from collections import defaultdict
from sqlalchemy import select
from .models import (Attendance, AttStatus, ClassSession, Enrollment, Kind, Offering,
                     SessionStatus as St, Subject, User)

RULE = {"theory": 75, "practical": 80}  # "practical" = practical + activity
COUNTED = (St.conducted, St.substituted)

def fetch(db, term_id=None, student_ids=None, start=None, end=None):
    q = (select(User.id.label("sid"), User.name, Enrollment.id.label("eid"), Enrollment.roll_no,
                Enrollment.term_id, Subject.code, ClassSession.id.label("sess"), ClassSession.on_date,
                ClassSession.start_time, ClassSession.kind, Attendance.status, Attendance.reason)
         .select_from(Attendance)
         .join(ClassSession, ClassSession.id == Attendance.session_id)
         .join(Enrollment, Enrollment.id == Attendance.enrollment_id)
         .join(User, User.id == Enrollment.student_id)
         .join(Offering, Offering.id == ClassSession.offering_id)
         .join(Subject, Subject.id == Offering.subject_id)
         .where(ClassSession.status.in_(COUNTED)))
    if term_id:
        q = q.where(Enrollment.term_id == term_id)
    if student_ids:
        q = q.where(User.id.in_(student_ids))
    if start:
        q = q.where(ClassSession.on_date >= start)
    if end:
        q = q.where(ClassSession.on_date <= end)
    return db.execute(q).all()

def summarize(rows):
    tot = {}
    for r in rows:
        g = "theory" if r.kind == Kind.theory else "practical"
        x = tot.setdefault((r.eid, r.code, g), {
            "student_id": r.sid, "enrollment_id": r.eid, "term_id": r.term_id, "name": r.name,
            "roll_no": r.roll_no, "subject": r.code, "kind": g, "attended": 0, "total": 0,
            "required": RULE[g]})
        x["total"] += 1
        x["attended"] += r.status != AttStatus.absent  # excused counts as attended
    out = []
    for x in sorted(tot.values(), key=lambda x: (x["roll_no"], x["subject"], x["kind"])):
        x["percent"] = round(100 * x["attended"] / x["total"], 1)
        x["short"] = x["attended"] * 100 < x["required"] * x["total"]
        out.append(x)
    return out

def overall(summary):
    o = {"theory": [0, 0], "practical": [0, 0]}
    for r in summary:
        o[r["kind"]][0] += r["attended"]
        o[r["kind"]][1] += r["total"]
    return {k: {"attended": a, "total": t, "percent": round(100 * a / t, 1) if t else None,
                "required": RULE[k]} for k, (a, t) in o.items()}

def bunks(rows):
    days = defaultdict(list)
    for r in rows:
        days[(r.eid, r.on_date)].append(r)
    out = []
    for rs in days.values():
        rs.sort(key=lambda r: r.start_time)
        if len(rs) > 1 and rs[0].status == AttStatus.present:
            gone = [r for r in rs[1:] if r.status == AttStatus.absent]
            if gone:
                out.append({"student_id": rs[0].sid, "name": rs[0].name, "roll_no": rs[0].roll_no,
                            "term_id": rs[0].term_id, "date": rs[0].on_date,
                            "first": f"{rs[0].code} {rs[0].start_time:%H:%M}",
                            "missed": [f"{r.code} {r.start_time:%H:%M}" for r in gone]})
    return sorted(out, key=lambda x: (x["date"], x["roll_no"]), reverse=True)

def excused(rows):
    return [{"student_id": r.sid, "name": r.name, "roll_no": r.roll_no, "term_id": r.term_id,
             "date": r.on_date, "subject": r.code, "kind": r.kind, "reason": r.reason}
            for r in sorted(rows, key=lambda r: (r.on_date, r.roll_no), reverse=True)
            if r.status == AttStatus.excused]

def report(db, term_id=None, student_id=None, start=None, end=None):
    return summarize(fetch(db, term_id, [student_id] if student_id else None, start, end))