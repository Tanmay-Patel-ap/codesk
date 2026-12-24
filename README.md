# Codesk

A lightweight, collaborative online code editor built with React, Monaco Editor, Express, Socket.IO, and MongoDB.

## Current Stage (`v0.5`)

- User accounts, MongoDB saving, and async **"Shared With Me"** access (`/login`, `/dashboard`, `/project/:id`, `/s/:shareId`, plus offline `/scratch`).
- Real-time per-file collaboration, active-file presence, and 4-tier access (`owner`, `admin`, `edit`, `view`) via email invites or share links.
- Per-file change history with role-based restore, plus issue comments showing name + role (`Approve`, `Apply`, `Decline`, `Remove`).
- VS Code-style Explorer (folders, tabs, right-click menu, drag-and-drop) and local test mode for viewers.
- Run **C++, Python, Java, JavaScript, and C** with `stdin`, plus live sandboxed HTML/CSS/JS preview.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, `@monaco-editor/react`, `react-router-dom`, `socket.io-client`
- **Backend:** Node.js (ES Modules), Express 5, Socket.IO, Mongoose (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `cors`, `express-rate-limit`, `dotenv`, `nodemon`

---

## Local Setup (Windows)

### Option 1: Quick Scripts (`build.bat` / `run.bat`)
1. Add your `MONGO_URI` and `JWT_SECRET` to `server/.env` (see below).
2. Run `build.bat` to install `server/` and `client/` dependencies and build the frontend bundle.
3. Run `run.bat` to start the Express server (`http://localhost:3001`), start the Vite dev server (`http://localhost:5173`), and open the app in your browser.

### Option 2: Manual Commands
1. Create `server/.env`:
   ```env
   PORT=3001
   CLIENT_URL=http://localhost:5173
   JWT_SECRET=your_random_secret
   MONGO_URI=your_mongodb_connection_string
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
