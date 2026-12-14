<<<<<<< HEAD
# ELIMUHURU – full-stack platform with admin panel

## Setup
1. Install Node 18+ and MySQL 8 (or MariaDB 10.5+). Create a MySQL user that can create databases.
2. `npm install`
3. `cp .env.example .env` and fill it in (set `JWT_SECRET`, DB credentials, `ADMIN_EMAIL`, `ADMIN_PASSWORD` of 10+ chars).
4. `npm run migrate` – creates the database and all 17 tables (safe to re-run).
5. `npm run seed` – creates roles, education levels, categories, starter subjects, site defaults and the first administrator from `.env`.
6. `npm start` – open http://localhost:3000. Remove `ADMIN_PASSWORD` from `.env` afterwards.

Admin panel: http://localhost:3000/admin (log in with the seeded admin). The public site starts empty until resources are published. Re-running `npm run seed` is safe and adds default About/Mission/Vision text and FAQs if missing.

## API
All responses are JSON; errors are `{ "error": "message" }`; lists return `{ data, page, limit, total }`. Auth is an httpOnly SameSite=Strict cookie. Everything under `/api/admin` requires the admin role.

**Public:** `POST /auth/register` (student|teacher), `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /filters`, `GET /resources?category&level&q&page&limit` (published only), `POST /resources/:id/view`, `GET /resources/:id/download`, `GET /content` (About, mission, vision, contact, FAQs, announcements), `POST /feedback`.

**Admin (`/api/admin`):**
- `GET /stats` – dashboard numbers, recent items, 30-day trends
- `resources` – `GET/POST /resources`, `GET/PUT/DELETE /resources/:id`, `PATCH /resources/:id/status`, `PATCH /resources/:id/featured`
- `levels`, `categories`, `subjects`, `faqs`, `announcements` – each `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`
- `users` – `GET /users?q&role&page`, `POST /users` (create admin or any role), `PUT /users/:id`, `DELETE /users/:id`
- `feedback` – `GET /feedback?q&state`, `PATCH /feedback/:id` (is_read, is_resolved), `DELETE /feedback/:id`
- `GET /content`, `PUT /content/:key` (about|mission|vision), `GET/PUT /settings`, `PUT /profile`, `POST /password`
- `GET /reports?from&to&level&category&subject[&format=csv]`

Uploads: pdf, doc, docx, ppt, pptx, mp4, webm, mov (thumbnails jpg, png, webp), limit `MAX_UPLOAD_MB`; stored with random names and served only via the download endpoint for published resources.

## Security & performance notes
- **Downloads require sign-in**, enforced in `GET /api/resources/:id/download` (401 `AUTH_REQUIRED` otherwise). Uploaded files live in `uploads/`, outside the public web root, and are only reachable through that endpoint, and only for published resources.
- Sessions are stored server-side (hashed id in the `sessions` table); logout, deactivation and password change end them immediately.
- Uploads are checked by extension, size and file signature.
- Set `TRUST_PROXY=1` in `.env` only when running behind a reverse proxy (otherwise client IPs could be spoofed to dodge rate limits).
- The public site pages resources from the server (12 at a time, debounced search) and caches filters/content for 30 seconds.
- `npm run migrate` also adds missing performance indexes safely (no data is touched).

## Testing
With the server running: `npm test` (needs `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`). It checks the download rules, direct-URL access, logout, role checks and upload validation, and cleans up after itself.

## Known gaps
Website logo upload is not implemented. PDF export uses the browser's Save as PDF from the print dialog (no server-side PDF library). Cover images are stored but not yet displayed on public cards. The `comments` and `notifications` tables exist but have no UI.
=======
A user-friendly website that helps students and teachers to find education resources from primary to high school.
>>>>>>> origin/main
