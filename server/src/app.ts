import { reporting } from "./reporting";
import { incidents } from "./incidents";
import express from "express";
import cookie from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import m from "mongoose";
import { env } from "./env";
import { User } from "./db";
import { errors, fail } from "./errors";
import { id, login, register } from "../../shared/src/contracts";
const app = express();
app.disable("x-powered-by");
const api = express.Router();
app.use("/api", api);
api.get("/health", (_, r) => {
  if (m.connection.readyState !== 1) fail(503, "Database unavailable");
  r.json({ data: "ready" });
});
api.use(
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD"].includes(req.method)) {
      if (req.headers.origin && req.headers.origin !== env.APP_ORIGIN)
        fail(403, "Origin denied");
      if (
        (Number(req.headers["content-length"]) ||
          req.headers["transfer-encoding"]) &&
        !req.is("application/json")
      )
        fail(400, "JSON required");
    }
    next();
  },
  cookie(),
  express.json({ limit: "32kb" }),
);
const options = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  path: "/",
};
api.post("/auth/logout", (_, r) => {
  r.clearCookie("session", options).sendStatus(204);
});
const profile = (u: {
  id?: unknown;
  name: string;
  email: string;
  role: string;
}) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
api.post(
  ["/auth/register", "/auth/login"],
  rateLimit({
    limit: 25,
    windowMs: 600000,
    handler: () => fail(429, "Try again later"),
  }),
  async (req, r) => {
    const create = req.path.toLowerCase().split("/")[2] === "register";
    const { email, password } = login.parse(
      create
        ? { email: req.body?.email, password: req.body?.password }
        : req.body,
    );
    const user = create
      ? await User.create({
          email,
          name: register.parse(req.body).name,
          passwordHash: await bcrypt.hash(password, 12),
        })
      : await User.findOne({ email }).select("+passwordHash");
    if (
      !user ||
      (!create && !(await bcrypt.compare(password, user.passwordHash)))
    )
      return fail(401, "Invalid credentials");
    r.cookie(
      "session",
      jwt.sign({ sub: user.id }, env.JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: 3600,
      }),
      { ...options, maxAge: 3600000 },
    )
      .status(create ? 201 : 200)
      .json({ data: profile(user) });
  },
);
api.use(async (req, r, next) => {
  let subject;
  try {
    subject = id.parse(
      jwt.verify(req.cookies.session, env.JWT_SECRET, { algorithms: ["HS256"] })
        .sub,
    );
  } catch {
    return fail(401, "Sign in required");
  }
  const u = await User.findById(subject);
  if (!u) return fail(401, "Sign in required");
  r.locals.user = profile(u);
  next();
});
api.get("/auth/me", (_, r) => {
  r.json({ data: r.locals.user });
});
api.get("/users", async (_, r) => {
  r.json({
    data: (await User.find().select("name")).map((u) => ({
      id: u.id,
      name: u.name,
    })),
  });
});
api.use(reporting);
api.use("/incidents", incidents);
api.use(() => fail(404, "Not found"));
app.use(errors);
app.use(express.static("client/dist"));
app.get("/{*path}", (_, r) =>
  r.sendFile("client/dist/index.html", { root: process.cwd() }),
);
export default app;
