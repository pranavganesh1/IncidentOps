import React, { useState, useRef } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";
import {
  api,
  useData,
  report,
  levels,
  states,
  type Person,
  type User,
  type Row,
  type Detail,
} from "./api";
import { Button } from "./Button";
import "./queue.css";
export function Pending({
  error,
  retry,
}: {
  error?: string;
  retry: () => void;
}) {
  return (
    <div className="panel stack" role="status">
      {error || "Loading…"}
      {error && <button onClick={retry}>Retry</button>}
    </div>
  );
}
export function Workspace({
  user,
  create = false,
}: {
  user: User;
  create?: boolean;
}) {
  const people = useData<Person[]>("/users");
  const { id } = useParams();
  if (!people.result) return <Pending {...people} />;
  const team = people.result.data;
  return create ? (
    <Editor team={team} />
  ) : id ? (
    <RecordView key={id} id={id} user={user} team={team} />
  ) : (
    <Queue team={team} />
  );
}
const name = (team: Person[], id?: string | null) =>
  id ? team.find((p) => p.id === id)?.name || "Team member" : "Unassigned";
function Queue({ team }: { team: Person[] }) {
  const [p, set] = useSearchParams();
  const list = useData<Row[]>("/incidents?" + p);
  function filter(k: string, v: string) {
    const next = new URLSearchParams(p);
    if (k !== "page") next.delete("page");
    if (k === "status") next.delete("active");
    if (k === "active") next.delete("status");
    v ? next.set(k, v) : next.delete(k);
    set(next);
  }
  const meta = list.result?.meta;
  return (
    <div className="stack">
      <h1>Incidents</h1>
      <section className="panel filters">
        <label>
          Search
          <input
            type="search"
            placeholder="Search incidents"
            value={p.get("q") || ""}
            maxLength={100}
            onChange={(e) => filter("q", e.target.value)}
          />
        </label>
        <label>
          Severity
          <select
            value={p.get("severity") || ""}
            onChange={(e) => filter("severity", e.target.value)}
          >
            <option value="">All severities</option>
            {levels.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={
              p.get("status") ||
              (p.get("active") === "false"
                ? "Resolved"
                : p.has("active")
                  ? "active"
                  : "")
            }
            onChange={(e) =>
              e.target.value === "active"
                ? filter("active", "true")
                : filter("status", e.target.value)
            }
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Owner
          <select
            value={p.get("assigneeId") || ""}
            onChange={(e) => filter("assigneeId", e.target.value)}
          >
            <option value="">Anyone</option>
            <option value="unassigned">Unassigned</option>
            {options(team)}
          </select>
        </label>
        <label>
          Sort
          <select
            value={p.get("sort") || "updatedAt"}
            onChange={(e) => filter("sort", e.target.value)}
          >
            <option value="updatedAt">Updated</option>
            <option value="createdAt">Created</option>
            <option value="severity">Severity</option>
          </select>
        </label>
        <button
          onClick={() =>
            filter("order", p.get("order") === "asc" ? "desc" : "asc")
          }
        >
          {p.get("order") === "asc" ? "Ascending" : "Descending"}
        </button>
        <button onClick={() => set({})}>Reset</button>
      </section>
      {list.result && meta ? (
        <>
          <List
            rows={list.result.data}
            team={team}
            title={meta.total + " incidents"}
          />
          <div className="row">
            <button
              disabled={meta.page <= 1}
              onClick={() => filter("page", String(meta.page - 1))}
            >
              Previous
            </button>
            Page {meta.page} of {meta.totalPages || 1}
            <button
              disabled={meta.page >= meta.totalPages}
              onClick={() => filter("page", String(meta.page + 1))}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <Pending {...list} />
      )}
    </div>
  );
}
function age(date: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(date)) / 60000),
  );
  return minutes < 1
    ? "Just now"
    : minutes < 60
      ? minutes + "m ago"
      : minutes < 1440
        ? Math.floor(minutes / 60) + "h ago"
        : Math.floor(minutes / 1440) + "d ago";
}
export function List({
  rows,
  team,
  title,
  all,
}: {
  rows: Row[];
  team: Person[];
  title: string;
  all?: boolean;
}) {
  const loc = useLocation();
  return (
    <section className="panel records">
      <div className="row between">
        <h2>{title}</h2>
        {all && <Link to="/incidents?active=true">View all →</Link>}
      </div>
      {!rows.length ? (
        <p role="status">No matching incidents.</p>
      ) : (
        <table>
          <thead>
            <tr>
              {["Incident", "Severity", "Status", "Owner", "Updated"].map(
                (s) => (
                  <th key={s}>{s}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <td>
                  <Link
                    state={{ back: loc.pathname + loc.search }}
                    to={"/incidents/" + v.id}
                  >
                    {v.title}
                  </Link>
                </td>
                <td>
                  <span className={"badge " + v.severity}>{v.severity}</span>
                </td>
                <td>
                  <span className={"state " + v.status}>{v.status}</span>
                </td>
                <td>
                  <div className="row">
                    {v.assigneeId && (
                      <b className="avatar">
                        {name(team, v.assigneeId)
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)}
                      </b>
                    )}
                    {name(team, v.assigneeId)}
                  </div>
                </td>
                <td>
                  <div className="row between">
                    {age(v.updatedAt)}
                    <ChevronRight />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
function options(team: Person[]) {
  return team.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
}
function RecordView({
  id,
  user,
  team,
}: {
  id: string;
  user: User;
  team: Person[];
}) {
  const record = useData<Detail>("/incidents/" + id);
  const loc = useLocation();
  const row = record.result?.data;
  const actor = (s: string) => s.replace(/[a-f0-9]{24}/g, (x) => name(team, x));
  return (
    <div className="stack">
      <Link className="row" to={loc.state?.back || "/incidents"}>
        <ArrowLeft />
        Back to list
      </Link>
      {!row ? (
        <Pending {...record} />
      ) : (
        <>
          <h1>{row.title}</h1>
          <div className="split">
            <div className="stack">
              <section className="panel stack">
                <div className="row">
                  <span className={"badge " + row.severity}>
                    {row.severity}
                  </span>
                  <b>{row.status}</b>
                </div>
                <p>{row.description}</p>
                <small>
                  Reported by {name(team, row.reporterId)} ·{" "}
                  {new Date(row.createdAt).toLocaleString()}
                  <br />
                  Owner · {name(team, row.assigneeId)} · Updated{" "}
                  {age(row.updatedAt)}
                </small>
              </section>
              <section className="panel stack">
                <h2>Timeline</h2>
                {row.events.map((ev, i) => (
                  <article key={i}>
                    <strong>{name(team, ev.actorId)}</strong> · {ev.kind}
                    <br />
                    <small>{new Date(ev.at).toLocaleString()}</small>
                    {ev.changes.map((c) => (
                      <p key={c}>{actor(c)}</p>
                    ))}
                    <p>{ev.text}</p>
                  </article>
                ))}
              </section>
            </div>
            {record.error && <Pending {...record} />}
            <Editor
              row={row}
              team={team}
              admin={user.role === "admin"}
              refresh={record.retry}
            />
          </div>
        </>
      )}
    </div>
  );
}
function Editor({
  row,
  team,
  admin,
  refresh,
}: {
  row?: Detail;
  team: Person[];
  admin?: boolean;
  refresh?: () => void;
}) {
  const go = useNavigate(),
    dialog = useRef<HTMLDialogElement>(null);
  const [msg, set] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [draft, save] = useState<Record<string, string>>({});
  const url = "/incidents" + (row ? "/" + row.id : "");
  const baseVersion = useRef<number | undefined>(undefined);
  const field = (key: string, initial = "") => ({
    value: draft[key] ?? initial,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => {
      if (key !== "comment") baseVersion.current ??= row?.version;
      save({ ...draft, [key]: e.target.value });
    },
  });
  const status = field("status", row?.status);
  async function submit(action: string) {
    wait(true);
    set("");
    warn("");
    try {
      if (action === "delete" && row) {
        await api(url, "DELETE", undefined, {
          "If-Match": String(row.version),
        });
        go("/incidents");
        return;
      }
      if (action === "comment") {
        await api(url + "/comments", "POST", { text: draft.comment });
        save(({ comment, ...rest }) => rest);
        set("Comment posted");
      } else {
        const parsed = report.safeParse({
          title: draft.title ?? row?.title,
          description: draft.description ?? row?.description,
          severity: draft.severity ?? row?.severity ?? "Medium",
          assigneeId: (draft.assigneeId ?? row?.assigneeId) || null,
        });
        if (!parsed.success)
          return warn(
            parsed.error.issues[0].path.join(" ") +
              " • " +
              parsed.error.issues[0].message,
          );
        if (!row)
          return go(
            "/incidents/" + (await api<Row>(url, "POST", parsed.data)).data.id,
          );
        const update = {
          ...parsed.data,
          version: baseVersion.current ?? row.version,
          ...(status.value !== row.status
            ? {
                status: status.value,
                resolutionNote:
                  status.value === "Resolved" ? draft.note : undefined,
              }
            : {}),
        };
        await api(url, "PATCH", update);
        baseVersion.current = undefined;
        save(draft.comment ? { comment: draft.comment } : {});
        set("Changes saved");
      }
      refresh?.();
    } catch (e) {
      dialog.current?.close();
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className={"stack " + (!row ? "new" : "")}>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit("save");
        }}
      >
        {row ? <h2>Response</h2> : <h1>Report incident</h1>}
        <label>
          Title
          <input required maxLength={160} {...field("title", row?.title)} />
        </label>
        <label>
          Description
          <textarea
            required
            maxLength={5000}
            {...field("description", row?.description)}
          />
        </label>
        <label>
          Severity
          <select {...field("severity", row?.severity || "Medium")}>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Owner
          <select {...field("assigneeId", row?.assigneeId || "")}>
            <option value="">Unassigned</option>
            {options(team)}
          </select>
        </label>
        {row && (
          <label>
            Status
            <select {...status}>
              {states
                .filter(
                  (s) =>
                    row.status !== "Resolved" ||
                    ["Resolved", "Open"].includes(s),
                )
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
        )}
        {status.value === "Resolved" && row?.status !== "Resolved" && (
          <label>
            Resolution note
            <textarea required maxLength={1000} {...field("note")} />
          </label>
        )}
        <Button disabled={busy}>
          {busy ? "Working…" : row ? "Save changes" : "Create incident"}
        </Button>
      </form>
      {msg && <p role="status">{msg}</p>}
      {error && (
        <div role="alert">
          {error}
          {refresh && (
            <button
              onClick={() => {
                baseVersion.current = undefined;
                refresh();
                warn("");
                set("Review your draft against the latest record.");
              }}
            >
              Reload and keep draft
            </button>
          )}
        </div>
      )}
      {row && (
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit("comment");
          }}
        >
          <label>
            Comment
            <textarea required maxLength={2000} {...field("comment")} />
          </label>
          <button disabled={busy}>Post comment</button>
        </form>
      )}
      {admin && (
        <>
          <button
            className="danger"
            onClick={() => dialog.current?.showModal()}
          >
            Delete incident
          </button>
          <dialog className="panel" ref={dialog}>
            <h2>Delete “{row?.title}” and its timeline?</h2>
            <div className="row">
              <button onClick={() => dialog.current?.close()}>Cancel</button>
              <button
                disabled={busy}
                className="danger"
                onClick={() => submit("delete")}
              >
                Confirm deletion
              </button>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
