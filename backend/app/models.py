import enum
from datetime import date, datetime, time
from sqlalchemy import JSON, Column, DateTime, Enum, ForeignKey, Table, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .db import Base

def E(e): return Enum(e, native_enum=False, length=20)
def FK(t, **kw): return mapped_column(ForeignKey(f"{t}.id"), **kw)

class Role(str, enum.Enum):
    super_admin="super_admin"; principal="principal"; hod="hod"; teacher="teacher"; student="student"
class EnrollStatus(str, enum.Enum):
        active="active"; promoted="promoted"; carrying="carrying"; detained="detained"; passed="passed";awaiting_result="awaiting_result"; provisional="provisional"; reverted="reverted"
class Group(str, enum.Enum):
    all="all"; A="A"; B="B"
class Kind(str, enum.Enum):
    theory="theory"; practical="practical"; activity="activity"
class VersionStatus(str, enum.Enum):
    draft="draft"; published="published"
class SessionStatus(str, enum.Enum):
    scheduled="scheduled"; conducted="conducted"; missed="missed"; substituted="substituted"; cancelled="cancelled"
class AttStatus(str, enum.Enum):
    present="present"; absent="absent"; excused="excused"
class LeaveStatus(str, enum.Enum):
    pending="pending"; approved="approved"; rejected="rejected"; cancelled="cancelled"


class Department(Base):
    __tablename__ = "departments"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    login_id: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    password_hash: Mapped[str]
    role: Mapped[Role] = mapped_column(E(Role))
    department_id: Mapped[int | None] = FK("departments")
    created_by: Mapped[int | None] = FK("users")
    mentor_id: Mapped[int | None] = FK("users")
    is_active: Mapped[bool] = mapped_column(default=True)
    must_change_password: Mapped[bool] = mapped_column(default=True)

class Subject(Base):
    __tablename__ = "subjects"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    phase: Mapped[int]
    department_id: Mapped[int | None] = FK("departments")

class ClassTerm(Base):
    __tablename__ = "class_terms"
    __table_args__ = (UniqueConstraint("batch_no", "phase"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    batch_no: Mapped[int]
    phase: Mapped[int]
    start_date: Mapped[date]
    end_date: Mapped[date | None]
    is_active: Mapped[bool] = mapped_column(default=True)

class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("student_id", "term_id"), UniqueConstraint("term_id", "roll_no"))
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = FK("users")
    term_id: Mapped[int] = FK("class_terms")
    roll_no: Mapped[str]
    batch_group: Mapped[Group] = mapped_column(E(Group))
    status: Mapped[EnrollStatus] = mapped_column(E(EnrollStatus), default=EnrollStatus.active)

class Offering(Base):
    __tablename__ = "offerings"
    __table_args__ = (UniqueConstraint("term_id", "subject_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    term_id: Mapped[int] = FK("class_terms")
    subject_id: Mapped[int] = FK("subjects")

class TimetableVersion(Base):
    __tablename__ = "timetable_versions"
    id: Mapped[int] = mapped_column(primary_key=True)
    term_id: Mapped[int] = FK("class_terms", index=True)
    effective_from: Mapped[date]
    status: Mapped[VersionStatus] = mapped_column(E(VersionStatus), default=VersionStatus.draft)

slot_teachers = Table(
    "slot_teachers", Base.metadata,
    Column("slot_id", ForeignKey("slots.id", ondelete="CASCADE"), primary_key=True),
    Column("teacher_id", ForeignKey("users.id"), primary_key=True),
)

class Slot(Base):
    __tablename__ = "slots"
    id: Mapped[int] = mapped_column(primary_key=True)
    version_id: Mapped[int] = FK("timetable_versions", index=True)
    weekday: Mapped[int]                       # 0 = Monday
    start_time: Mapped[time]
    end_time: Mapped[time]
    offering_id: Mapped[int | None] = FK("offerings")
    label: Mapped[str | None]                  # Library, Sports, Seminar
    batch_group: Mapped[Group] = mapped_column(E(Group), default=Group.all)
    kind: Mapped[Kind] = mapped_column(E(Kind))
    teachers: Mapped[list[User]] = relationship(secondary=slot_teachers)

class ClassSession(Base):
    __tablename__ = "class_sessions"
    __table_args__ = (UniqueConstraint("slot_id", "on_date"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    slot_id: Mapped[int | None] = FK("slots")
    offering_id: Mapped[int] = FK("offerings", index=True)
    on_date: Mapped[date] = mapped_column(index=True)
    start_time: Mapped[time]
    end_time: Mapped[time]
    batch_group: Mapped[Group] = mapped_column(E(Group))
    kind: Mapped[Kind] = mapped_column(E(Kind))
    status: Mapped[SessionStatus] = mapped_column(E(SessionStatus), default=SessionStatus.scheduled)
    taken_by: Mapped[int | None] = FK("users")
    topic: Mapped[str | None]
    marked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # starts 24h window
    photo_key: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

class Attendance(Base):
    __tablename__ = "attendance"
    session_id: Mapped[int] = FK("class_sessions", primary_key=True)
    enrollment_id: Mapped[int] = FK("enrollments", primary_key=True)
    status: Mapped[AttStatus] = mapped_column(E(AttStatus))
    reason: Mapped[str | None]


class Material(Base):
    __tablename__ = "materials"
    id: Mapped[int] = mapped_column(primary_key=True)
    offering_id: Mapped[int] = FK("offerings", index=True)
    title: Mapped[str]
    description: Mapped[str | None]
    file_key: Mapped[str | None]
    file_name: Mapped[str | None]
    link: Mapped[str | None]
    uploaded_by: Mapped[int] = FK("users")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

class Assignment(Base):
    __tablename__ = "assignments"
    id: Mapped[int] = mapped_column(primary_key=True)
    offering_id: Mapped[int] = FK("offerings", index=True)
    title: Mapped[str]
    description: Mapped[str | None]
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    max_marks: Mapped[int]
    file_key: Mapped[str | None]
    file_name: Mapped[str | None]
    created_by: Mapped[int] = FK("users")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (UniqueConstraint("assignment_id", "enrollment_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = FK("assignments", index=True)
    enrollment_id: Mapped[int] = FK("enrollments")
    file_key: Mapped[str]
    file_name: Mapped[str]
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    late: Mapped[bool] = mapped_column(default=False)
    marks: Mapped[int | None]
    remarks: Mapped[str | None]
    graded_by: Mapped[int | None] = FK("users")


class TestKind(str, enum.Enum):
    written="written"; mcq="mcq"
class TestType(str, enum.Enum):
    periodical="periodical"; term_test="term_test"; other="other"

class Test(Base):
    __tablename__ = "tests"
    id: Mapped[int] = mapped_column(primary_key=True)
    offering_id: Mapped[int] = FK("offerings", index=True)
    title: Mapped[str]
    kind: Mapped[TestKind] = mapped_column(E(TestKind))
    test_type: Mapped[TestType] = mapped_column(E(TestType))
    max_marks: Mapped[int] = mapped_column(default=0)
    held_on: Mapped[date | None]
    duration_min: Mapped[int | None]
    opens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published: Mapped[bool] = mapped_column(default=False)
    results_released: Mapped[bool] = mapped_column(default=False)
    created_by: Mapped[int] = FK("users")

class Question(Base):
    __tablename__ = "questions"
    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = FK("tests", index=True)
    position: Mapped[int]
    text: Mapped[str]
    options: Mapped[list] = mapped_column(JSON)
    correct: Mapped[int]
    marks: Mapped[int] = mapped_column(default=1)

class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (UniqueConstraint("test_id", "enrollment_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = FK("tests")
    enrollment_id: Mapped[int] = FK("enrollments")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    answers: Mapped[dict] = mapped_column(JSON, default=dict)

class Result(Base):
    __tablename__ = "results"
    __table_args__ = (UniqueConstraint("test_id", "enrollment_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    test_id: Mapped[int] = FK("tests", index=True)
    enrollment_id: Mapped[int] = FK("enrollments")
    marks: Mapped[float | None]  # None on a saved row means absent


class Backlog(Base):
    __tablename__ = "backlogs"
    __table_args__ = (UniqueConstraint("student_id", "subject_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = FK("users", index=True)
    subject_id: Mapped[int] = FK("subjects")
    origin_term_id: Mapped[int] = FK("class_terms")
    cleared: Mapped[bool] = mapped_column(default=False)
    cleared_on: Mapped[date | None]

class LeaveRequest(Base):
    __tablename__ = "leave_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    applicant_id: Mapped[int] = FK("users", index=True)
    from_date: Mapped[date]
    to_date: Mapped[date]
    reason: Mapped[str]
    status: Mapped[LeaveStatus] = mapped_column(E(LeaveStatus), default=LeaveStatus.pending)
    decided_by: Mapped[int | None] = FK("users")
    decision_note: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

class Notice(Base):
    __tablename__ = "notices"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    body: Mapped[str]
    expires_on: Mapped[date | None]
    created_by: Mapped[int] = FK("users")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())