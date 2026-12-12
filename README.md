# Zoom Workspace Clone

A full-stack Zoom Workplace-inspired web application for creating, scheduling, joining, and managing meetings. It combines a Next.js App Router frontend with a FastAPI and SQLite backend, JWT-based authentication, guest meeting access, and a browser-based meeting room with local device controls.

## Live Demo

| Service | URL |
| --- | --- |
| Frontend | [zoom-workspace-clone.vercel.app](https://zoom-workspace-clone.vercel.app) |
| Backend API | [zoom-workspace-clone.onrender.com](https://zoom-workspace-clone.onrender.com) |
| Swagger / OpenAPI | [API documentation](https://zoom-workspace-clone.onrender.com/docs) |
| Source | [GitHub repository](https://github.com/JasleenK07/Zoom_Workspace_Clone) |

## Demo Account

The backend creates this account and its sample meetings during database initialization when it does not already exist.

| Email | Password |
| --- | --- |
| `demo@zoom.local` | `ZoomDemo123` |

The login page is pre-filled with these credentials and provides a **Use demo account** action.

## Screenshots

### Dashboard

![Dashboard](screenshots/dashboard.png)

### Calendar

| Calendar view | Daily agenda |
| --- | --- |
| ![Calendar view](screenshots/calender_1.png) | ![Daily agenda](screenshots/calender_2.png) |

### Meeting Room

![Meeting room](screenshots/meeting.png)

### Scheduling Meetings

| Schedule form | Scheduled-meeting confirmation |
| --- | --- |
| ![Scheduling a meeting](screenshots/scheduling_meeting.png) | ![Scheduled meeting pop-up](screenshots/scheduled_meeting_pop_up.png) |

### Upcoming and Recent Meetings

| Upcoming meetings | Recent meetings |
| --- | --- |
| ![Upcoming meetings](screenshots/upcoming.png) | ![Recent meetings](screenshots/recent.png) |

## Features

- Account registration, login, logout, and JWT-backed session validation.
- Demo account with three upcoming scheduled meetings and three ended meetings.
- Protected workspace dashboard with a live clock, agenda, upcoming meetings, and recent meeting history.
- Instant meeting creation and scheduled meeting creation with title, description, date/time, and duration.
- Shareable meeting links and ten-digit meeting IDs.
- Guest joining by meeting ID or invitation link without registration.
- Meeting lifecycle management: `scheduled`, `live`, and `ended`.
- Host-only **End for All** action; participant role, mute state, and camera state are synchronized through the existing meeting APIs.
- Pre-join local camera and microphone preview, mute/video controls, a local microphone-level meter, and browser-session chat.
- Workspace pages for Calendar, Meetings, Settings, and feature-preview sections for Chat, Contacts, Recordings, Summaries, and Notes.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 14, React 18, App Router, CSS |
| Backend | Python, FastAPI, Uvicorn |
| Database | SQLite via Python `sqlite3` |
| Authentication | HS256 JWT using PyJWT; salted `scrypt` password hashes |
| Browser APIs | MediaDevices / `getUserMedia` and Web Audio API for local preview and microphone metering |
| Testing | Python `unittest` with FastAPI `TestClient` |
| Hosting | Vercel frontend and Render backend |

## Application Architecture

```text
Next.js / React client
  ├─ localStorage: JWT access token
  ├─ sessionStorage: display name and host launch context
  └─ fetch() REST client ────────────────► FastAPI API
                                           ├─ JWT authentication and authorization
                                           ├─ meeting / participant lifecycle logic
                                           └─ sqlite3 (zoom.db)
```

The frontend uses `frontend/lib/api.js` for JSON REST requests. It sends the stored bearer token to authenticated routes and omits it for guest-intent meeting joins. The meeting room polls the meeting-state endpoint while joined to synchronize active participants and meeting status.

## Database Design

SQLite is initialized by the FastAPI lifespan hook in `backend/main.py`. Foreign keys are enabled and WAL mode is used.

| Table | Purpose | Key relationships |
| --- | --- | --- |
| `users` | Registered accounts, names, emails, salted password hashes, and creation time | A user hosts meetings. |
| `meetings` | Unique ten-digit code, title, description, host, instant/scheduled flag, timing, duration, and lifecycle status | `host_id` references `users.id`. |
| `participants` | Per-meeting display name, join/leave times, host flag, mute/camera state, and last-seen time | `meeting_id` references `meetings.id`; active rows have `left_at IS NULL`. |

The demo seed is idempotent: it creates `Demo User` only when absent and checks the demo host plus meeting title before inserting each sample meeting.

## Project Structure

```text
.
├─ backend/
│  ├─ main.py                 # FastAPI app, schema, auth, seed data, meeting APIs
│  ├─ requirements.txt
│  └─ test_main.py            # Backend integration tests
├─ frontend/
│  ├─ app/                    # Next.js App Router pages and global styles
│  │  ├─ (workplace)/         # Protected workspace dashboard and pages
│  │  ├─ login/ and register/
│  │  └─ meeting/[code]/      # Pre-join lobby and meeting room
│  ├─ components/             # Shell, modals, icons, and placeholder UI
│  ├─ lib/                    # API client and workspace context
│  └─ package.json
├─ screenshots/
└─ README.md
```

## Getting Started

### Prerequisites

- Python with `pip`
- Node.js with `npm`

### Backend

In Windows PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

The API starts at `http://localhost:8000`; interactive documentation is available at `http://localhost:8000/docs`.

### Frontend

Open a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

No environment file is required for local development. The following variables are read by the application when provided.

| Location | Variable | Purpose |
| --- | --- | --- |
| `frontend` | `NEXT_PUBLIC_API_URL` | Base URL for the FastAPI service. Defaults to `http://localhost:8000`. |
| `backend` | `JWT_SECRET` | Production signing key for HS256 access tokens. If absent, the backend creates and reuses `backend/.jwt_secret`. |
| `backend` | `CORS_ORIGINS` | Comma-separated allowed frontend origins. Localhost origins are permitted by the backend CORS configuration. |

For the deployed frontend, set `NEXT_PUBLIC_API_URL` to `https://zoom-workspace-clone.onrender.com`. For the deployed backend, set `CORS_ORIGINS` to the Vercel frontend origin and set a strong `JWT_SECRET`. Do not commit secrets; `.env*` files and `.jwt_secret` are ignored by Git.

## API Documentation

Swagger UI is available at [https://zoom-workspace-clone.onrender.com/docs](https://zoom-workspace-clone.onrender.com/docs).

| Group | Endpoints |
| --- | --- |
| Health | `GET /api/health` |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Meetings | `POST /api/meetings/instant`, `POST /api/meetings/schedule`, `GET /api/meetings/upcoming`, `GET /api/meetings/recent`, `GET /api/meetings/{code}`, `GET /api/meetings/{code}/state`, `POST /api/meetings/{code}/join`, `GET /api/meetings/{code}/participants`, `POST /api/meetings/{code}/end` |
| Participants | `PATCH /api/participants/{pid}`, `POST /api/participants/{pid}/leave` |

Meeting creation, scheduling, dashboard lists, and ending a meeting require authentication. Meeting lookup, active participant lookup, and guest join are available without an account; only the actual meeting host can end a meeting for everyone.

## Testing

Run backend tests from the backend directory:

```powershell
cd backend
python -m unittest -v
```

The test suite covers authentication, password storage, dashboard isolation, demo seeding without duplicates, instant/scheduled meeting workflows, guest joining, participant roles, leave behavior, host-only meeting termination, and input validation.

Create a production frontend build from the frontend directory:

```powershell
cd frontend
npm run build
```

Start the production build locally with:

```powershell
npm run start
```

## Deployment

- **Frontend:** deployed on Vercel at [zoom-workspace-clone.vercel.app](https://zoom-workspace-clone.vercel.app).
- **Backend:** deployed as a FastAPI service on Render at [zoom-workspace-clone.onrender.com](https://zoom-workspace-clone.onrender.com).

The backend stores its SQLite database as a local file. Render documents that free web services use an ephemeral filesystem, so SQLite changes can be lost on restart, spin-down, or redeploy; a persistent disk requires a paid service, while a managed relational database is the appropriate production persistence option. See [Render's free-service documentation](https://render.com/docs/free).

## Assumptions and Limitations

- Camera and microphone controls provide local device preview and local track controls only.
- Remote audio/video transmission between participants is **not implemented**. There is no WebRTC peer connection, media signaling, STUN/TURN configuration, or real-time remote stream playback.
- Participant presence and meeting state are synchronized by polling the existing REST state endpoint while in a room.
- Meeting chat is local to the current browser session; it is not persisted or sent to other participants.
- Chat, Contacts, Recordings, Summaries, and Notes are interface previews rather than complete product workflows.
- SQLite is suitable for this project/demo deployment but is not durable on a Render free web service; use persistent storage for production data.
