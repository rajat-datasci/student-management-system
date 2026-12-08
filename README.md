# Northstar — Student Management System

A full-stack student records application built with **FastAPI, PostgreSQL, SQLAlchemy, and a plain HTML/CSS/JavaScript frontend**. It supports student record management, server-side filtering and pagination, and a dashboard for reviewing academic performance.

**Live Demo:** https://fastapi-and-postgres-frontend.onrender.com  
**API Documentation:** https://fastapi-and-postgres-vnif.onrender.com/docs  

## Features

- Create, retrieve, update, and delete student records through REST APIs.
- Validate request data with Pydantic, including email, age, marks, and required fields.
- Store records in PostgreSQL using SQLAlchemy ORM.
- Calculate a student's grade from their marks.
- Filter records by course (case-insensitive).
- Sort records by name, age, or marks, in ascending or descending order.
- Paginate the student list.
- Use a responsive frontend dashboard to view and manage records.
- View summary metrics and grade distribution for the currently loaded page.
- Search the currently loaded page in the frontend.
- Export the currently visible page of records as CSV.
- Run a separate local environment with Docker Compose, independently of the deployed environment.

## Technology stack

| Layer | Technologies |
|---|---|
| Backend | Python, FastAPI, Pydantic |
| Database | PostgreSQL, SQLAlchemy ORM, Psycopg 3 |
| Frontend | HTML, CSS, JavaScript |
| Containers | Docker, Docker Compose |
| Deployment | Render (backend and PostgreSQL); frontend hosted separately |

## Project structure

```text
fastapi-and-postgres/
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── docker-compose.yml
├── main.py
└── requirements.txt
```

## Application architecture

### Local environment

The local environment uses its own PostgreSQL database and does not share records with the deployed database.

```text
Browser
  |
  | http://127.0.0.1:5500
  v
Frontend (HTML / CSS / JavaScript)
  |
  | http://127.0.0.1:8000
  v
FastAPI backend
  |
  | postgresql+psycopg://...@db:5432/student
  v
PostgreSQL (Docker Compose)
```

### Deployed environment

The deployed frontend calls the deployed FastAPI service, which connects to the Render PostgreSQL database.

```text
Deployed frontend
  |
  v
Deployed FastAPI backend
  |
  v
Render PostgreSQL database
```

The local and deployed environments use separate databases. Changes made in one environment are not reflected in the other.

## Run locally with Docker Compose

### Prerequisites

- Docker Desktop (or Docker Engine with the Compose plugin)
- Python installed, to serve the static frontend

### 1. Clone the repository

```bash
git clone https://github.com/rajat-datasci/fastapi-and-postgres.git
cd fastapi-and-postgres
```

### 2. Start the local API and PostgreSQL database

From the repository root (the directory containing `docker-compose.yml`), run:

```bash
docker compose up --build
```

Docker Compose starts:

- PostgreSQL on host port `15432` (container port `5432`).
- FastAPI on `http://127.0.0.1:8000`.

The API container connects to PostgreSQL using the Compose service hostname `db`. The named volume `pgdata` stores local database data across container restarts.

Open the local API documentation:

- http://127.0.0.1:8000/docs

### 3. Start the frontend

Open a second terminal:

```bash
cd frontend
python -m http.server 5500
```

Open the application:

- http://127.0.0.1:5500

When the frontend is served from `localhost` or `127.0.0.1`, it uses the local API at `http://127.0.0.1:8000`.

### 4. Stop the local services

In the terminal running Docker Compose, press `Ctrl+C`, then run:

```bash
docker compose down
```

This stops and removes the containers but preserves the `pgdata` volume.

To remove the local database and all records stored in that volume:

```bash
docker compose down -v
```

**Warning:** The `-v` option deletes the local PostgreSQL volume and its data. It does not affect the deployed Render database.

## Run the backend outside Docker (optional)

The `.env.example` file contains a connection string for the local PostgreSQL service exposed by Docker Compose.

1. Start only the local database:

   ```bash
   docker compose up -d db
   ```

2. Create a local `.env` file by copying `.env.example`, then adjust the credentials if you changed the Compose database settings.

3. Create and activate a virtual environment, then install dependencies:

   ```bash
   python -m venv .venv
   ```

   Windows PowerShell:

   ```powershell
   .venv\Scripts\Activate.ps1
   ```

   Install packages:

   ```bash
   pip install -r requirements.txt
   ```

4. Start FastAPI from the repository root:

   ```bash
   uvicorn main:app --reload --host 127.0.0.1 --port 8000
   ```

The frontend can then be served in a separate terminal using the instructions above.

## Environment variables

| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string used by the backend | Yes |
| `FRONTEND_URL` | Deployed frontend origin added to the backend CORS allowlist | Only when using a separate deployed frontend origin |
| `PORT` | Port provided by the hosting platform; the Dockerfile falls back to `8000` | Supplied by the platform when applicable |

The Docker Compose API service receives its local `DATABASE_URL` directly from `docker-compose.yml`. A local `.env` file is not needed for the Docker Compose flow.

For direct local backend execution, copy `.env.example` to `.env`. Do not commit `.env` or put production database credentials in Git.

## API endpoints

The API is available at `http://127.0.0.1:8000` when running locally. The interactive Swagger UI is available at `/docs`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/students` | List students with optional course filtering, sorting, and pagination |
| GET | `/students/{student_id}` | Retrieve one student |
| POST | `/students` | Create a student |
| PATCH | `/students/{student_id}` | Partially update a student |
| DELETE | `/students/{student_id}` | Delete a student |

### Create a student

`POST /students`

Request body:

```json
{
  "id": "S101",
  "name": "Aarav Sharma",
  "age": 21,
  "email": "aarav@example.com",
  "course": "Data Science",
  "marks": 88
}
```

The response includes the calculated `grade` field.

### Partially update a student

`PATCH /students/S101`

A request can contain only the fields that need to change:

```json
{
  "marks": 91
}
```

An empty PATCH request is rejected.

### Filter, sort, and paginate

Example:

```text
GET /students?course=Python&sort_by=marks&order=desc&page=1&limit=10
```

Supported `sort_by` values are `name`, `age`, and `marks`. Supported `order` values are `asc` and `desc`. The page size can be between 1 and 100.

### Grade calculation

The backend calculates grades from marks:

| Marks | Grade |
|---:|---|
| 90–100 | A+ |
| 80–89 | A |
| 70–79 | B+ |
| 60–69 | B |
| 50–59 | C |
| 0–49 | F |

## Deployment

The backend is configured to run in a Docker container. The Dockerfile starts Uvicorn using the hosting platform's `PORT` environment variable, with `8000` as a fallback.

For the deployed backend:

- Configure `DATABASE_URL` with the deployed PostgreSQL connection string.
- Configure `FRONTEND_URL` with the deployed frontend's origin so the backend can allow that origin through CORS.
- Keep production credentials in the hosting provider's environment-variable settings, not in repository files.

The frontend's production API base is configured in `frontend/index.html`. The current deployed backend URL is:

- https://fastapi-and-postgres-vnif.onrender.com

The local frontend selects the local API URL automatically, so the deployed frontend/backend/database and local frontend/backend/database remain separate.

## AI assistance

AI coding tools were used to assist with generating the frontend code. I integrated the frontend with the FastAPI backend and tested the application end to end. The AI-generated frontend code was not independently reviewed line by line.

## Current limitations

- The application does not implement user authentication or role-based access control.
- Course filtering, sorting, and pagination are handled by the backend.
- Text search is performed in the browser on the currently loaded page; it is not a database-wide search.
- Dashboard metrics and CSV export apply to the currently loaded page (and, for export, the currently visible search results).
- The project currently uses SQLAlchemy `Base.metadata.create_all()` to create the table at startup; it does not include a database migration tool.
- Automated test coverage is not currently included in the repository.
