import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const fetchProjects = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/projects');
      if (Array.isArray(data)) {
        setOwned(data);
        setShared([]);
      } else {
        setOwned(data.owned || []);
        setShared(data.shared || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const project = await api('/projects', {
        method: 'POST',
        body: { title: title.trim() || 'Untitled' },
      });
      navigate(`/project/${project._id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRename = async (project) => {
    const nextTitle = prompt('Project title', project.title)?.trim();
    if (!nextTitle || nextTitle === project.title) return;
    try {
      const updated = await api(`/projects/${project._id}`, {
        method: 'PATCH',
        body: { title: nextTitle },
      });
      setOwned((prev) => prev.map((p) => (p._id === project._id ? updated : p)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (project) => {
    if (!confirm(`Delete project "${project.title}"?`)) return;
    try {
      await api(`/projects/${project._id}`, { method: 'DELETE' });
      setOwned((prev) => prev.filter((p) => p._id !== project._id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-6 py-3">
        <div className="flex items-center gap-3">
          <span className="text-base font-semibold text-white">Codesk</span>
          <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">Dashboard</span>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <Link to="/scratch" className="text-zinc-400 hover:text-white">
            Local Scratchpad
          </Link>
          <span className="text-zinc-300">Hi, {user?.name}</span>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        <form onSubmit={handleCreate} className="mb-6 flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New project name (e.g. Two Sum Practice)"
            className="flex-1 rounded border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            + New Project
          </button>
        </form>

        {error && (
          <div className="mb-4 rounded border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-zinc-500">Loading projects...</p>
        ) : (
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                My Projects
              </h2>
              {owned.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
                  No saved projects yet. Create one above!
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {owned.map((p) => (
                    <div
                      key={p._id}
                      className="flex flex-col justify-between rounded-lg border border-zinc-800 bg-zinc-900 p-4"
                    >
                      <div>
                        <h3 className="truncate font-medium text-white">{p.title}</h3>
                        <p className="mt-1 text-xs text-zinc-500">
                          Updated {new Date(p.updatedAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-2 text-xs">
                        <Link
                          to={`/project/${p._id}`}
                          className="rounded bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRename(p)}
                          className="rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="ml-auto rounded px-2.5 py-1 text-rose-400 hover:bg-rose-500/15"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {shared.length > 0 && (
              <section>
                <h2 className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                  Shared With Me (Async Access)
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {shared.map((p) => (
                    <div
                      key={p._id}
                      className="flex flex-col justify-between rounded-lg border border-zinc-800 bg-zinc-900 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate font-medium text-white">{p.title}</h3>
                          <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-emerald-300">
                            {p.myRole}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">
                          Owner: {p.ownerName} · Updated {new Date(p.updatedAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-2 text-xs">
                        <Link
                          to={`/project/${p._id}`}
                          className="rounded bg-blue-600 px-3 py-1 font-medium text-white hover:bg-blue-500"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
