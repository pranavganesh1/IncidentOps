import { it, expect } from "vitest";
import { register, query } from "./contracts";
it("protects roles and bcrypt boundaries", () => {
  const user = {
    name: "Jo",
    email: "JO@example.com",
    password: "a".repeat(72),
  };
  expect(register.parse(user).email).toBe("jo@example.com");
  for (const extra of [
    { role: "admin" },
    { password: "🙂".repeat(19) },
    { password: "short" },
  ])
    expect(register.safeParse({ ...user, ...extra }).success).toBe(false);
});
it("rejects conflicting filters and unbounded pages", () => {
  for (const f of [
    { active: "true", status: "Resolved" },
    { pageSize: "101" },
    { sort: "password" },
  ])
    expect(query.safeParse(f).success).toBe(false);
});
