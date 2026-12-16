// @vitest-environment jsdom
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, vi, expect, afterEach } from "vitest";
import { MemoryRouter, useNavigate } from "react-router-dom";
import App from "./App";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("keeps a stale draft through comment and refresh failure", async () => {
  const user = userEvent.setup();
  let reads = 0;
  let version = -1;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/me"))
        return Response.json({ data: { name: "Sam", role: "member" } });
      if (url.endsWith("/users")) return Response.json({ data: [] });
      if (init.method === "PATCH") {
        version = JSON.parse(String(init.body)).version;
        return Response.json(
          { error: { message: "Conflict" } },
          { status: 409 },
        );
      }
      if (init.method === "GET" && ++reads === 2)
        return Response.json(
          { error: { message: "Refresh failed" } },
          { status: 503 },
        );
      return Response.json({
        data: {
          id: "abc",
          version: reads === 1 ? 0 : 2,
          title: reads === 1 ? "Original" : "New title",
          description: "Description",
          severity: "Low",
          status: "Open",
          events: [],
        },
      });
    }),
  );
  render(
    <MemoryRouter initialEntries={["/incidents/abc"]}>
      <App />
    </MemoryRouter>,
  );
  const title = await screen.findByLabelText("Title");
  await user.type(title, " draft");
  await user.type(screen.getByLabelText("Comment"), "Update");
  await user.click(screen.getByText("Post comment"));
  await user.click(await screen.findByText("Retry"));
  await screen.findByRole("heading", { name: "New title" });
  expect((title as HTMLInputElement).value).toBe("Original draft");
  await user.click(screen.getByText("Save changes"));
  await screen.findByText("Reload and keep draft");
  expect(version).toBe(0);
});
it("creates a report and opens the new record", async () => {
  const user = userEvent.setup();
  const send = vi.fn(async (url: string, init: RequestInit) =>
    Response.json({
      data: url.endsWith("/me")
        ? { name: "Alex", role: "member" }
        : url.endsWith("/users")
          ? []
          : init.method === "POST"
            ? { id: "123" }
            : {
                title: "DNS failure",
                status: "Open",
                events: [],
                createdAt: new Date(),
                updatedAt: new Date(),
              },
    }),
  );
  vi.stubGlobal("fetch", send);
  render(
    <MemoryRouter initialEntries={["/report"]}>
      <App />
    </MemoryRouter>,
  );
  await user.type(await screen.findByLabelText("Title"), "DNS failure");
  await user.type(screen.getByLabelText("Description"), "Lookup failed");
  await user.click(screen.getByRole("button", { name: "Create incident" }));
  expect(
    await screen.findByRole("heading", { name: "DNS failure" }),
  ).toBeTruthy();
  expect(screen.queryByText("Delete incident")).toBeNull();
});
it("retries failed loads and resets paging on filter changes", async () => {
  const user = userEvent.setup();
  let attempts = 0;
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("/me"))
      return Response.json({ data: { name: "Sam", role: "member" } });
    if (url.includes("/incidents") && !attempts++)
      return Response.json(
        { error: { message: "Temporary failure" } },
        { status: 503 },
      );
    return Response.json({
      data: [],
      meta: { total: 0, page: 1, totalPages: 0 },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <MemoryRouter initialEntries={["/incidents?page=3"]}>
      <App />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText("Retry"));
  expect(await screen.findByText("No matching incidents.")).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("Severity"), "High");
  expect(fetcher.mock.calls.at(-1)?.[0]).toBe("/api/incidents?severity=High");
});
it("resets paging when combining filters and restores each view on Back and Forward", async () => {
  const user = userEvent.setup();
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("/me"))
      return Response.json({ data: { name: "Sam", role: "member" } });
    if (url.endsWith("/users")) return Response.json({ data: [] });
    const params = new URL(url, "http://localhost").searchParams;
    return Response.json({
      data: [],
      meta: { total: 60, page: Number(params.get("page") ?? 1), totalPages: 3 },
    });
  });
  vi.stubGlobal("fetch", fetcher);

  function HistoryControls() {
    const navigate = useNavigate();
    return (
      <>
        <button onClick={() => navigate(-1)}>Back</button>
        <button onClick={() => navigate(1)}>Forward</button>
      </>
    );
  }
  render(
    <MemoryRouter initialEntries={["/incidents?severity=High&page=3"]}>
      <HistoryControls />
      <App />
    </MemoryRouter>,
  );

  async function expectQueue(page: number, status: string) {
    await screen.findByText(`Page ${page} of 3`);
    expect((screen.getByLabelText("Severity") as HTMLSelectElement).value).toBe("High");
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe(status);
    const [url] = fetcher.mock.calls.at(-1)!;
    const params = new URL(url, "http://localhost").searchParams;
    expect(Object.fromEntries(params)).toEqual(
      status ? { severity: "High", status } : { severity: "High", page: "3" },
    );
  }

  await expectQueue(3, "");
  await user.selectOptions(screen.getByLabelText("Status"), "Open");
  await expectQueue(1, "Open");
  await user.click(screen.getByRole("button", { name: "Back" }));
  await expectQueue(3, "");
  await user.click(screen.getByRole("button", { name: "Forward" }));
  await expectQueue(1, "Open");
});
it("restores the requested route after login", async () => {
  const user = userEvent.setup();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/me")
        ? Response.json(
            { error: { message: "Sign in required" } },
            { status: 401 },
          )
        : Response.json({
            data: url.endsWith("/login")
              ? { name: "Alex Chen", role: "member" }
              : [],
            meta: { total: 0, totalPages: 0 },
          }),
    ),
  );
  render(
    <MemoryRouter initialEntries={["/incidents"]}>
      <App />
    </MemoryRouter>,
  );
  await user.type(await screen.findByLabelText("Email"), "alex@example.test");
  await user.type(screen.getByLabelText("Password"), "test-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    await screen.findByRole("heading", { name: "Incidents" }),
  ).toBeTruthy();
});
