import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { connect, User, Incident } from "./db";
import { levels, states, password } from "../../shared/src/contracts";
import m from "mongoose";
config({ path: "server/.env", quiet: true });
const uri = process.env.MONGODB_URI;
if (
  uri !== "mongodb://127.0.0.1:27017/incidentops_demo" ||
  process.env.NODE_ENV === "production"
)
  throw Error("Local demo only");
const pass = password.parse(process.env.DEMO_PASSWORD);
const key = (i: number) => "de000000000000000000" + String(i).padStart(4, "0");
try {
  await connect(uri);
  const hash = await bcrypt.hash(pass, 12);
  const names = ["Maya Chen", "Liam Patel", "Alex Rivera", "Nora Singh"];
  for (const [i, name] of names.entries()) {
    const email = name.split(" ")[0].toLowerCase() + "@example.test";
    const existing = await User.findById(key(i));
    if (existing) {
      if (existing.email !== email) throw Error("Fixture collision");
      continue;
    }
    await User.create({
      _id: key(i),
      name,
      email,
      passwordHash: hash,
      role: i ? "member" : "admin",
    });
  }
  const titles = [
    "Elevated latency on checkout API",
    "Webhook deliveries delayed",
    "Authentication failures in EU West",
    "Search index falling behind",
    "Container restarts on worker pool",
    "Payment retries above threshold",
    "Stale inventory in edge cache",
    "Notification queue backlog",
    "High memory usage on Redis",
    "Intermittent DNS lookup failures",
    "Database replica lag",
    "Missing logs from ingestion pipeline",
    "File uploads timing out",
    "Delayed subscription renewals",
    "Unexpected gateway errors",
    "Slow dashboard queries",
    "Email delivery degradation",
    "TLS handshake errors",
    "Billing export jobs stalled",
    "Cache eviction spike",
    "Mobile sync failures",
    "Dropped metrics from collectors",
    "Slow account provisioning",
    "API quota alerts delayed",
    "Connection pool exhaustion",
    "Report generation unavailable",
    "Health checks flapping",
    "Increased error rate on orders",
  ];
  for (const [i, title] of titles.entries()) {
    const _id = key(i + 100);
    if (await Incident.exists({ _id })) continue;
    const status = states[i % 5],
      severity = levels[i % 4],
      actorId = key(i % 4);
    const at = new Date(Date.now() - (i * i * 36 + 8) * 60000),
      createdAt = new Date(+at - 3600000);
    const events: {
      actorId: string;
      kind: string;
      at: Date;
      text?: string;
      changes: string[];
    }[] = [
      { actorId, kind: "created", at: createdAt, changes: [String(severity)] },
      {
        actorId,
        kind: "comment",
        at: new Date(+at - 1200000),
        text: "Checked service health and compared recent deployment metrics.",
        changes: [],
      },
    ];
    if (status !== "Open")
      events.push({
        actorId,
        kind: "status",
        at,
        text:
          status === "Resolved"
            ? "Rolled back and confirmed recovery."
            : "Response in progress",
        changes: ["status: Open → " + status],
      });
    await new Incident({
      _id,
      title,
      description:
        title +
        ". Customers may experience delays or intermittent errors. Review recent releases and upstream dependencies.",
      reporterId: actorId,
      assigneeId: i % 3 ? key((i + 1) % 4) : null,
      severity,
      status,
      createdAt,
      updatedAt: at,
      resolvedAt: status === "Resolved" ? at : null,
      events,
    }).save({ timestamps: false });
  }
  console.log(
    "Demo users",
    await User.countDocuments(),
    "incidents",
    await Incident.countDocuments(),
  );
} finally {
  await m.disconnect();
}
