# Codesk

A lightweight, collaborative online code editor built with React, Monaco Editor, Express, Socket.IO, and MongoDB.

## Current Stage (`v0.6`)

- **Editor & Files:** Folder Explorer with drag-and-drop, multi-tab Monaco editing, `.zip` export, and an offline scratchpad.
- **Run & Preview:** Remote execution for C++, Python, Java, JavaScript, and C with `stdin`, plus sandboxed HTML/CSS/JS preview.
- **Collaboration & Roles:** User accounts, MongoDB persistence, async shared projects, per-file real-time sync, and 4 roles (`owner`, `admin`, `edit`, `view`).
- **Review & Testing:** Issue comments with moderation, role-based change history, viewer local test mode, Vitest/Supertest tests (`npm test`), and CI.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, `@monaco-editor/react`, `react-router-dom`, `socket.io-client`, `jszip`
- **Backend:** Node.js (ES Modules), Express 5, Socket.IO, Mongoose (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `cors`, `express-rate-limit`, `dotenv`, `nodemon`
- **Testing & CI:** Vitest, Supertest, GitHub Actions (`.github/workflows/ci.yml`)

---

## Local Setup (Windows)

### Option 1: Quick Scripts (`build.bat` / `run.bat`)
1. Copy `server/.env.example` to `server/.env` and fill in `MONGO_URI` and `JWT_SECRET`.
2. Run `build.bat` to install `server/` and `client/` dependencies and build the frontend bundle.
3. Run `run.bat` to start the Express server (`http://localhost:3001`), start the Vite dev server (`http://localhost:5173`), and open the app in your browser.

### Option 2: Manual Commands
1. Copy `server/.env.example` to `server/.env` and fill in your values.
2. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
3. Run in two separate terminals:
   ```bash
   npm --prefix server run dev
   npm --prefix client run dev
   ```
4. Run automated tests:
   ```bash
   npm test
   ```
5. Open `http://localhost:5173` in your browser.

---

## Known Limits

- **Sync model:** Debounced (`300ms`) per-file last-write-wins broadcast; simultaneous edits on the exact same line can overwrite each other (CRDTs like Yjs are future work).
- **Autosave & caps:** Active rooms flush dirty files to MongoDB every `5s` (and on last disconnect); projects are capped at `50` files and `100 KB` per file.
- **Auth storage:** JWTs use `localStorage` so cross-origin Vercel + Render deployments work without third-party cookie blocking.
