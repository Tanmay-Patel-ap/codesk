# Codesk

A lightweight, collaborative online code editor built with React, Monaco Editor, Express, and MongoDB.

## Current Stage (`v0.4`)

- User accounts and cloud project saving with MongoDB (`/login`, `/dashboard`, `/project/:id` with autosave) plus an offline `/scratch` mode.
- VS Code-style file Explorer with folders, tabs, right-click menu, and drag-and-drop.
- Run **C++, Python, Java, JavaScript, and C** with `stdin` input and live output.
- Live sandboxed HTML/CSS/JS preview for `.html` files.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, `@monaco-editor/react`, `react-router-dom`
- **Backend:** Node.js (ES Modules), Express 5, Mongoose (MongoDB Atlas), `bcryptjs`, `jsonwebtoken`, `cors`, `express-rate-limit`, `dotenv`, `nodemon`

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
