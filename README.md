# Zoom Workplace Web Application

A Zoom Workplace web application built with Next.js (App Router), FastAPI, and SQLite.

## Running Locally

**Backend (port 8000):**
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

**Frontend (port 3000):**
```bash
cd frontend
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_URL` in the frontend environment when deploying against a remote API. Set `JWT_SECRET` and `CORS_ORIGINS` in the backend environment for production deployments.

## Architecture

- **Frontend:** Next.js 14 (App Router), React 18, and REST communication via `fetch()`.
- **Backend:** Python FastAPI with raw `sqlite3` (WAL mode, parameterized queries, and atomic transactions).
- **Database Schema:** `users`, `meetings` (unique 10-digit `code`, `status` lifecycle `scheduled -> live -> ended`), and `participants`.

## Implemented Workflows

- **Authentication:** Account registration (`POST /api/auth/register`), login (`POST /api/auth/login`), session validation (`GET /api/auth/me`), salted `scrypt` password hashing, and HS256 JWT tokens.
- **Dashboard & History:** Protected workspace home with live clock, daily calendar agenda, upcoming meetings, and recent meeting history.
- **Instant & Scheduled Meetings:** Authenticated hosts can start instant meetings (`POST /api/meetings/instant`), schedule future meetings (`POST /api/meetings/schedule`), copy invite links, and end live meetings for all participants (`POST /api/meetings/{code}/end`).
- **Guest Joining:** Guests can join active meetings via 10-digit Meeting ID or `/meeting/{code}` invitation link without creating an account.
- **Meeting Room:** Pre-join camera/microphone preview, local video toggling, Web Audio API microphone input level indicator (without loopback speaker playback), live participant status synchronization, and local session chat.

## Current Limitations

- **Multi-Party Audio & Video Streaming:** Real-time remote audio and video streaming between separate clients requires WebRTC peer signalling infrastructure (WebSockets / STUN / TURN) and is not implemented.
- **Preview Sections:** Team Chat, Contacts directory, Recordings, Summaries, and My Notes are interface previews.
