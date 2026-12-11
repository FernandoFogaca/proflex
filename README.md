# ProFlex — Physiotherapy Practice Management

**Management · Scheduling · Care**

![Status](https://img.shields.io/badge/status-academic%20project%20completed-0F766E)
![React](https://img.shields.io/badge/React-19-164D55)
![Firebase](https://img.shields.io/badge/Firebase-Authentication%20%26%20Firestore-164D55)
![Tests](https://img.shields.io/badge/automated%20tests-104%20passed-0F766E)

ProFlex is a web-based practice management system designed to support physiotherapists and clinics in their daily administrative and clinical work. It brings appointment scheduling, patient registration, clinical assessments, consultation history and document management together in a single platform.

The project aims to simplify everyday workflows, reduce repetitive administrative tasks and help professionals maintain organised clinical records. Its academic development was completed within the supervised project component of a degree in Systems Analysis and Development, with requirements informed by a working physiotherapy practice.

**Live application:** [proflex-gamma.vercel.app](https://proflex-gamma.vercel.app/)

**Project status:** Completed — academic development concluded on 10 December 2026.

**Academic release:** [v1.0.0-academico](https://github.com/FernandoFogaca/proflex/tree/v1.0.0-academico).

The academic implementation is complete. The application has been deployed to production, and its core workflows have been tested. The development scope is closed for the academic submission; subscription billing and other extensions are not part of this release.

> Academic completion does not constitute clinical production certification. ProFlex has not completed all security, privacy and operational validation required for unrestricted use with real patient information. The system was developed with a physiotherapy practice as a pilot stakeholder. The deployed application and its service configuration may differ from the tagged repository snapshot.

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
- Administrative directories for team members and units; individual staff access and granular clinical permissions are outside the completed academic scope.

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

Recorded automated regression test baseline: **10 December 2026, 00:11:21 CET**, for the implementation integrated into `main` at commit [`c527e7d`](https://github.com/FernandoFogaca/proflex/commit/c527e7d7d04c7543819d23fc6233aff38d777810).

| Verification | Result |
|---|---:|
| Automated tests | 104 passed / 104 |
| Test files | 10 passed / 10 |
| Test execution | 1.66 seconds |
| Production build | Successful (4.71 seconds) |

The automated suite covers clinical documents, profile photographs, clinical archiving, appointment conflict handling, account isolation, administrative authorisation, session pause, session preferences, protected routes and navigation.

These results include unit tests, component tests and simulated integrations. The following additional checks were recorded during the closing session on 10 December 2026:

| Verification | Recorded result |
|---|---|
| Automated regression suite | 104/104 passed |
| API HTTP method and unauthenticated access checks | 21 checks passed (14 local and 7 online) |
| Firestore security rules in an isolated emulator | 21/21 passed |
| Synthetic Firestore restoration | 6/6 documents restored; repeat overwrite blocked |
| Authenticated access checks in the emulator | 8/8 passed |
| Firestore backup and integrity verification | 68/68 documents |
| Referenced Cloudinary attachment backup | 18/18 files verified |
| Production deployment | Promoted successfully; Ready |
| Functional checks following deployment and rules publication | Core workflows reported working by the developer |

The counts represent different kinds of checks and are not a single automated test suite. Repeated emulator runs are not counted as additional distinct tests. These results do not establish that the deployed application is fully secure, that live concurrent Firestore transactions have been validated, or that all real-world clinical workflows are ready for unrestricted production use.

## Security and Data Protection

The completed academic implementation includes account-scoped Firestore paths, verified-email access to clinical records, server-side appointment mutations, authenticated access to protected attachments, restrictions on direct clinical record deletion and controls on administrative privileges.

The revised Firestore rules were tested in an isolated emulator and, according to the final deployment record and developer confirmation, published on 10 December 2026 after the updated application was deployed. Functional checks were subsequently reported as successful.

### Backup and Recovery

An encrypted backup routine was configured on the developer's Mac for 20:30 each day. A triggered execution of the scheduled routine successfully backed up the Firestore documents and referenced Cloudinary attachments, and verified the recovered copies.

- Firestore: 68 documents in the verified snapshot.
- Cloudinary: 18 referenced attachments in the verified snapshot.
- Integrity: SHA-256 verification of recovered copies.
- Restoration: tested with six synthetic documents in an isolated Firestore emulator; no production records were overwritten.

The routine depends on the availability of the Mac, its credentials and the encrypted remote storage. The recorded counts reflect a snapshot taken during testing, not the current number of records. Firebase Authentication, rules and indexes are not included in the Firestore data backup; unreferenced Cloudinary assets are not covered. A full restoration of the real database and its attachments has not been tested.

### Remaining Validation Requirements

Academic completion does not remove the need for further safeguards before unrestricted clinical use:

- Broader authenticated integration testing, live concurrent booking tests and independent verification of account isolation.
- Review of legacy public photographs and upload presets, with a safe migration plan where necessary.
- Additional file security, malware scanning and retention checks. Structural PDF validation is not malware scanning.
- Further clinical history integrity controls: the current rule prevents simple consultation-history truncation but does not prevent arbitrary substitution of entries.
- Review of privacy obligations, credential management, full recovery procedures and operational safeguards.

No claim of regulatory compliance or completed production security certification is made.

## Academic Completion and Scope

The academic software development phase was closed on **10 December 2026**. The delivered scope includes scheduling, patient management, initial assessments, consultations, clinical records, attachments, reports, authentication, separate administration interfaces and the public presentation page.

The application is available online, and the academic repository snapshot is preserved under the release tag `v1.0.0-academico`. No further application changes are planned for this academic submission. The final supervised project report, technical documentation and user guide are separate documentation deliverables.

### Outside the Academic Scope

The following items are recorded as limitations or possible future extensions, rather than unfinished requirements for the academic software delivery:

- Subscription billing, recurring payments and payment gateway integration. The public subscription button is not an implemented billing service; no payment is processed through ProFlex as part of this release.
- Display of the patient's profile photograph in the initial assessment and consultation headers. Profile photographs are already supported in the patient list and clinical record; the remaining issue is visual.
- Individual staff accounts, granular staff permissions and extended team and unit management.
- Further accessibility, performance and mobile usability refinements, additional automation and broader testing.
- Full backup restoration and the additional security and privacy validation described above.

These items do not change the completed status of the defined academic development scope. They must not be interpreted as features already delivered or as a guarantee of readiness for unrestricted clinical use.

## Project Background

ProFlex began as an independent software development project and has been developed further within a supervised academic project. Its design is informed by the everyday requirements of physiotherapy professionals, with an emphasis on practical usability, maintainability and responsible handling of clinical information.

## Repository and Developer

- [Main branch](https://github.com/FernandoFogaca/proflex/tree/main)
- [Academic release](https://github.com/FernandoFogaca/proflex/tree/v1.0.0-academico)
- [Development branch (historical)](https://github.com/FernandoFogaca/proflex/tree/teste-exames)
- [Commit history](https://github.com/FernandoFogaca/proflex/commits/main)

**Fernando P. Fogaça**  
Systems Analysis and Development · Software Development

[GitHub profile](https://github.com/FernandoFogaca)

---

*ProFlex — Management · Scheduling · Care*
