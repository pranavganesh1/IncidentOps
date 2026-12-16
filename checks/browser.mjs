import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
config({ path: "server/.env", quiet: true });
assert.equal(
  process.env.MONGODB_URI,
  "mongodb://127.0.0.1:27017/incidentops_demo",
);
const dev = process.argv.includes("--dev");
const base = dev ? "http://localhost:5173" : "http://127.0.0.1:3199";
const children = [];
function launch(...args) {
  const child = spawn(process.execPath, args, {
    stdio: "inherit",
    env: { ...process.env, APP_ORIGIN: base, PORT: dev ? "3100" : "3199" },
  });
  children.push(child);
}
let browser;
try {
  if (dev) {
    launch("--import", "tsx", "server/src/index.ts");
    launch("node_modules/vite/bin/vite.js", "client", "--strictPort");
  } else launch("dist/index.js");
  for (let i = 0; i < 60; i++) {
    if (children.some((c) => c.exitCode !== null))
      throw Error("Startup failed");
    if (
      await fetch(base + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  async function page() {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto(base);
    return p;
  }
  const btn = (p, name) => p.getByRole("button", { name, exact: true });
  async function login(p, email) {
    await p.getByLabel("Email").fill(email);
    await p.getByLabel("Password").fill(process.env.DEMO_PASSWORD);
    await btn(p, "Sign in").click();
    await p.getByText("Recent active incidents").waitFor();
  }
  const a = await page();
  await login(a, "maya@example.test");
  const heading = (p, name) =>
    p.getByRole("heading", { name, exact: true }).waitFor();
  if (process.argv.includes("--capture") || process.argv.includes("--layout")) {
    const capture = process.argv.includes("--capture");
    if (capture) await mkdir("docs/screenshots", { recursive: true });
    async function check(name) {
      await a.mouse.move(1, 1);
      await a
        .locator(".recharts-tooltip-wrapper")
        .first()
        .waitFor({ state: "hidden" });
      await a.evaluate(() => document.fonts.ready);
      assert(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + " overflow",
      );
      if (capture)
        await a.screenshot({
          path: "docs/screenshots/" + name + ".png",
          fullPage: name !== "queue",
        });
      console.log(name, "ok");
    }
    await check("overview");
    await a.getByRole("link", { name: "Incidents", exact: true }).click();
    await a.getByText("Elevated latency on checkout API").waitFor();
    await check("queue");
    await a.getByText("Elevated latency on checkout API").click();
    await heading(a, "Timeline");
    await check("detail");
    for (const width of [768, 360]) {
      await a.setViewportSize({ width, height: 800 });
      await check("detail-" + width);
      await btn(a, "Navigation").focus();
      await a.keyboard.press("Enter");
      await a.keyboard.press("Tab");
      await a.keyboard.press("Enter");
      await heading(a, "Overview");
      await a.getByText("Recent active incidents").waitFor();
      await check("mobile-" + width);
      await a.getByText("View all →").click();
      await a.getByLabel("Search").fill("checkout");
      await a.waitForURL(/q=checkout/);
      await a.getByLabel("Search").press("Tab");
      assert(
        await a
          .getByRole("combobox", { name: "Severity", exact: true })
          .evaluate((el) => document.activeElement === el),
      );
      await a.getByText("Elevated latency on checkout API").waitFor();
      await check("queue-" + width);
      await a.getByText("Elevated latency on checkout API").click();
      await heading(a, "Timeline");
    }
  } else {
    const p = await page();
    await btn(p, "Create account").click();
    await p.getByLabel("Name").fill("Demo Responder");
    await p.getByLabel("Email").fill(randomUUID() + "@example.test");
    await p.getByLabel("Password").fill(randomUUID());
    await btn(p, "Register").click();
    await heading(p, "Overview");
    await p.reload();
    await p.getByRole("link", { name: /Report/ }).click();
    const title = "Synthetic response " + randomUUID().slice(0, 8);
    await p.getByLabel("Title").fill(title);
    await p.getByLabel("Description").fill("Workflow check");
    await p.getByLabel("Severity").selectOption("Critical");
    await p.getByLabel("Owner").selectOption({ label: "Maya Chen" });
    await btn(p, "Create incident").click();
    await heading(p, title);
    assert.equal(await btn(p, "Delete incident").count(), 0);
    await a.goto(p.url());
    await heading(a, title);
    await a.getByLabel("Description").fill("Concurrent draft");
    await p.getByLabel("Comment").fill("Testing timeline");
    await btn(p, "Post comment").click();
    await p.getByText("Comment posted").waitFor();
    await btn(a, "Save changes").click();
    await btn(a, "Reload and keep draft").click();
    await a.getByText("Testing timeline").waitFor();
    assert.equal(
      await a.getByLabel("Description").inputValue(),
      "Concurrent draft",
    );
    await p.getByLabel("Status").selectOption("Resolved");
    await p.getByLabel("Resolution note").fill("Recovered");
    await btn(p, "Save changes").click();
    await p.getByText("Changes saved").waitFor();
    await p.reload();
    await p.getByText("Recovered").waitFor();
    await p.getByRole("link", { name: "Overview" }).click();
    await p.getByRole("link", { name: /Resolved.*Current total/ }).click();
    await p.getByText(title).waitFor();
    await p.getByRole("link", { name: "Analytics" }).click();
    await heading(p, "Daily totals");
    const { data } = await (
      await p.request.get(base + "/api/analytics")
    ).json();
    assert.equal(
      await p.locator(".metric strong").first().innerText(),
      String(data.active),
    );
    await a.reload();
    await btn(a, "Delete incident").click();
    await btn(a, "Confirm deletion").click();
    await heading(a, "Incidents");
    console.log(
      base,
      "registration, reload, ownership, comment, conflict recovery, resolution, queue, analytics and deletion passed",
    );
  }
} finally {
  await browser?.close();
  for (const child of children) child.kill();
}
