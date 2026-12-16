import React, { useState, useEffect } from "react";
import { Routes, Route, Link, NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  PanelsTopLeft,
  ListFilter,
  ChartNoAxesCombined,
  Plus,
  Menu,
  LogOut,
} from "lucide-react";
import { api, login, register, type User } from "./api";
const Dashboard = React.lazy(() =>
  import("./Dashboard").then((m) => ({ default: m.Dashboard })),
);
import { Workspace } from "./Workspace";
import { Button } from "./Button";
const logo = (
  <div className="logo">
    <Activity />
    IncidentOps
  </div>
);
function Auth({ done, notice }: { done: (u: User) => void; notice: string }) {
  const [join, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, set] = useState("");
  return (
    <main className="auth">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = (join ? register : login).safeParse(
            Object.fromEntries(new FormData(e.currentTarget)),
          );
          if (!parsed.success)
            return set(
              parsed.error.issues[0].path.join(" ") +
                " • " +
                parsed.error.issues[0].message,
            );
          wait(true);
          set("");
          try {
            done(
              (
                await api<User>(
                  join ? "/auth/register" : "/auth/login",
                  "POST",
                  parsed.data,
                )
              ).data,
            );
          } catch (e) {
            set((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        {logo}
        <h1>{join ? "Create account" : "Welcome back"}</h1>
        {notice && <p>{notice}</p>}
        {join && (
          <label>
            Name
            <input name="name" required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete={join ? "new-password" : "current-password"}
          />
        </label>
        {join && <small>Use at least 10 characters and up to 72 bytes.</small>}
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>
          {busy ? "Please wait…" : join ? "Register" : "Sign in"}
        </Button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            toggle(!join);
            set("");
          }}
        >
          {join ? "Back to sign in" : "Create account"}
        </button>
      </form>
    </main>
  );
}
export default function App() {
  const [user, set] = useState<User | null>(),
    [notice, say] = useState(""),
    [open, show] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    if (user) document.querySelector("main")?.focus();
  }, [loc.pathname, user]);
  useEffect(() => {
    show(false);
  }, [loc]);
  useEffect(() => {
    const expire = () => {
      say("Session expired. Sign in to continue.");
      set(null);
    };
    window.addEventListener("expired", expire);
    api<User>("/auth/me")
      .then((r) => set(r.data))
      .catch((e) => {
        if (e.status !== 401) say("Unable to restore session. Try again.");
        set(null);
      });
    return () => window.removeEventListener("expired", expire);
  }, []);
  if (user === undefined) return <main role="status">Loading…</main>;
  if (!user) return <Auth notice={notice} done={set} />;
  return (
    <>
      <header>
        <div className="bar">
          <button
            className="mobile"
            aria-label="Navigation"
            aria-expanded={open}
            onClick={() => show(!open)}
          >
            <Menu />
          </button>
          {logo}
          <nav className={open ? "open" : ""}>
            <NavLink to="/">
              <PanelsTopLeft />
              Overview
            </NavLink>
            <NavLink to="/incidents">
              <ListFilter />
              Incidents
            </NavLink>
            <NavLink to="/analytics">
              <ChartNoAxesCombined />
              Analytics
            </NavLink>
          </nav>
          <Button asChild>
            <Link to="/report">
              <Plus />
              Report<span> incident</span>
            </Link>
          </Button>
          <details>
            <summary aria-label="Account">
              {user.name.slice(0, 2).toUpperCase()}
            </summary>
            <section className="panel stack">
              {user.name}
              <small>{user.role}</small>
              <button
                onClick={async () => {
                  try {
                    await api("/auth/logout", "POST");
                    say("");
                    set(null);
                  } catch {
                    alert("Sign out failed");
                  }
                }}
              >
                <LogOut />
                Sign out
              </button>
            </section>
          </details>
        </div>
      </header>
      <main tabIndex={-1}>
        <React.Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
            <Route path="/incidents" element={<Workspace user={user} />} />
            <Route path="/incidents/:id" element={<Workspace user={user} />} />
            <Route path="/report" element={<Workspace user={user} create />} />
            <Route path="/analytics" element={<Dashboard analytics />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </React.Suspense>
      </main>
    </>
  );
}
