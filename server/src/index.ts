import app from "./app";
import { connect } from "./db";
import { env } from "./env";
import m from "mongoose";
try {
  await connect(env.MONGODB_URI);
  const server = app.listen(env.PORT, "127.0.0.1", () =>
    console.log("Ready on", env.PORT),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => server.close(() => void m.disconnect()));
} catch {
  console.error("Database connection failed");
  await m.disconnect();
  process.exitCode = 1;
}
