import { Link } from "react-router-dom";
import {
  Activity,
  TriangleAlert,
  UserRoundMinus,
  CircleCheckBig,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  useData,
  levels,
  states,
  type Stats,
  type Person,
  type Row,
} from "./api";
import { List, Pending } from "./Workspace";
import "./dashboard.css";
export function Dashboard({ analytics = false }: { analytics?: boolean }) {
  const request = useData<Stats>("/analytics");
  if (!request.result) return <Pending {...request} />;
  const data = request.result.data;
  const cards = [
    ["Active incidents", data.active, "active=true", Activity],
    ["Critical", data.critical, "active=true&severity=Critical", TriangleAlert],
    [
      "Unassigned",
      data.unassigned,
      "active=true&assigneeId=unassigned",
      UserRoundMinus,
    ],
    ["Resolved", data.resolved, "status=Resolved", CircleCheckBig],
  ] as const;
  const total = data.active + data.resolved;
  return (
    <div className="stack dashboard">
      <div>
        <h1>{analytics ? "Analytics" : "Overview"}</h1>
        <p className="muted">
          {analytics
            ? "Incident volume and response activity across the team."
            : "Current workload and recent incident activity."}
        </p>
      </div>
      <div className="metrics">
        {cards.map(([label, n, url, Icon], i) => (
          <Link
            className={"panel metric tone" + i}
            key={label}
            to={"/incidents?" + url}
          >
            <div className="row between">
              {label}
              <Icon />
            </div>
            <strong>{n}</strong>
            <small>
              {
                [
                  "All unresolved",
                  "Active incidents",
                  "Active incidents",
                  "Current total",
                ][i]
              }
            </small>
          </Link>
        ))}
      </div>
      {!total ? (
        <p className="panel">
          No incidents yet. Report your first incident to start tracking
          activity.
        </p>
      ) : (
        <div className="charts">
          <section className="panel">
            <h2>Incident activity</h2>
            <small>Last 14 days · UTC</small>
            <div className="row legend">
              <i />
              Created
              <i />
              Resolution events
            </div>
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart
                data={data.days}
                margin={{ top: 6, right: 12, bottom: 0, left: -28 }}
              >
                <defs>
                  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#3264ee" stopOpacity=".2" />
                    <stop offset="100%" stopColor="#3264ee" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e3e9f3"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => v.slice(5)}
                  minTickGap={20}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="created"
                  fill="url(#fade)"
                  stroke="#2856d9"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Resolution events"
                  fill="none"
                  stroke="#08866c"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </section>
          <section className="panel stack">
            <div>
              <h2>Severity breakdown</h2>
              <small>All {total} incidents</small>
            </div>
            {levels.map((s, i) => (
              <div key={s}>
                <div className="row between">
                  {s}
                  <strong>{data.severity[s]}</strong>
                </div>
                <div className="track">
                  <div
                    style={{
                      background: ["#df3957", "#ee812c", "#e4b51e", "#4181de"][
                        i
                      ],
                      width: (data.severity[s] / total) * 100 + "%",
                    }}
                  />
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
      {analytics ? (
        <>
          <section className="panel">
            <h2>Current status</h2>
            <div className="row flex-wrap">
              {states.map((s) => (
                <Link className="control" key={s} to={"/incidents?status=" + s}>
                  {s} · {data.status[s]}
                </Link>
              ))}
            </div>
          </section>
          <section className="panel records">
            <h2 className="p-5">Daily totals</h2>
            <p>
              Each resolution counts, including repeat resolutions after
              reopening.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Date (UTC)</th>
                  <th>Created</th>
                  <th>Resolution events</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.date}>
                    <td>{d.date}</td>
                    <td>Created · {d.created}</td>
                    <td>Resolved · {d.resolved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <Recent />
      )}
    </div>
  );
}
function Recent() {
  const rows = useData<Row[]>("/incidents?active=true&pageSize=5");
  const team = useData<Person[]>("/users");
  if (!rows.result) return <Pending {...rows} />;
  if (!team.result) return <Pending {...team} />;
  return (
    <List
      title="Recent active incidents"
      rows={rows.result.data}
      team={team.result.data}
      all
    />
  );
}
