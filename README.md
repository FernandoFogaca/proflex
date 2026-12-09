# ProFlex — Physiotherapy Practice Management

**Management · Scheduling · Care**

![Status](https://img.shields.io/badge/status-active%20development-0F766E)
![React](https://img.shields.io/badge/React-19-164D55)
![Firebase](https://img.shields.io/badge/Firebase-Authentication%20%26%20Firestore-164D55)
![Tests](https://img.shields.io/badge/automated%20tests-104%20passed-0F766E)

ProFlex is a web-based practice management system designed to support physiotherapists and clinics in their daily administrative and clinical work. It brings appointment scheduling, patient registration, clinical assessments, consultation history and document management together in a single platform.

The project aims to simplify everyday workflows, reduce repetitive administrative tasks and help professionals maintain organised clinical records. It is being developed within the supervised project component of a degree in Systems Analysis and Development, with requirements informed by a working physiotherapy practice.

**Live application:** [proflex-gamma.vercel.app](https://proflex-gamma.vercel.app/)

**Development status:** Active development — updated 10 December 2026.

> ProFlex has not yet completed the security, privacy and operational validation required for unrestricted use with real patient information. This README describes the current repository; the deployed application and its service configuration may differ.

## Features

### Appointment Scheduling and Reminders

- Daily appointment calendar, date navigation and configurable consultation durations.
- Appointment booking, rescheduling and status management.
- Scheduling for registered professionals.
- Server-side transactional appointment operations designed to prevent conflicting concurrent bookings within an account.
- Personal commitments and configurable reminders.

### Patient Management and Clinical Records

- Patient registration, profile management and search.
- Personal and contact details, medical history, diagnoses, medication and clinical information.
- Musculoskeletal and neurological condition tracking.
- Structured five-stage initial assessment with a final review before saving.
- Initial assessments presented as Consultation 01, followed by sequentially numbered consultations.
- Consultation records covering assessment, treatment, progress and clinical recommendations.
- Reversible archiving of patients and consultations, with authentication, a recorded reason and an audit history.
- Examination files and clinical photographs linked to patient records.

### Clinical Documents and Reports

- PDF document generation using jsPDF.
- Clinical reports, attendance declarations, medical certificate drafts and prescription drafts.
- Patient record summaries and individual consultation records.
- Protected storage and authorised retrieval of new clinical documents and profile photographs.
- Server-side structural PDF validation, including checks on file content and size.
- Document cancellation that preserves the original record and cancellation reason.

Document templates assist professional workflows. Their contents and suitability must be checked by the responsible healthcare professional.

### Dashboard and Productivity

- Daily agenda, upcoming consultations, birthday notifications and practice statistics.
- Direct access to new appointments, patient registration, clinical records and personal commitments.
- Assisted communication through WhatsApp and email, subject to recorded contact permissions.
- Responsive navigation and a consistent ProFlex visual identity.
- Light and dark themes.

### Authentication and Administration

- Firebase Authentication, email verification and protected application routes.
- Account-specific patient and appointment records.
- Session persistence preferences and pause/resume functionality with re-authentication and recorded pause intervals.
- Separate account administration and platform-owner administration.
- Administrative directories for team members and units; individual staff access and clinical permissions remain under development.

## Technology Stack

| Technology | Purpose |
|---|---|
| React 19 and JavaScript (JSX) | User interface and application logic |
| Vite 6 | Development tooling and production builds |
| React Router | Navigation and protected routes |
| React Context API | Shared application state |
| Firebase Authentication | Account authentication |
| Cloud Firestore | Patient, appointment and application records |
| Firebase Admin SDK | Privileged, authenticated server-side operations |
| Cloudinary | Protected clinical file and photograph storage |
| Vercel | Hosting and serverless API functions |
| Bootstrap and CSS | Responsive layouts and custom themes |
| Lucide React | Interface icons |
| Recharts | Statistics and data visualisation |
| jsPDF | PDF generation |
| Vite PWA | Progressive web application support |
| Vitest and React Testing Library | Automated regression and component testing |

## Architecture

```text
React application
    |
    +-- Firebase Authentication
    |
    +-- Cloud Firestore (account-scoped records)
    |
    +-- Authenticated Vercel API
            |
            +-- Firebase Admin SDK
            +-- Cloudinary (protected attachments)
```

Clinical records and appointments are organised under account-specific Firestore paths. Server-side operations verify authentication and account ownership. New protected attachments are accessed through authorised, time-limited URLs.

Selected interface preferences and session-related settings are retained in browser storage. Account-scoped browser storage is not a substitute for server-side access control or encryption.

### Repository Structure

```text
proflex/
├── api/                      # Server-side endpoints
│   ├── admin/
│   ├── agenda/
│   └── exames/
├── src/
│   ├── authentication/
│   ├── components/
│   ├── context/
│   ├── pages/
│   ├── services/
│   ├── test/
│   ├── __tests__/
│   ├── App.jsx
│   └── main.jsx
├── docs/
├── scripts/backup/
├── firestore.rules
├── firebase.json
├── vercel.json
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- A compatible Node.js and npm installation.
- A development Firebase project with Authentication and Firestore configured.
- A Cloudinary development account configured for protected file storage.
- Vercel CLI for local development involving serverless endpoints.

### Installation

```bash
git clone https://github.com/FernandoFogaca/proflex.git
cd proflex
npm ci
```

### Environment Configuration

Create a local `.env.local` file with the Firebase web application configuration:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Configure the server-side environment separately:

```dotenv
FIREBASE_SERVICE_ACCOUNT_JSON=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Use your own development service configuration. Never expose server credentials in client-side environment variables, source files, screenshots or commits. Keep development services separate from production and use synthetic patient records for testing.

### Development Commands

```bash
# Front-end development only
npm run dev

# Full-stack local development (with Vercel CLI configured)
vercel dev --listen 3002

# Automated tests
npm run test:run

# Production build
npm run build

# Local preview of the built front end
npm run preview

# Static analysis
npm run lint
```

The Vite-only development server and static preview do not run the Vercel serverless API. Full clinical file and server-side appointment workflows require a configured API environment.

## Testing and Quality Assurance

Latest locally recorded test result: **10 December 2026, 00:11:21 CET**, for the implementation integrated into `main` at commit [`c527e7d`](https://github.com/FernandoFogaca/proflex/commit/c527e7d7d04c7543819d23fc6233aff38d777810).

| Verification | Result |
|---|---:|
| Automated tests | 104 passed / 104 |
| Test files | 10 passed / 10 |
| Test execution | 1.66 seconds |
| Production build | Successful (4.71 seconds) |

The automated suite covers clinical documents, profile photographs, clinical archiving, appointment conflict handling, account isolation, administrative authorisation, session pause, session preferences, protected routes and navigation.

These results include unit tests, component tests and simulated integrations. They do not establish that the deployed application is fully secure, that live concurrent Firestore transactions have been validated, or that all real-world clinical workflows are ready for production.

## Security and Data Protection

Recent development has focused on isolating account data, protecting new photographs and attachments, preserving clinical history, checking PDF contents and preventing scheduling conflicts.

Further validation is required before wider clinical use:

- Validate Firestore rules in an isolated emulator and coordinate their deployment with the new API.
- Verify account isolation, protected file downloads and concurrent booking behaviour against real development services.
- Review legacy public photographs and upload presets, and plan a safe migration without losing clinical records.
- Complete server-side file security and retention checks. Structural PDF validation is not malware scanning.
- Review clinical record integrity, credential management, privacy obligations and backup restoration.

No claim of regulatory compliance or completed production security certification is made.

## Development Roadmap

The next stages will focus on refining existing functionality rather than expanding the project unnecessarily:

- Simplify and refine the clinical record interface.
- Improve the relationship between team members, professionals and units.
- Streamline account and platform administration.
- Remove redundant code and improve application loading performance.
- Improve accessibility, mobile usability and consistency across the interface.
- Complete practical integration testing and user acceptance testing.
- Complete the user guide, technical documentation and supervised project report.

Subscription billing and additional automation remain possible future developments rather than completed features.

## Project Background

ProFlex began as an independent software development project and has been developed further within a supervised academic project. Its design is informed by the everyday requirements of physiotherapy professionals, with an emphasis on practical usability, maintainability and responsible handling of clinical information.

## Repository and Developer

- [Main branch](https://github.com/FernandoFogaca/proflex/tree/main)
- [Development branch](https://github.com/FernandoFogaca/proflex/tree/teste-exames)
- [Commit history](https://github.com/FernandoFogaca/proflex/commits/main)

**Fernando P. Fogaça**  
Systems Analysis and Development · Software Development

[GitHub profile](https://github.com/FernandoFogaca)

---

*ProFlex — Management · Scheduling · Care*
