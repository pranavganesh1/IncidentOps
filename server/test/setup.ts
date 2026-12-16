import { randomUUID, randomBytes } from "node:crypto";
import m from "mongoose";
import { beforeAll, afterAll, it, expect } from "vitest";
import { connect, User } from "../src/db";
const name = "incidentops_test_" + randomUUID().replaceAll("-", "");
const uri = "mongodb://127.0.0.1:27017/" + name;
Object.assign(process.env, {
  MONGODB_URI: uri,
  JWT_SECRET: randomBytes(32).toString("hex"),
  APP_ORIGIN: "http://localhost:5173",
});
beforeAll(() => connect(uri));
afterAll(async () => {
  if (m.connection.name === name) await m.connection.dropDatabase();
  await m.disconnect();
});
it("persists normalized unique email and excludes hashes", async () => {
  const u = { name: "Jo", email: "Jo@example.net", passwordHash: "test" };
  await User.create(u);
  await expect(
    User.create({ ...u, email: u.email.toLowerCase() }),
  ).rejects.toMatchObject({ code: 11000 });
  expect(await User.findOne().lean()).not.toHaveProperty("passwordHash");
});
