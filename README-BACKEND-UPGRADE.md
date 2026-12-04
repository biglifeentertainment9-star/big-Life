# BIG LIFE ENTERTAINMENT — backend upgrade integration build

## Included
- Existing page layout and CSS design retained.
- Email registration and login connected to PostgreSQL-backed accounts.
- bcrypt password hashes and PostgreSQL-backed Express sessions.
- Server-side Google ID-token verification.
- Artist profile, song catalogue, and administrator moderation API endpoints.
- CORS and cross-site session cookies for the existing Render Static Site plus a separately deployed Render Web Service.

## Not yet production-ready
JavaScript syntax checks pass, but this build has not been tested against the live PostgreSQL database, Render Web Service, Google OAuth configuration, or shared music storage. Do not replace the live Static Site yet.

After creating the backend Web Service, set `window.BIG_LIFE_API_BASE` in `index.html` to that exact service URL (for example `https://YOUR-SERVICE.onrender.com`) before deploying the frontend update. The current frontend defaults to a relative API URL until that value is set.

## Required Render Web Service environment variables
- `NODE_ENV=production`
- `DATABASE_URL` — existing PostgreSQL connection string
- `SESSION_SECRET` — random secret, at least 32 characters
- `FRONTEND_ORIGIN=https://big-life-2.onrender.com`
- `ADMIN_EMAIL=biglifeentertainment9@gmail.com`
- `ADMIN_PASSWORD_HASH` — generated with `npm run hash-password`
- `GOOGLE_CLIENT_ID=132156079681-5od9k365ttgd4akk0faac46m25sriu60.apps.googleusercontent.com`

Production startup fails safely if the database URL, session secret, frontend origin, admin email, or admin password hash is missing.

## Administrator password
Run `npm run hash-password` in a trusted terminal. Choose a new password of at least 14 characters. Add the generated hash only to Render's private environment variables. Never commit secrets to GitHub or send them in chat.

## Music storage
Uploads remain disabled until shared S3-compatible storage is configured. This avoids saving user uploads to Render's temporary filesystem. Configure all `S3_*` variables when a suitable provider is available.

## API endpoints
- `GET /api/health`
- `GET /api/auth/me`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/google`
- `POST /api/auth/logout`
- `GET /api/songs`
- `POST /api/upload-song`
- `GET /api/artists/:userId`
- `PUT /api/artists/me`
- `GET /api/admin/users`
- `PATCH /api/admin/users/:id/status`
- `DELETE /api/admin/users/:id`
- `PATCH /api/admin/songs/:id/status`
