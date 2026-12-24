# Codesk

A lightweight, collaborative online code editor built with React, Monaco Editor, Express, and Socket.IO.

## Current Stage (`v0.2`)

- Monorepo with `shared/`, `client/`, and `server/` workspaces (ES Modules).
- Express 5 backend exposing `GET /api/status` and rate-limited `POST /api/run` (`20` req/min, `10s` timeout) via the `CodeRunner` service (Codapi + Wandbox fallback, plus optional Judge0).
- Language selector supporting **C++, Python, Java, JavaScript, C, HTML, and CSS** with per-language editor state.
- `stdin` + Output panel for runnable languages and a sandboxed (`sandbox="allow-scripts"`) live preview for **HTML + CSS**.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, `@monaco-editor/react`
- **Backend:** Node.js (ES Modules), Express 5, `express-rate-limit`, `dotenv`, `nodemon`

---

## Local Setup (Windows)

### Option 1: Quick Scripts (`build.bat` / `run.bat`)
1. Run `build.bat` to install `server/` and `client/` dependencies and build the frontend bundle.
2. Run `run.bat` to start the Express server (`http://localhost:3001`), start the Vite dev server (`http://localhost:5173`), and open the app in your browser.

### Option 2: Manual Commands
1. Create `server/.env`:
   ```env
   PORT=3001
   ```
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
4. Open `http://localhost:5173` in your browser.
