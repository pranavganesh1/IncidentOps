import { useEffect, useState } from "react";
export * from "../../shared/src/contracts";
export type Result<T> = {
  data: T;
  meta: { total: number; totalPages: number; page: number };
};
export async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Result<T>> {
  const res = await fetch("/api" + url, {
    method,
    headers: {
      ...headers,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: JSON.stringify(body),
  });
  if (res.status === 204) return {} as Result<T>;
  const json = await res.json();
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith("/auth/"))
      window.dispatchEvent(new Event("expired"));
    throw Object.assign(new Error(json.error.message), {
      status: res.status,
      fields: json.error.fieldErrors,
    });
  }
  return json;
}
export function useData<T>(url: string) {
  const [state, set] = useState<{
    url: string;
    result?: Result<T>;
    error?: string;
  }>({ url });
  const [tick, bump] = useState(0);
  useEffect(() => {
    let current = true;
    api<T>(url)
      .then((result) => current && set({ url, result }))
      .catch(
        (e) =>
          current &&
          set((old) => ({
            url,
            error: e.message,
            result: old.url === url ? old.result : undefined,
          })),
      );
    return () => {
      current = false;
    };
  }, [url, tick]);
  return {
    ...(url === state.url ? state : {}),
    retry: () => bump((v) => v + 1),
  };
}
