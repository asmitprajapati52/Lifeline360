<div align="center">

# 🚑 LifeLine360 – Emergency Healthcare Management System

**A real-time emergency healthcare coordination platform connecting patients, hospitals, and ambulance fleets through smart resource-based hospital discovery, live GPS navigation, and synchronized emergency dispatch.**

![React](https://img.shields.io/badge/React-19.2-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7.2-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-12.8-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Cloud Firestore](https://img.shields.io/badge/Cloud_Firestore-Real--Time-FF6F00?style=for-the-badge&logo=firebase&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=for-the-badge&logo=leaflet&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

</div>

---

## Table of Contents

- [Project Overview](#-project-overview)
- [Key Features](#-key-features)
- [Complete System Workflow](#-complete-system-workflow)
- [Technology Stack](#-technology-stack)
- [Project Architecture](#-project-architecture)
- [Project Folder Structure](#-project-folder-structure)
- [Installation and Setup](#-installation-and-setup)
- [Database Design](#-database-design)
- [Service Layer & External API Reference](#-service-layer--external-api-reference)
- [Security](#-security)
- [Screenshots](#-screenshots)
- [Future Improvements](#-future-improvements)
- [Contributing](#-contributing)
- [License](#-license)

---

## 📌 Project Overview

**LifeLine360** is a role-based web application built to streamline emergency medical coordination between three stakeholders: **public users (patients/bystanders)**, **hospital administrators**, and **ambulance drivers**.

### The Problem It Addresses
During critical medical emergencies, precious minutes are lost calling multiple hospitals to confirm ICU bed, ventilator, or oxygen availability, checking treatment affordability, and coordinating ambulance dispatch over the phone without shared visibility.

### How LifeLine360 Solves It
- **Smart Hospital Discovery:** Lets users combine multiple medical equipment requirements, blood groups, facilities, and numeric treatment budget limits using strict **AND** filtering, ranked by resource availability and verified patient ratings.
- **Synchronized Dispatch Workflow:** Persists every emergency request in **Cloud Firestore** and synchronizes state changes in real time across the User, Hospital, and Ambulance dashboards using `onSnapshot` listeners and atomic `runTransaction` updates.
- **Live Road-Network Navigation:** Integrates **Leaflet**, **OpenStreetMap**, **Nominatim geocoding**, and **OSRM driving directions** so ambulances navigate actual roads with distance, ETA, and turn-by-turn steps while users track live ambulance positions.

> **Primary Goal:** Reduce the time required to locate a properly equipped, affordable hospital and coordinate end-to-end emergency transportation.

---

## ✨ Key Features

### 👥 Public / User Dashboard (`src/components/PublicDashboard.jsx`)
- **Role-Based Authentication:** Register and sign in using Firebase Authentication; user profile and role are stored in Firestore (`users/{uid}`).
- **Smart Hospital Filtration:** Filter hospitals simultaneously by **Ventilators**, **Oxygen Cylinders**, **ICU Beds**, **General Beds**, **Oxygen Level (50%+)**, **Blood Group**, **Medical Facilities**, text search, and **Min / Max Budget (₹)**.
- **Verified Ratings & Reviews:** View real user-submitted hospital reviews and star averages; submit a 1–5 star rating and review once an emergency request reaches `Completed`.
- **Emergency Request Submission:** Select a specific matching hospital directly or via the **SOS Emergency** modal (`EmergencyModal.jsx`) with patient details, contact phone, emergency type, required equipment, description, address lookup (Nominatim), browser GPS capture, or interactive click-to-pin map selection.
- **Live Request Tracking:** Monitor the full multi-step progress bar under **My Emergency Requests**, view live ambulance location on a map, cancel cancellable requests, or click **Select Another Hospital** (pre-filled form, excluding the rejecting hospital) if a hospital rejects the request.
- **Distance Calculation:** Optional browser GPS toggle calculates live straight-line distance from the user to each listed hospital.

### 🏥 Hospital Dashboard (`src/components/HospitalDashboard.jsx`)
- **Scoped Hospital Workspace:** Strictly bound to the admin account's linked `hospitalId`.
- **Resource & Profile Management:** Update live counts for **ICU Beds**, **Ventilators**, **Oxygen Cylinders**, **General Beds**, **Oxygen Supply (%)**, **Estimated Treatment Cost (₹)**, **Phone**, **Address**, **Coordinates (lat/lng)**, **Available Blood Groups**, and **Medical Facilities**.
- **Real-Time Incoming Requests:** Receive `Pending Hospital Approval` requests instantly with patient details, clickable `tel:` contact link, required equipment, description, address, and estimated distance from the hospital.
- **Accept / Reject Requests:** Atomically accept requests (forwarding them to the ambulance dispatch queue) or reject them with a reason (notifying the user).
- **Ambulance Assignment:** Inspect every ambulance's ID, vehicle type, driver name/phone, onboard equipment, live GPS coordinates, distance to patient, and availability status before assigning; blocks occupied ambulances and any ambulance that already rejected that request.
- **Active Case Tracking & Completion:** View live ambulance tracking map for active trips, mark cases `Completed`, review historical cases, and inspect patient reviews.

### 🚑 Ambulance Dashboard (`src/components/AmbulanceDashboard.jsx`)
- **Scoped Vehicle Workspace:** Strictly bound to the driver account's linked `ambulanceId`.
- **Vehicle & Driver Info:** View vehicle number, type, driver details, onboard equipment, active/completed counts, and toggle availability (`available` ↔ `Offline`) when idle.
- **Assignment Handling:** Receive assigned requests in real time with patient and hospital information, `tel:` call links, required equipment, and **Accept / Reject Assignment** actions (rejecting frees the ambulance and returns the request to `Waiting for Ambulance Assignment`).
- **Status Progression:** Step active trips through `Ambulance On The Way` → `Ambulance Arrived` → `Patient Picked Up` → `Completed`.
- **Live GPS & Road-Network Navigation:** Broadcast live GPS via `navigator.geolocation.watchPosition` (plus manual coordinate input for desktop/indoor testing) and navigate via **RouteMap** (`Leaflet` + **OSRM** actual road geometry, distance, ETA, refresh route button, auto-reroute on movement > 100 m, and collapsible turn-by-turn steps). Automatically switches target from patient to hospital once marked `Patient Picked Up`.
- **Hospital-Accepted Dispatch Queue:** Real-time visibility into hospital-accepted requests awaiting ambulance assignment.

### ⚡ Smart Hospital Filtration & Ranking (`src/utils/hospitalRanking.js`)
- **Strict AND Filtering:** A hospital must satisfy **every** selected equipment requirement (`ventilators > 0`, `oxygenCylinders > 0`, `icuBeds > 0`, `generalBeds > 0`, `oxygen >= 50`), blood group, facility tag, and numeric `minBudget`/`maxBudget` range simultaneously.
- **Real Database Ratings:** Averages are computed exclusively from verified submissions in the `reviews` collection—never synthesized from resource counts.
- **Configurable Ranking Modes:**
  - **Smart Rank (default):** Weighted combination of normalized resource availability across selected equipment (`55%` when equipment filters are active, `35%` otherwise) and real normalized average rating (`45%` when equipment filters are active, `65%` otherwise).
  - **Highest Rated:** Real `averageRating` descending → review count → resource score → distance.
  - **Most Resources:** Selected resource availability score descending → rating → distance.
  - **Lowest Cost:** `avgCost` ascending → combined score → distance.
  - **Nearest:** Distance ascending → combined score.

### 🔔 Real-Time Notifications (`src/components/NotificationBell.jsx`)
- Scoped Firestore `notifications` listener per user/hospital/ambulance role with unread count badge, dropdown panel, mark-read / mark-all-read actions, and live toast popups for new requests, accept/reject events, assignments, trip milestones, cancellations, completions, and new reviews.

### 🌐 Connectivity Awareness (`src/App.jsx`)
- Displays an offline warning banner using `navigator.onLine` / browser `online` and `offline` events while Firestore handles local caching and reconnection.

---

## 🔄 Complete System Workflow

```mermaid
flowchart TD
    A["User Registers / Signs In (public role)"] --> B["Select Medical Requirements, Budget & Sort Mode"]
    B --> C["Smart AND Filtration & Ranking (hospitalRanking.js)"]
    C --> D["Submit Emergency Request with GPS & Equipment"]
    D --> E["Status: Pending Hospital Approval"]
    E --> F{"Hospital Decision"}
    F -- "Reject (with reason)" --> G["Status: Rejected (User notified; Select Another Hospital)"]
    F -- "Accept" --> H["Status: Hospital Accepted"]
    H --> I["Visible in Hospital & Ambulance Dispatch Queue"]
    I --> J["Hospital Assigns Available Ambulance"]
    J --> K["Status: Ambulance Assigned"]
    K --> L{"Ambulance Decision"}
    L -- "Reject (with reason)" --> M["Ambulance Freed; Status: Waiting for Ambulance Assignment"]
    M --> J
    L -- "Accept" --> N["Status: Ambulance Accepted"]
    N --> O["Status: Ambulance On The Way (Live GPS + OSRM Route)"]
    O --> P["Status: Ambulance Arrived"]
    P --> Q["Status: Patient Picked Up (Route Switches to Hospital)"]
    Q --> R["Status: Completed (Ambulance Freed)"]
    R --> S["User Submits 1-5 Star Rating & Review (Once per Request)"]
```

### Status Transitions

| Status | Triggered By | Allowed Next Statuses |
| :--- | :--- | :--- |
| `Pending Hospital Approval` | Public User | `Hospital Accepted`, `Rejected`, `Cancelled` |
| `Hospital Accepted` | Hospital Admin | `Waiting for Ambulance Assignment`, `Ambulance Assigned`, `Cancelled` |
| `Waiting for Ambulance Assignment` | Hospital / Ambulance Reject | `Ambulance Assigned`, `Cancelled` |
| `Ambulance Assigned` | Hospital Admin | `Ambulance Accepted`, `Waiting for Ambulance Assignment`, `Cancelled` |
| `Ambulance Accepted` | Ambulance Driver | `Ambulance On The Way`, `Completed` |
| `Ambulance On The Way` | Ambulance Driver | `Ambulance Arrived`, `Completed` |
| `Ambulance Arrived` | Ambulance Driver | `Patient Picked Up`, `Completed` |
| `Patient Picked Up` | Ambulance Driver | `Completed` |
| `Completed` | Ambulance Driver / Hospital Admin | *(Terminal — unlocks hospital rating & review)* |
| `Rejected` | Hospital Admin | *(Terminal — user can retry with another hospital)* |
| `Cancelled` | Public User | *(Terminal — frees assigned ambulance if any)* |

---

## 🛠️ Technology Stack

> **Architecture Note:** LifeLine360 uses **Firebase Authentication** and **Cloud Firestore** as its serverless real-time backend instead of a custom Express/MongoDB/Socket.IO server. Only technologies actually installed and used in this repository are listed below.

| Category | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | React `19.2` | Component-based UI across Public, Hospital, and Ambulance dashboards |
| **Build Tool** | Vite `7.2` | Fast dev server, HMR, and production bundling |
| **Language** | JavaScript (ES Modules) | Application logic, ranking algorithms, and service layer |
| **Styling** | Tailwind CSS `4.1` (`@tailwindcss/vite`) | Responsive glassmorphic UI styling and layout |
| **Icons** | Lucide React `0.563` | Consistent icon library across dashboards and modals |
| **Authentication** | Firebase Auth (`firebase` `12.8`) | Email/password registration, sign-in, and session persistence |
| **Database & Real-Time Sync** | Cloud Firestore (`firebase` `12.8`) | Persistent NoSQL storage, `onSnapshot` real-time updates, and `runTransaction` atomic workflows |
| **Database Security** | Firestore Security Rules (`firestore.rules`) | Role- and ownership-based access rules (deployed via Firebase Console) |
| **Interactive Maps** | Leaflet `1.9` + OpenStreetMap Tiles | Interactive map rendering, custom markers, and click-to-pin GPS picker |
| **Road Routing** | OSRM Public Driving API | Real road-network driving routes, distance, ETA, and turn-by-turn steps |
| **Geocoding** | OpenStreetMap Nominatim API | Forward address lookup to GPS latitude/longitude coordinates |
| **Linting** | ESLint `9.39` | Code quality checks with React Hooks and React Refresh rules |
| **Version Control** | Git & GitHub | Source control and collaboration |

---

## 🏗️ Project Architecture

```mermaid
flowchart LR
    subgraph Client["React 19 + Vite Frontend"]
        Login["LoginPage.jsx"]
        Pub["PublicDashboard.jsx + EmergencyModal.jsx"]
        Hosp["HospitalDashboard.jsx"]
        Amb["AmbulanceDashboard.jsx"]
        Map["RouteMap.jsx (Leaflet)"]
        Rank["hospitalRanking.js"]
        Svc["firestoreService.js / geo.js"]
    end

    subgraph Firebase["Firebase Backend (Serverless)"]
        Auth["Firebase Authentication"]
        DB["Cloud Firestore (onSnapshot + runTransaction)"]
        Rules["firestore.rules"]
    end

    subgraph Geo["External Open Mapping Services"]
        OSM["OpenStreetMap Tiles"]
        Nom["Nominatim Geocoding API"]
        OSRM["OSRM Driving Route API"]
    end

    Login --> Auth
    Login --> Svc
    Pub --> Rank
    Pub --> Svc
    Hosp --> Svc
    Amb --> Svc
    Svc <--> DB
    Rules -. protects .-> DB
    Map --> OSM
    Svc --> Nom
    Svc --> OSRM
```

### Entity Relationships (Firestore Collections)

```mermaid
erDiagram
    USERS ||--o{ EMERGENCIES : "submits (userId)"
    USERS ||--o{ REVIEWS : "writes (userId)"
    USERS }o--o| HOSPITALS : "admin link (hospitalId)"
    USERS }o--o| AMBULANCES : "driver link (ambulanceId)"
    HOSPITALS ||--o{ EMERGENCIES : "receives (hospitalId)"
    HOSPITALS ||--o{ REVIEWS : "rated by (hospitalId)"
    AMBULANCES ||--o{ EMERGENCIES : "assigned to (ambulanceId)"
    EMERGENCIES ||--o| REVIEWS : "1 review per request (review_requestId)"
    EMERGENCIES ||--o{ NOTIFICATIONS : "triggers (requestId)"
```

---

## 📂 Project Folder Structure

```text
Lifeline360/
├── public/
│   └── vite.svg                         # Default app icon
├── src/
│   ├── assets/
│   │   └── react.svg                    # Bundled asset
│   ├── components/
│   │   ├── AmbulanceDashboard.jsx       # Driver workspace, assignment actions, GPS & route map
│   │   ├── EmergencyModal.jsx           # Hospital-targeted emergency form with GPS & map picker
│   │   ├── HospitalDashboard.jsx        # Resource editor, request approval & ambulance assignment
│   │   ├── LoginPage.jsx                # Firebase Auth login & role-linked registration
│   │   ├── NotificationBell.jsx         # Real-time notification badge, dropdown & live toasts
│   │   ├── PublicDashboard.jsx          # Smart hospital filtration, rankings & live request tracking
│   │   ├── RatingModal.jsx              # 1–5 star rating submission & hospital reviews viewer
│   │   └── RouteMap.jsx                 # Reusable Leaflet + OSRM driving route & picker map
│   ├── constants/
│   │   └── workflow.js                  # Status constants, transition map, options & formatters
│   ├── data/
│   │   └── initialData.js               # Legacy reference seed data (not used in live runtime)
│   ├── services/
│   │   ├── emergencyService.js          # Wrapper delegating to createEmergencyRequest
│   │   ├── firebase.js                  # Firebase app, Auth, Analytics & Firestore initialization
│   │   └── firestoreService.js          # Real-time subscriptions & atomic Firestore transactions
│   ├── utils/
│   │   ├── auth.js                      # Legacy localStorage auth helper (superseded by Firebase Auth)
│   │   ├── geo.js                       # Coordinate validation, Haversine, Nominatim & OSRM client
│   │   └── hospitalRanking.js           # Strict AND filtration & multi-factor ranking engine
│   ├── App.css                          # Empty stylesheet placeholder
│   ├── App.jsx                          # Root auth gate, offline banner & role-scoped subscriptions
│   ├── index.css                        # Tailwind CSS v4 imports, animations & Leaflet icon tweaks
│   └── main.jsx                         # React root entry point
├── enrichFirestore.js                   # Non-destructive CLI script to add new schema fields to existing docs
├── eslint.config.js                     # ESLint flat config (browser + Node CLI override)
├── firestore.rules                      # Role-based Cloud Firestore security rules
├── index.html                           # HTML entry template
├── LICENSE                              # MIT License
├── package.json                         # Dependencies and npm scripts
├── package-lock.json                    # Locked dependency tree
├── postcss.config.cjs                   # PostCSS configuration
├── README.md                            # Project documentation
├── tailwind.config.js                   # Tailwind configuration
├── uploadAmbulances.js                  # CLI seed script for ambulances collection
├── uploadHospitals.js                   # CLI seed script for unique hospitals collection
└── vite.config.js                       # Vite + React + Tailwind plugin configuration
```

---

## ⚙️ Installation and Setup

### Prerequisites
- **Node.js** (v18+ recommended; tested on Node v24)
- **npm** (bundled with Node.js)
- **Git**
- A **Firebase project** with **Email/Password Authentication** and **Cloud Firestore** enabled

### 1. Clone the Repository
```bash
git clone https://github.com/asmitprajapati52/Lifeline360.git
cd Lifeline360
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Firebase & Security Rules
- Open `src/services/firebase.js` and ensure it points to your Firebase web app configuration (do **not** commit private server credentials).
- In **Firebase Console → Firestore Database → Rules**, deploy the rules from [`firestore.rules`](./firestore.rules).
- In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password**.

### 4. Environment Variables
No `.env` file is currently required or loaded by the codebase:
- Firebase client initialization currently resides directly in `src/services/firebase.js`.
- **Leaflet**, **OpenStreetMap tiles**, **Nominatim geocoding**, and **OSRM public routing** require no API keys.

> If you choose to externalize Firebase client config for your own deployment, update `src/services/firebase.js` to read `import.meta.env.VITE_FIREBASE_*` variables and keep `.env` in `.gitignore`.

### 5. Seed or Enrich Firestore Data (Optional)
For a fresh Firestore database, seed unique hospitals and ambulances:
```bash
node uploadHospitals.js
node uploadAmbulances.js
```
For an existing Firestore database that already contains `hospital_001`..`hospital_010` and `AMB-001`..`AMB-005`, enrich missing fields without overwriting existing names or resource counts:
```bash
node enrichFirestore.js
```

### 6. Run the Application
Commands from `package.json`:

```bash
# Start development server (Vite HMR)
npm run dev

# Run ESLint across the repository
npm run lint

# Build production bundle to dist/
npm run build

# Preview production build locally
npm run preview
```

### Quick End-to-End Test Flow
Open three browser windows (or incognito tabs) and register one account for each role on the login screen:
1. **Public User** — filter hospitals, select a hospital, submit an emergency request with GPS coordinates.
2. **Hospital Admin** (linked to the chosen hospital) — accept the request and assign an available ambulance.
3. **Ambulance Driver** (linked to the assigned ambulance) — accept the assignment, share/update GPS, follow the live OSRM road route, and step through to `Completed`.
4. Return to the **Public User** tab to see live status sync, notifications, and submit a 1–5 star rating & review.

---

## 🗄️ Database Design

LifeLine360 stores all operational data in six **Cloud Firestore** collections:

| Collection | Document ID | Key Fields | Purpose |
| :--- | :--- | :--- | :--- |
| **`users`** | Firebase Auth `uid` | `uid`, `email`, `fullName`, `phone`, `role` (`public` / `hospital` / `ambulance`), `hospitalId`, `ambulanceId`, `createdAt` | Stores role-based user profiles and linked hospital/ambulance records |
| **`hospitals`** | e.g. `hospital_001` | `name`, `category`, `location`, `address`, `coordinates` (`{lat, lng}`), `phone`, `icuBeds`, `generalBeds`, `ventilators`, `oxygenCylinders`, `oxygen`, `avgCost`, `priceRange`, `bloodGroups[]`, `facilities[]`, `ratingSum`, `reviewCount`, `averageRating`, `rating` | Stores live hospital capacity, pricing, blood bank, coordinates, and dynamically aggregated rating metrics |
| **`ambulances`** | e.g. `AMB-001` | `id`, `vehicleNo`, `driver`, `driverPhone`, `ambulanceType`, `equipment[]`, `coordinates` (`{lat, lng}`), `status` (`available` / `Assigned` / `On Duty` / `Offline`), `activeRequestId`, `assignedHospitalId`, `lastLocationUpdate` | Tracks ambulance fleet details, onboard equipment, live GPS coordinates, and active trip lock |
| **`emergencies`** | Auto-generated ID | `userId`, `patientName`, `patientPhone`, `age`, `bloodGroup`, `emergencyType`, `requiredEquipment[]`, `hospitalId`, `hospitalName`, `hospitalLocation`, `patientLocation`, `address`, `description`, `ambulanceId`, `ambulanceVehicleNo`, `driverName`, `driverPhone`, `ambulanceLocation`, `rejectedAmbulanceIds[]`, `status`, `statusHistory[]`, `ratingSubmitted`, `userRating`, `rejectionReason`, `cancellationReason`, `createdAt`, `updatedAt`, `completedAt` | Tracks the complete lifecycle of every emergency request, live coordinates, and audit history |
| **`reviews`** | `review_${requestId}` | `requestId`, `hospitalId`, `hospitalName`, `userId`, `userName`, `rating` (1–5 int), `comment`, `createdAt` | Stores verified patient reviews; deterministic doc ID guarantees at most one review per completed request |
| **`notifications`** | Auto-generated ID | `recipientUserId`, `recipientRole`, `hospitalId`, `ambulanceId`, `requestId`, `title`, `message`, `type`, `read`, `createdAt` | Real-time role-scoped event alerts for users, hospitals, and ambulances |

---

## 🔌 Service Layer & External API Reference

Because LifeLine360 connects directly to **Firebase Auth** and **Cloud Firestore**, it does **not** expose custom Express/HTTP REST endpoints. Below are the actual service functions in `src/services/firestoreService.js` and the external HTTP APIs called in `src/utils/geo.js`.

### Authentication & Users (`firestoreService.js`)
| Function | Description | Auth Required |
| :--- | :--- | :--- |
| `getUserProfile(uid)` | Fetch role profile from `users/{uid}` | Yes |
| `createUserProfile(data)` | Create role profile & verify linked `hospitalId`/`ambulanceId` exists | Yes |
| `linkUserToRecord(uid, updates)` | Update linked record fields on `users/{uid}` | Yes |

### Hospitals & Ambulances (`firestoreService.js`)
| Function | Description | Auth Required |
| :--- | :--- | :--- |
| `subscribeHospitals(cb, onErr)` | Real-time `onSnapshot` stream of all hospitals | Yes (in app) |
| `updateHospital(hospitalId, data)` | Update beds, ventilators, oxygen, cost, blood groups, facilities, coordinates | Yes (`hospital` role) |
| `subscribeAmbulances(cb, onErr)` | Real-time `onSnapshot` stream of all ambulances | Yes (in app) |
| `updateAmbulanceStatus(ambulanceId, status)` | Toggle idle ambulance between `available` and `Offline` | Yes (`ambulance` role) |
| `updateAmbulanceLocation(ambulanceId, coords, requestId)` | Push live GPS coordinates to ambulance and active emergency request | Yes (`ambulance` role) |

### Emergency Requests (`firestoreService.js` & `emergencyService.js`)
| Function | Description | Auth Required |
| :--- | :--- | :--- |
| `subscribeRequests(userProfile, cb, onErr)` | Role-scoped real-time stream of emergency requests | Yes |
| `createEmergencyRequest(payload)` | Validate inputs & GPS, prevent active duplicates, create `Pending Hospital Approval` request | Yes (`public` role) |
| `hospitalAcceptRequest(requestId, hospitalId)` | Transactionally accept pending request (`Hospital Accepted`) | Yes (`hospital` role) |
| `hospitalRejectRequest(requestId, hospitalId, reason)` | Transactionally reject pending request (`Rejected`) | Yes (`hospital` role) |
| `hospitalMarkWaitingAmbulance(requestId, hospitalId)` | Move accepted request to `Waiting for Ambulance Assignment` | Yes (`hospital` role) |
| `assignAmbulanceToRequest(requestId, hospitalId, ambulanceId)` | Transactionally lock free ambulance & assign to request | Yes (`hospital` role) |
| `ambulanceAcceptRequest(requestId, ambulanceId)` | Accept assignment (`Ambulance Accepted`, vehicle `On Duty`) | Yes (`ambulance` role) |
| `ambulanceRejectRequest(requestId, ambulanceId, reason)` | Reject assignment, free ambulance, return request to queue | Yes (`ambulance` role) |
| `advanceEmergencyStatus(requestId, nextStatus, actor)` | Enforce transition rules through `Completed`; auto-free ambulance on completion | Yes (`ambulance` / `hospital`) |
| `cancelEmergencyRequest(requestId, userId, reason)` | Cancel early-stage request & release assigned ambulance | Yes (`public` role) |

### Ratings, Reviews & Notifications (`firestoreService.js`)
| Function | Description | Auth Required |
| :--- | :--- | :--- |
| `submitHospitalReview(payload)` | Transactional 1–5 star review using `review_${requestId}`; recalculates hospital average | Yes (`public` role) |
| `subscribeHospitalReviews(hospitalId, cb, onErr)` | Real-time stream of reviews for a hospital | Yes (in app) |
| `subscribeNotifications(userProfile, cb, onErr)` | Role-scoped real-time notifications stream | Yes |
| `createNotification(payload)` | Persist a targeted notification | Yes |
| `markNotificationRead(notificationId)` | Mark a single notification as read | Yes |
| `markAllNotificationsRead(notifications)` | Batch-mark all unread notifications as read | Yes |

### External HTTP APIs (`src/utils/geo.js`)
| Method | Endpoint | Purpose | API Key |
| :--- | :--- | :--- | :--- |
| `GET` | `https://router.project-osrm.org/route/v1/driving/{lng1},{lat1};{lng2},{lat2}?overview=full&geometries=geojson&steps=true&alternatives=false` | Shortest/fastest road-network driving route, distance, ETA & turn-by-turn steps | None |
| `GET` | `https://nominatim.openstreetmap.org/search?format=json&limit=1&q={query}` | Forward geocoding from text address/landmark to GPS coordinates | None |

---

## 🔒 Security

Implemented security and integrity controls:
- **Firebase Authentication:** Managed email/password authentication with password handling offloaded to Firebase Auth (no plaintext password storage in the active app).
- **Database-Backed Role Routing:** Dashboard access is driven by the user's persisted Firestore `users/{uid}.role` document—existing accounts cannot switch roles via a login dropdown.
- **Role-Based Firestore Rules ([`firestore.rules`](./firestore.rules)):** Restricts profile reads/writes to the owner, prevents users from modifying their own `role`, scopes hospital updates to the linked `hospitalId`, scopes emergency reads/updates by role and ownership, disables deletes on core collections, and validates review ratings (`1–5` int) and deterministic IDs (`review_${requestId}`).
- **Transactional Integrity (`runTransaction`):** Prevents duplicate active requests, double acceptance, assigning occupied or previously-rejecting ambulances, invalid status transitions, and duplicate reviews for the same completed request.
- **Input & Coordinate Validation:** Validates required fields, phone/equipment inputs, rating range (`1–5`), and GPS bounds (`lat ∈ [-90, 90]`, `lng ∈ [-180, 180]`) before writing.

> **Important Deployment Reminders:**
> - Deploy [`firestore.rules`](./firestore.rules) in your Firebase Console so server-side authorization rules are enforced.
> - Firebase web client configuration is currently stored in `src/services/firebase.js` rather than `.env`; moving it to `VITE_FIREBASE_*` environment variables is recommended for stricter environment separation.
> - `src/utils/auth.js` is an unused legacy `localStorage` file retained from an earlier iteration and is not imported anywhere in the active application.

---

## 📸 Screenshots

No screenshot images are currently committed in this repository. Add your captured images under a `docs/screenshots/` folder and replace the placeholders below:

| Screen | Preview |
| :--- | :--- |
| **User Dashboard & Smart Filtration** | `![User Dashboard](docs/screenshots/user-dashboard.png)` |
| **Hospital Filtration Results** | `![Hospital Filtration](docs/screenshots/hospital-filtration.png)` |
| **Emergency Request Tracking** | `![Emergency Request Tracking](docs/screenshots/request-tracking.png)` |
| **Hospital Dashboard** | `![Hospital Dashboard](docs/screenshots/hospital-dashboard.png)` |
| **Ambulance Dashboard** | `![Ambulance Dashboard](docs/screenshots/ambulance-dashboard.png)` |
| **Live Map & OSRM Navigation** | `![Map Navigation](docs/screenshots/map-navigation.png)` |

---

## 🔮 Future Improvements

The following items are **planned enhancements** and are **not** currently implemented:

- **AI-Based Hospital Recommendations:** Severity-aware triage suggestions combining symptoms, traffic, and historical hospital turnaround times.
- **Predictive Resource Availability:** Forecasting ICU bed, ventilator, and oxygen depletion trends using historical demand.
- **Automated Ambulance Dispatch Optimization:** Suggesting the optimal nearest compatible ambulance (ALS/BLS/ICU-on-Wheels) based on live OSRM road ETA instead of manual selection.
- **Native Push Notifications:** Firebase Cloud Messaging (FCM) / Web Push alerts when the browser tab is closed or backgrounded.
- **Emergency Analytics Dashboard:** Response-time metrics, acceptance/rejection rates, and resource utilization charts for hospital admins.
- **Multilingual Support (i18n):** Regional language options to improve accessibility during emergencies.
- **Strict Environment Config & Automated E2E Tests:** Migrating Firebase web config into `.env` (`VITE_FIREBASE_*`) and adding Playwright/Vitest automated test suites with Firebase Emulator integration.

---

## 🤝 Contributing

Contributions are welcome! To contribute:

1. **Fork** the repository on GitHub.
2. **Create a feature branch:**
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. **Make your changes** and verify code quality:
   ```bash
   npm run lint
   npm run build
   ```
4. **Commit your changes:**
   ```bash
   git commit -m "feat: add concise description of your change"
   ```
5. **Push your branch** and open a **Pull Request**:
   ```bash
   git push origin feature/your-feature-name
   ```

---

## 📄 License

This project is licensed under the **MIT License** — see the [`LICENSE`](./LICENSE) file for details.

Copyright © 2026 Asmit Prajapati
