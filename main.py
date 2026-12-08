from dotenv import load_dotenv
from pydantic import BaseModel, EmailStr, Field, field_validator, computed_field, ConfigDict
from fastapi import FastAPI, Path, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, text, Column, String, Integer, func
from sqlalchemy.orm import sessionmaker, DeclarativeBase, Session
from sqlalchemy.exc import IntegrityError
import os

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL is not configured. "
        "Set it in your .env file or deployment environment."
    )

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace(
        "postgres://",
        "postgresql+psycopg://",
        1
    )
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace(
        "postgresql://",
        "postgresql+psycopg://",
        1
    )

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True
)

with engine.connect() as conn:
    version = conn.execute(text("SELECT version()")).scalar()
    print(f"Connected to {version.split(',')[0]}")

class Base(DeclarativeBase):
    pass

class StudentDB(Base):
    __tablename__ = "student_records"
    id      = Column(String, primary_key=True, )
    name    = Column(String(50), nullable=False)
    age     = Column(Integer, nullable=False)
    course  = Column(String(50), nullable=False)
    marks   = Column(Integer, nullable=False)
    email   = Column(String, unique=True, nullable=False)

Base.metadata.create_all(bind=engine)

class StudentCreate(BaseModel):
    id: str = Field(..., min_length=1, max_length=50, examples=["S001"])
    name    : str = Field(..., min_length=2, max_length=50)
    age     : int = Field(..., gt=0, le=100)
    email   : EmailStr 
    course: str = Field(..., min_length=1, max_length=50)
    marks   : int = Field(..., ge=0, le=100)

    @field_validator("name")
    @classmethod
    def check_name(cls, value):
        if not value.replace(" ", "").isalpha():
            raise ValueError("Name must contain only letter and spaces")

        return value.title()

class StudentUpdate(BaseModel):
    name    : str | None = Field(None, min_length=2, max_length=50)
    age     : int | None = Field(None, gt=0, le=100)
    email   : EmailStr | None = None
    course: str | None = Field(None, min_length=1, max_length=50)
    marks   : int | None = Field(None, ge=0, le=100)

    @field_validator("name")
    @classmethod
    def check_name(cls, value):
        if value is None:
            return value

        if not value.replace(" ", "").isalpha():
            raise ValueError("Name must contain only letters and spaces")

        return value.title()

class StudentResponse(StudentCreate):

    model_config = ConfigDict(from_attributes=True)

    @computed_field
    @property
    def grade(self) -> str:

        if self.marks >= 90:
            return "A+"
        elif self.marks >= 80:
            return "A"
        elif self.marks >= 70:
            return "B+"
        elif self.marks >= 60:
            return "B"
        elif self.marks >= 50:
            return "C"
        else:
            return "F"

SessionLocal = sessionmaker(bind=engine)

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()

app = FastAPI()

FRONTEND_URL = os.getenv("FRONTEND_URL")

allowed_origins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
]

if FRONTEND_URL:
    allowed_origins.append(FRONTEND_URL.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/students/{student_id}", 
         response_model=StudentResponse, 
         tags=["GET ROUTE"])
def get_student(
    student_id: str = Path(..., description="The Id of the student"),
    db: Session = Depends(get_db)
):
    
    student = db.get(StudentDB, student_id)

    if student is None:
        raise HTTPException(status_code=404, detail=f"Student with the ID {student_id} not found")

    return student

@app.post("/students", 
          response_model=StudentResponse, 
          status_code=201,
          tags=["POST ROUTE"])
def create_student(student: StudentCreate, 
                   db: Session=Depends(get_db)):

    if db.get(StudentDB, student.id):
        raise HTTPException(status_code=409, detail=f"Student with the ID {student.id} already exists")

    new_student = StudentDB(**student.model_dump())

    db.add(new_student)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Student ID or email already exists")

    db.refresh(new_student)

    return new_student

@app.patch('/students/{student_id}',
           response_model=StudentResponse,
           tags=["PATCH (Partial Update) ROUTE"])
def update_student(update_student: StudentUpdate,
                  student_id: str = Path(..., description="The ID of the student"),
                  db: Session=Depends(get_db)):

    db_student = db.get(StudentDB, student_id)

    if db_student is None:
        raise HTTPException(status_code=404, detail=f"Student with the ID {student_id} does not exists")

    changes = update_student.model_dump(
        exclude_unset=True, 
        exclude_none=True
        )

    if not changes:
        raise HTTPException(
            status_code=400,
            detail="At least one field must be provided."
        )

    for key, value in changes.items():
        setattr(db_student, key, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, 
            detail="Email already exists")

    db.refresh(db_student)

    return db_student

@app.delete("/students/{student_id}",
            tags=["DELETE ROUTE"])
def delete_student(                  
    student_id: str = Path(..., description="The ID of the student"),
    db: Session=Depends(get_db)):

    student = db.get(StudentDB, student_id)

    if student is None:
        raise HTTPException(status_code=404, detail=f"Student with the ID {student_id} do not exists")

    db.delete(student)

    db.commit()

    return {"message": f"Student with ID {student_id} deleted successfully"}

SORT_FIELDS = ["marks", "age", "name"]
SORT_ORDER = ["asc", "desc"]

class StudentListResponse(BaseModel):
    page: int
    limit: int
    total_students: int
    students: list[StudentResponse]

@app.get("/students", 
         response_model=StudentListResponse,
         tags=["GET ROUTE"])
def get_all(
    course:     str | None = Query(None,
                                   description="Show only students in this course",
                                   examples=["Python"]),
    sort_by:    str | None = Query(None,
                                   description="Sort by age, name, or marks"),
    order:      str =       Query("asc",
                                  description="Order By Ascending or Descending"),
    page:       int =       Query(1, ge=1, 
                                  description="Which page you want (starting from 1)"),
    limit:      int =       Query(10, ge=1, le=100,
                                  description="How many students on one page(1 to 100)"),
    db:         Session = Depends(get_db)
):

    if sort_by is not None and sort_by not in SORT_FIELDS:
        raise HTTPException(status_code=400, detail=f"Invalid sort_by {sort_by}, Choose from {SORT_FIELDS}")

    if order not in SORT_ORDER:
        raise HTTPException(status_code=400, detail=f"Invalid order {order}, Choose from {SORT_ORDER}")

    query = db.query(StudentDB)

    if course:
        query = query.filter(func.lower(StudentDB.course) == course.strip().lower())

    total_students = query.count()

    if sort_by:
        column = getattr(StudentDB, sort_by)

        if order == "desc":
            query = query.order_by(column.desc(), StudentDB.id.asc())
        else:
            query = query.order_by(column.asc(), StudentDB.id.asc())
    else:
        query = query.order_by(StudentDB.id.asc())

    start = (page - 1) * limit
    student = query.offset(start).limit(limit).all()

    return {
        "page": page,
        "limit": limit,
        "total_students": total_students,
        "students": student
    }