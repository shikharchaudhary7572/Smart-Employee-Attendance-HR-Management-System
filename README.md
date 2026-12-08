# NexaHR — Smart Employee Attendance & HR Management System

A full-stack **Smart Employee Attendance & HR Management System (HRMS)** built for enterprise workforce operations and campus placement showcases. It models a 100-employee organization across 6 departments with Role-Based Access Control (RBAC), automated time-tracking rules, interactive monthly calendars, leave approval workflows, CSV reporting, and admin policy configuration.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Lucide Icons | Responsive role-based dashboards, interactive calendars, custom SVG charts |
| **Backend** | Node.js 24, Express 4, JWT (`jsonwebtoken`), `bcryptjs` | RESTful API, authentication, role guards, attendance & leave engines |
| **Database** | SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) | Zero-setup persistent relational database with foreign keys & WAL mode |
| **Testing** | Node.js built-in Test Runner (`node:test`, `node:assert`) | Automated API integration tests covering auth, RBAC, punches, leaves, and admin |

---

## Core Features by User Role

### 1. Employee Dashboard
- **Live Check In / Check Out**: One-click punch with Office / Hybrid / Remote mode selector, live running elapsed timer, and automatic detection of late arrivals or early departures.
- **Attendance History & Monthly Calendar**: Color-coded interactive monthly calendar (Present, Late, Half Day, On Leave, Absent, Holidays) + detailed punch table.
- **Working Hours Analytics**: Visual daily hours bar chart compared against configured shift targets.
- **Apply & Track Leave**: Live leave balances (Casual, Sick, Earned), business-day calculation excluding weekends/holidays, half-day option, and HR remark tracking.
- **Profile Management**: Update contact details, work location, avatar accent color, and password.

### 2. HR Manager Dashboard
- **Live Organization Snapshot**: Real-time counts of checked-in, late, on-leave, and not-yet-punched staff across 100 employees.
- **All Employee Attendance**: Filter by date, department, status (`Present`, `Late`, `Early Departure`, `Half Day`, `On Leave`, `Absent`), search, paginate, and regularize/edit records.
- **Leave Approvals**: Review pending requests with employee leave balance visibility and approve/reject with HR remarks (auto-updates leave balances and marks attendance calendar on approval).
- **Employee Records**: Searchable directory with monthly attendance stats and detailed profile drawer.
- **Monthly & Late Arrival Reports**: Department/employee attendance matrix, repeat latecomers leaderboard, and one-click **CSV Export**.

### 3. Administrator Dashboard
- **Overall Analytics**: Organization-wide headcount, 14-day attendance trend chart, department attendance comparison, and leave type distribution.
- **Employees & HR Accounts**: Full CRUD to add, edit, promote/demote roles (`Employee`, `HR Manager`, `Administrator`), deactivate/reactivate, reset passwords, or remove users.
- **Departments**: Create, edit, and delete departments with department head and live active headcount.
- **Office Timings & Policies**: Configure shift start/end times, grace period (minutes), full-day & half-day hour thresholds, and official working days.
- **Configure Holidays**: Add/remove National, Company, and Optional holidays reflected across all calendars and leave calculations.

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Seed Database (100 Employees + 35 Days History)
```bash
npm run seed
```

### 3. Run Development Servers (Backend + Frontend)
```bash
npm run dev
```
- **Frontend UI**: http://localhost:5173
- **Backend API**: http://localhost:5000/api/health

### 4. Run Tests & Production Build
```bash
npm test
npm run build
```

---

## Demo Login Credentials (1-Click Buttons Available on Login Page)

| Role | Email | Password |
|---|---|---|
| **Employee** | `aarav.sharma@nexacorp.in` | `Password@123` |
| **HR Manager** | `priya.nair@nexacorp.in` | `Password@123` |
| **Administrator** | `vikram.mehta@nexacorp.in` | `Password@123` |

---

## Project Structure

```text
Smart attendence/
├── package.json                  # Root scripts (dev, seed, test, build)
├── backend/
│   ├── .env                      # Port, JWT secret, DB path
│   ├── data/hrms.db              # Auto-generated SQLite database
│   ├── tests/api.test.js         # Automated API integration tests
│   └── src/
│       ├── app.js                # Express app & route mounting
│       ├── server.js             # Entry point + auto-seed on empty DB
│       ├── db/
│       │   ├── database.js       # SQLite schema & connection
│       │   └── seed.js           # 100 employees, 6 depts, 35d attendance, leaves
│       ├── middleware/auth.js    # JWT authentication & RBAC role guards
│       ├── utils/timeUtils.js    # Late/early/working hours & business day engine
│       └── routes/               # auth, attendance, leaves, employees, admin, reports
└── frontend/
    ├── vite.config.js            # Vite + Tailwind v4 + /api proxy
    └── src/
        ├── api/client.js         # Fetch wrapper + CSV export helper
        ├── context/AuthContext.jsx
        ├── components/           # Layout, LoginPage, MonthlyCalendar, UI, Charts
        └── views/                # EmployeeViews, HrViews, AdminViews
```
