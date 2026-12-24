# Codesk

A lightweight, collaborative online code editor built with React, Monaco Editor, Express, and Socket.IO.

## Current Stage (`v0.3`)

- Monorepo with `shared/`, `client/`, and `server/` workspaces (ES Modules).
- Directory/file Explorer with folder highlighting, VS Code-style right-click context menu, drag-and-drop moving, create/rename/delete (`shared/ops.js`), and open file tabs (`EditorTabs`).
- Automatic language detection (`shared/langs.js`) and local workspace persistence via `localStorage`.
- Express 5 backend exposing `GET /api/status` and rate-limited `POST /api/run` (`20` req/min, `10s` timeout) via `CodeRunner` (Codapi + Wandbox fallback, plus optional Judge0) for **C++, Python, Java, JavaScript, and C**.
- Sandboxed (`sandbox="allow-scripts"`) HTML preview inlining linked project `.css` and `.js` files.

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
