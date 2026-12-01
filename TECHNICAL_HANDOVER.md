# UNITED LOBBY HUB (LHR) — TECHNICAL DOCUMENTATION & IT HANDOVER

**Document Version:** 1.0  
**Last Updated:** December 2026  
**Application Name:** United Lobby Hub (LHR)  
**Repository / Package Name:** `nextjs-mongo-template` (`v0.1.0`)  

---

## 1. Executive Summary & System Overview

**United Lobby Hub (LHR)** is a mobile-first, Progressive Web App (PWA) designed for supervisor-controlled workforce operations, attendance tracking, break management, and daily shift reporting. Originally scaffolded as *ShiftOps* and rebranded for United Airlines Lobby Hub (LHR), the application operates on a **supervisor-only control model**: supervisors authenticate into a unified console to manage employee logins, lunch/tea breaks, training/lesson sessions, early leaves (Lieu Leave and Unpaid Leave), monthly rosters, historical audit trails, and Excel operational reports.

### Key Architectural Highlights
- **Full-Stack Monolith:** Built on **Next.js 15.5.18 (App Router)** with React 18.3.1 frontend components and Node.js API Route Handlers (`/api/[[...path]]`).
- **Event-Sourced Daily Operations:** Rather than mutating mutable status flags in place, every operational action (`LOGIN`, `LUNCH_START`, `EARLY_LEAVE`, `*_UNDO`, etc.) is appended as an immutable event to MongoDB (`daily_events`). Current employee state and durations are deterministically computed by replaying the day's events.
- **Zero-Latency Optimistic UI:** The frontend applies state transitions immediately in React state (`0ms` perceived latency) and reconciles with the backend response, rolling back automatically on network or validation errors.
- **PWA & Native-Feel Experience:** Includes a custom Service Worker (`public/sw.js`), Web App Manifests, iOS/Android icons, a branded royal blue (`#0103C4`) splash screen, haptic/audio feedback (`lib/shiftops-fx.js`), and a liquid-glass floating navigation dock.

---

## 2. Technology Stack

### Core Frameworks & Runtime
| Category | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js (App Router) | `15.5.18` | Full-stack React framework, SSR/CSR, API routes, standalone build |
| **UI Library** | React / React DOM | `18.3.1` | Component-based UI rendering |
| **Language** | JavaScript (ES Modules / JSX) | ES2022+ | Primary language for frontend and backend |
| **Database** | MongoDB (via `mongodb` driver) | `6.6.0` | Document database for users, sessions, rosters, events, areas, settings |
| **Styling** | Tailwind CSS | `3.4.1` | Utility-first CSS framework |
| **CSS Processing** | PostCSS / Autoprefixer | `8.5.10` / `10.4.19` | CSS compilation and vendor prefixing |

### Key Third-Party Libraries
| Package | Version | Usage in Codebase |
| :--- | :--- | :--- |
| `lucide-react` | `0.516.0` | Consistent vector iconography across navigation dock and action buttons |
| `exceljs` | `^4.4.0` | Client-side `.xlsx` workbook generation for daily operational reports |
| `file-saver` | `^2.0.5` | Triggers browser file downloads for exported Excel reports |
| `uuid` | `11.1.1` | Generates UUID v4 identifiers for users, areas, rosters, and events |
| `tailwindcss-animate` | `1.0.7` | Animation utilities (e.g., splash screen fade/zoom transitions) |

> **Note on `package.json` dependencies:** `package.json` also lists `@tanstack/react-query`, `axios`, `recharts`, `zod`, `framer-motion`, `sonner`, and several `@radix-ui/*` packages from the base template, though the active application modules (`Supervisor.jsx`, `Login.jsx`, `route.js`) primarily use native `fetch` (via `lib/shiftops-client.js`), React `useState`/`useEffect`, and `lucide-react`.

---

## 3. Project Directory Structure

```text
/
├── app/
│   ├── api/
│   │   └── [[...path]]/
│   │       └── route.js          # Catch-all Next.js API router & event-sourcing engine
│   ├── privacy/
│   │   └── page.jsx              # Static Privacy Policy page
│   ├── favicon.ico               # App Router root favicon
│   ├── globals.css               # Global Tailwind & custom styles
│   ├── layout.js                 # Root layout, PWA metadata, splash preload, SW registration
│   ├── page.js                   # Entry point: splash screen, session check, Login/Supervisor router
│   └── providers.js              # Client providers wrapper
├── components/
│   ├── shiftops/
│   │   ├── Login.jsx             # Supervisor username-only login screen
│   │   └── Supervisor.jsx        # Main console: Today, Roster, History, Settings, Modals, Dock
│   └── ui/                       # Base UI primitives (dialog, alert-dialog, etc.)
├── hooks/                        # Custom React hooks
├── lib/
│   ├── constants/                # Auth test IDs and constants
│   ├── shiftops/
│   │   ├── auth.js               # Bearer token generation & session lookup
│   │   └── db.js                 # MongoDB singleton connection & database accessor
│   ├── date.js                   # Europe/London timezone date helpers (todayStr, londonNow)
│   ├── shiftops-client.js        # Frontend API client (fetch wrapper + localStorage token)
│   └── shiftops-fx.js            # Haptic vibration, Web Audio API sounds, Browser Notifications
├── public/
│   ├── android-chrome-192x192.png
│   ├── android-chrome-512x512.png
│   ├── apple-touch-icon.png
│   ├── favicon-16x16.png
│   ├── favicon-32x32.png
│   ├── favicon.ico
│   ├── manifest.webmanifest      # Primary PWA manifest
│   ├── site.webmanifest          # Secondary web manifest
│   ├── splash.png                # Royal blue (#0103C4) splash graphic
│   ├── sw.js                     # Service Worker (united-lobby-hub-v2)
│   └── united-logo.png           # High-res 554x554 United globe logo
├── favicon_io/                   # Source archive of icon & splash assets
├── .env                          # Environment variables (MONGO_URL, DB_NAME) - not committed
├── next.config.js                # Next.js standalone output, CORS headers, webpack watch options
├── package.json                  # Dependencies and npm scripts
└── tailwind.config.js            # Tailwind configuration
```

---

## 4. System Architecture

### 4.1 High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client (Browser / Mobile PWA)"]
        UI["React UI (app/page.js, Login.jsx, Supervisor.jsx)"]
        FX["Feedback Engine (lib/shiftops-fx.js: Haptics, Audio, Notifications)"]
        API_Client["API Client (lib/shiftops-client.js + localStorage)"]
        SW["Service Worker (public/sw.js)"]
    end

    subgraph Server["Next.js 15 Server (Node.js Runtime)"]
        Router["Catch-All API Handler (app/api/[[...path]]/route.js)"]
        Auth["Auth Middleware (lib/shiftops/auth.js)"]
        Engine["Event Sourcing Engine (computeDailyState)"]
        DB_Mod["DB Connector (lib/shiftops/db.js)"]
    end

    subgraph Database["MongoDB"]
        Users[("users")]
        Sessions[("sessions")]
        Areas[("areas")]
        Rosters[("rosters")]
        Events[("daily_events")]
        Settings[("settings")]
    end

    UI --> FX
    UI --> API_Client
    API_Client <-->|"HTTPS / JSON + Bearer Token"| Router
    SW -.->|"Caches GET (excludes /api)"| UI
    Router --> Auth
    Router --> Engine
    Auth --> DB_Mod
    Engine --> DB_Mod
    DB_Mod <--> Users
    DB_Mod <--> Sessions
    DB_Mod <--> Areas
    DB_Mod <--> Rosters
    DB_Mod <--> Events
    DB_Mod <--> Settings
```

### 4.2 Request & Response Flow
1. **Frontend Request:** `api(path, opts)` in `lib/shiftops-client.js` reads `shiftops_token` from `window.localStorage`, attaches `Authorization: Bearer <token>`, and sends a JSON request to `/api${path}`.
2. **API Entry:** `app/api/[[...path]]/route.js` exports `GET`, `POST`, `PATCH`, `PUT`, and `DELETE` handlers, all routed through `safeHandle()` for centralized `try/catch` error handling (returning HTTP `500` on unhandled exceptions).
3. **Seeding & Routing:** `handle()` calls `ensureSeed()` on every request to guarantee at least one default area (`Lobby`), one supervisor (`admin`), and global settings exist.
4. **Authentication:** Public routes (`/api/ping`, `/api/seed`, `/api/auth/login`) bypass token checks. All other routes call `getUserFromRequest(request)` to validate the Bearer token against `sessions` and verify `user.role === 'supervisor'`.
5. **State Computation:** Operational endpoints (`/today`, `/history`, `/operations/action`) invoke `computeDailyState(employeeId, areaId, date)` to replay `daily_events` chronologically and return the derived state.

### 4.3 Attendance State Machine

```mermaid
stateDiagram-v2
    [*] --> NOT_LOGGED_IN
    NOT_LOGGED_IN --> WORKING : LOGIN
    WORKING --> NOT_LOGGED_IN : LOGIN_UNDO

    WORKING --> LUNCH : LUNCH_START
    LUNCH --> WORKING : LUNCH_END
    LUNCH --> WORKING : LUNCH_UNDO

    WORKING --> TEA : TEA_START
    TEA --> WORKING : TEA_END
    TEA --> WORKING : TEA_UNDO

    WORKING --> LESSON : LESSON_START
    LESSON --> WORKING : LESSON_END
    LESSON --> WORKING : LESSON_UNDO

    WORKING --> LEFT_EARLY : EARLY_LEAVE (Lieu / Unpaid)
    LEFT_EARLY --> WORKING : EARLY_LEAVE_UNDO

    WORKING --> LOGGED_OUT : LOGOUT
    LOGGED_OUT --> WORKING : LOGOUT_UNDO
```

### 4.4 Optimistic UI & Rollback Mechanism
In `Supervisor.jsx` (`TodayTab`), `handleOptimisticAction(emp, action, payload)`:
1. Snapshots `prevEmployees = [...data.employees]`.
2. Immediately computes and renders the expected next state (`nextState`, `nextSessionStart`, `nextLoginTime`, etc.) in local React state.
3. Fires `POST /api/operations/action` asynchronously.
4. On success, reconciles the card with the authoritative `res.state` returned by `computeDailyState()`.
5. On failure, restores `prevEmployees` and alerts the supervisor (`Action could not be saved: <error>`).

---

## 5. Application Modules

### 5.1 Authentication & Session Management (`Login.jsx`, `auth.js`)
- **Supervisor-Only Access:** Employees do not log in. Only users with `role: 'supervisor'` can authenticate.
- **Passwordless Username Login:** Supervisors enter their username (e.g., `admin`). `POST /api/auth/login` normalizes the username to lowercase, generates a 32-byte hex token (`crypto.randomBytes(32).toString('hex')`), stores it in `sessions`, and returns the token.
- **Persistence:** Stored in `localStorage` under `shiftops_token`.

### 5.2 Daily Operations Dashboard (`TodayTab` in `Supervisor.jsx`)
- **Live Clock & Timers:** Uses `useFastClock(serverOffset)` synced with `serverTime` from `/api/today` to tick elapsed session timers every second.
- **Filtering & Search:** Filters scheduled employees by state (`ALL`, `WORKING`, `AWAY`, `OUT`) and searches by name or `@username`.
- **Area Switcher:** Dropdown in the header switches `currentAreaId` and reloads the day's roster.

### 5.3 Attendance, Breaks & Lesson Tracking
- **Login / Logout:** Transitions between `NOT_LOGGED_IN` -> `WORKING` -> `LOGGED_OUT`.
- **Lunch & Tea Breaks:** Pill buttons (`Lunch`, `Tea`) transition `WORKING` -> `LUNCH` / `TEA`. Returning (`LUNCH_END` / `TEA_END`) calculates exact duration in seconds and appends to `lunchRecords` / `teaRecords`.
- **Lesson Tracking:** Clicking `Lesson` opens a `NativeActionSheet` with preset durations (`30`, `45`, `60`, `120` minutes) or a `Custom…` prompt. `expectedDurationMin` is stored in the `LESSON_START` event payload.

### 5.4 Early Leave Management (Lieu Leave & Unpaid Leave)
- **Two-Step Selection:** Clicking `Record Early Leave` in the `More` action sheet opens a modal dialog presenting two selectable cards:
  1. **Lieu Leave:** *"Deduct the early leave duration from the employee's available/accrued lieu balance."* (`reason: 'Early Leave / Lieu'`)
  2. **Unpaid Leave:** *"Record the early leave duration as unpaid time."* (`reason: 'Early Leave / Unpaid'`)
- **Confirmation:** Selecting an option and clicking **Continue** opens the `NativeActionSheet` confirmation, which dispatches `early_leave` with the selected `reason` to `/api/operations/action`.

### 5.5 Undo & Audit Trail (`TimelineSheet`)
- Every `*_UNDO` action appends an undo event (e.g., `LUNCH_UNDO`) rather than deleting history, incrementing `correctionCount` (displayed as an amber `N corr` badge on the employee card).
- Clicking **View Event History** fetches `GET /api/operations/events` and displays a chronological timeline of all events and undo corrections.

### 5.6 Roster & Scheduling (`RosterTab`)
- Displays a monthly calendar (`GET /api/rosters/calendar`) showing scheduled headcount per day.
- Clicking a date opens a modal to toggle employees for that date and area (`POST /api/rosters`).

### 5.7 Historical Records & Excel Reporting (`HistoryTab`)
- Fetches `GET /api/history?areaId=...&date=...` combining rostered employees and any employees with `daily_events` on that date.
- **Excel Export:** Uses `ExcelJS` and `file-saver` to generate `United-Lobby-Hub-LHR-Report-YYYY-MM-DD.xlsx` with columns: `Employee`, `Username`, `Status`, `Login`, `Logout / Left`, `Working Time`, `Lunch Duration`, `Tea Duration`, `Lesson Duration`, and `Corrections`.

### 5.8 Administrative Settings & Area Management (`SettingsTab`)
- Switch active work area (`PATCH /api/settings`).
- View employee directory and add new employees (`POST /api/employees`), defaulting `designation` to `'CSR'`.
- Toggle Haptic Feedback and Sound Effects (persisted in `localStorage` via `lib/shiftops-fx.js`).

---

## 6. API Documentation

All endpoints are served under `/api/*` via `app/api/[[...path]]/route.js`. Authenticated routes require `Authorization: Bearer <token>` from a `supervisor` user.

| Method | Endpoint | Auth | Purpose | Request Body / Query Params | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/ping` | Public | Health check | None | `{ ok: true, ts }` |
| `POST` | `/api/seed` | Public | Idempotent DB seed | None | `{ seeded: boolean }` |
| `POST` | `/api/auth/login` | Public | Supervisor login | `{ username }` | `{ token, user }` |
| `GET` | `/api/auth/me` | Supervisor | Validate session | None | `{ user }` |
| `POST` | `/api/auth/logout` | Supervisor | Invalidate session token | None | `{ ok: true }` |
| `GET` | `/api/settings` | Supervisor | Fetch global settings | None | `{ settings }` |
| `PATCH` | `/api/settings` | Supervisor | Update global settings | Partial settings object | `{ settings }` |
| `GET` | `/api/areas` | Supervisor | List work areas | None | `{ areas: [{ id, name }] }` |
| `POST` | `/api/areas` | Supervisor | Create work area | `{ name }` | `{ id, name }` |
| `PATCH` | `/api/areas/:id` | Supervisor | Rename work area | `{ name }` | `{ ok: true }` |
| `DELETE` | `/api/areas/:id` | Supervisor | Delete area (if >1 exists) | None | `{ ok: true }` |
| `GET` | `/api/employees` | Supervisor | List employees (`role: 'employee'`) | None | `{ employees: [...] }` |
| `POST` | `/api/employees` | Supervisor | Create employee | `{ name, username, shift?, designation? }` | `{ id }` |
| `PATCH` | `/api/employees/:id` | Supervisor | Update employee | `{ name?, username?, shift? }` | `{ ok: true }` |
| `DELETE` | `/api/employees/:id` | Supervisor | Delete employee & pull from rosters | None | `{ ok: true }` |
| `GET` | `/api/rosters/calendar` | Supervisor | Monthly headcount summary | `?areaId=...&month=YYYY-MM` | `{ dates: [{ date, count }] }` |
| `GET` | `/api/rosters` | Supervisor | Get roster for date | `?areaId=...&date=YYYY-MM-DD` | `{ roster }` |
| `POST` | `/api/rosters` | Supervisor | Upsert roster for date | `{ areaId, date, employeeIds: [] }` | `{ id }` |
| `DELETE` | `/api/rosters/:id` | Supervisor | Delete roster | None | `{ ok: true }` |
| `GET` | `/api/today` (or `/dashboard`) | Supervisor | Live dashboard cards & summary | `?areaId=...&date=YYYY-MM-DD` | `{ areaId, areaName, date, summary, employees, serverTime }` |
| `POST` | `/api/operations/action` | Supervisor | Append operational event | `{ employeeId, date?, areaId?, action, payload? }` | `{ ok: true, eventId, state }` |
| `GET` | `/api/operations/events` | Supervisor | Employee event audit trail | `?employeeId=...&date=YYYY-MM-DD` | `{ events: [...] }` |
| `GET` | `/api/history` | Supervisor | Daily historical metrics | `?areaId=...&date=YYYY-MM-DD` | `{ date, areaId, records }` |
| `DELETE` | `/api/history` | Supervisor | Purge history for area/date | `?areaId=...&date=...` or `&all=1` | `{ deletedEvents, deletedBreaks }` |

---

## 7. Database Documentation

**Engine:** MongoDB (configured via `MONGO_URL` and `DB_NAME`, defaulting to database `shiftops`).

### Collections & Schema

| Collection | Key Fields & Types | Purpose |
| :--- | :--- | :--- |
| `users` | `id` (UUID), `username` (String, lowercase), `name` (String), `role` (`'supervisor'` \| `'employee'`), `designation` (String, default `'CSR'`), `shift` (String), `createdAt` (Date) | Stores supervisors and managed CSRs/employees. |
| `sessions` | `token` (64-char hex), `userId` (UUID -> `users.id`), `createdAt` (Date) | Active supervisor Bearer tokens. |
| `areas` | `id` (UUID), `name` (String), `createdAt` (Date) | Work areas (e.g., `Lobby`). |
| `rosters` | `id` (UUID), `areaId` (UUID -> `areas.id`), `date` (`YYYY-MM-DD`), `employeeIds` (Array of UUIDs), `createdAt` (Date) | Maps employees scheduled to an area on a given date. |
| `daily_events` | `id` (UUID), `date` (`YYYY-MM-DD`), `areaId` (UUID), `employeeId` (UUID), `supervisorId` (UUID), `supervisorName` (String), `eventType` (String), `payload` (Object), `timestamp` (Date), `createdAt` (Date) | Immutable event log for all attendance, break, lesson, early leave, and undo actions. |
| `settings` | `id` (`'global'`), `organizationName` (String), `supervisorName` (String), `currentAreaId` (UUID), `hapticsEnabled` (Boolean), `soundEffectsEnabled` (Boolean), `defaultLessonDuration` (Number) | Global application configuration. |

### Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "authenticates"
    USERS ||--o{ DAILY_EVENTS : "subject_of"
    AREAS ||--o{ ROSTERS : "has"
    AREAS ||--o{ DAILY_EVENTS : "scoped_to"
    ROSTERS }o--o{ USERS : "schedules (employeeIds)"
    SETTINGS }o--|| AREAS : "currentAreaId"
```

> **Indexing Note:** No explicit `createIndex` calls exist in `db.js` or `route.js`. For production scale, IT should add indexes on `users.username`, `sessions.token`, `rosters(areaId, date)`, and `daily_events(employeeId, date)`.

---

## 8. Deployment, Local Setup & IT Maintenance

### 8.1 Environment Variables (`.env`)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `MONGO_URL` | **Yes** | MongoDB connection string (local container or MongoDB Atlas URI). |
| `DB_NAME` | No | Target database name (defaults to `shiftops`). |
| `CORS_ORIGINS` | No | Allowed CORS origin header (defaults to `*` in `next.config.js`). |

### 8.2 Local Development Setup
```bash
# 1. Install dependencies
npm install

# 2. Configure .env with MONGO_URL and DB_NAME

# 3. Run development server (port 3000)
npm run dev
```

### 8.3 Production Build & Deployment
`next.config.js` is configured with `output: 'standalone'`.
```bash
# Build optimized production bundle
npm run build

# Start production server
npm run start
```
> **Important:** Do not run `npm run build` while `npm run dev` is actively running against the same `.next` directory, as it overwrites dev server chunks and causes HTTP 500 errors until the dev server is restarted.

### 8.4 Backup, Logs & Troubleshooting
- **Database Backup:** Use `mongodump --uri="$MONGO_URL" --out=./backup` and `mongorestore` for disaster recovery.
- **Logs:** API errors are logged to `stdout`/`stderr` via `console.error('[API ERROR] ...')` in `safeHandle()`.
- **Service Worker Caching:** If clients experience stale UI after a deployment, increment `CACHE` in `public/sw.js` (currently `united-lobby-hub-v2`); the `activate` listener automatically purges older caches.

---

## 9. Known Limitations & Recommendations
1. **Passwordless Supervisor Auth:** Currently, `/api/auth/login` authenticates supervisors by username only without a password or SSO/OAuth check. **Recommendation:** Integrate corporate SSO (e.g., Entra ID / Auth0) or password hashing before exposing to the public internet.
2. **Database Indexes:** Add compound indexes on `daily_events(employeeId, date)` and unique indexes on `users.username` and `sessions.token` in MongoDB.
3. **Lieu Balance Calculation:** The UI now records `Early Leave / Lieu` vs `Early Leave / Unpaid` in `daily_events.payload.reason`, but automated lieu-hour balance accrual/deduction is not yet implemented in the backend.
4. **Timezone Coupling:** `lib/date.js` hardcodes `Europe/London` (appropriate for LHR). If expanded to other stations, parameterize the timezone in `settings`.
5. **Hosting & Infrastructure:** Exact production hosting provider, reverse proxy (Nginx/Cloudflare), and CI/CD pipeline are not defined in the repository and **require confirmation** from the deployment team.
