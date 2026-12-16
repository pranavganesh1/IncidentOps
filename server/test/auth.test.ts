import "./setup";
import app from "../src/app";
import request from "supertest";
import { it, expect } from "vitest";
const user = {
  name: "Alex",
  email: "test@example.com",
  password: "summer-test-2026",
};
it("protects session and role boundaries", async () => {
  const a = request.agent(app);
  await a.get("/api/auth/me").expect(401);
  await a
    .post("/api/auth/register")
    .send({ ...user, role: "admin" })
    .expect(400);
  const res = await a.post("/api/auth/register").send(user).expect(201);
  expect(res.body.data.role).toBe("member");
  expect(res.text).not.toContain("password");
  await a.post("/api/auth/register").send(user).expect(409);
  await a.get("/api/auth/me").expect(200);
  await a.post("/api/auth/logout").expect(204);
  await a.get("/api/users").expect(401);
  await a
    .post("/api/auth/login")
    .send({ ...user, name: undefined, password: "another-password" })
    .expect(401);
  await a
    .post("/api/auth/login")
    .send({ ...user, name: undefined })
    .expect(200);
  await a
    .post("/api/auth/logout")
    .set("Origin", "https://invalid.example")
    .expect(403);
});
