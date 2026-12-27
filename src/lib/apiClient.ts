export const baseURL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1"
).replace(/\/+$/, "");
export type Params = Record<string, string | number | boolean | undefined>;
export type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount?: number;
};
export type ReportChart = {
  type: "line" | "bar";
  labels: string[];
  series: Array<{ name: string; data: number[] }>;
};
export type Reply<T> = {
  success: boolean;
  message: string;
  data: T;
  meta?: Meta;
  chart?: ReportChart;
};
export function chartPoints(chart: ReportChart) {
  const labels = Array.isArray(chart.labels) ? chart.labels : [];
  const series = Array.isArray(chart.series) ? chart.series : [];
  return labels.map((label, index) => {
    const point: Record<string, string | number> = { label: String(label) };
    series.forEach((entry, i) => {
      const value = Array.isArray(entry.data) ? entry.data[index] : 0;
      point[`s${i}`] = Number(value) || 0;
    });
    return point;
  });
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
type Problem = {
  message?: string;
  errorSources?: { message: string; path: string }[];
};
export function normalizeError(status: number, problem: Problem = {}) {
  const defaults: Record<number, string> = {
    400: "Check the information and try again.",
    401: "Please sign in again.",
    403: "You do not have permission to access this resource.",
    404: "This record could not be found.",
    409: "The record has changed. Review the latest data.",
    429: "Too many requests. Please wait before trying again.",
  };
  const detail = problem.errorSources?.find(
    (x) => x.path && x.path !== "database",
  )?.message;
  let message =
    problem.message ||
    defaults[status] ||
    "The request could not be completed.";
  if (status === 400 && detail && detail !== message) message += ` ${detail}`;
  if (
    status === 403 &&
    !/account is (blocked|not active|invited)/i.test(message)
  )
    message = defaults[403];
  // 502 and 503 carry deliberate, readable messages (AI or Stripe unavailable).
  if (
    (status >= 500 && !([502, 503].includes(status) && problem.message)) ||
    message.length > 500 ||
    /stack trace|prisma\.|\n\s+at /i.test(message)
  )
    message = "The service encountered a problem. Please try again later.";
  return new ApiError(status, message);
}
export function url(path: string, params: Params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== "") query.set(key, String(value));
  return baseURL + path + (query.size ? `?${query}` : "");
}
let refresh: Promise<void> | undefined;
let generation = 0;
let invalid = false;
export function sessionReady() {
  invalid = false;
  generation++;
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("stockflow:login"));
}
export function endSession() {
  if (!invalid) {
    invalid = true;
    generation++;
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event("stockflow:logout"));
  }
}
type Options = {
  method?: Method;
  body?: object;
  params?: Params;
  signal?: AbortSignal;
  public?: boolean;
  timeout?: number;
};
async function send(path: string, options: Options): Promise<Response> {
  const { method = "GET", body, params, signal, timeout = 45000 } = options;
  try {
    return await fetch(url(path, params), {
      method,
      credentials: "include",
      cache: "no-store",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
        : AbortSignal.timeout(timeout),
      headers:
        body && !(body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : undefined,
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e instanceof DOMException && e.name === "TimeoutError")
      throw new ApiError(
        0,
        "This is taking longer than expected. Refresh in a moment to check the result before trying again.",
      );
    throw new ApiError(
      0,
      "Unable to reach StockFlow. Check your connection and retry.",
    );
  }
}
async function check(response: Response) {
  if (!response.ok)
    throw normalizeError(
      response.status,
      await response.json().catch(() => ({})),
    );
  return response;
}
async function renew() {
  try {
    await check(await send("/auth/refresh-token", { method: "POST" }));
    generation++;
  } catch (e) {
    if (e instanceof ApiError && [400, 401, 403].includes(e.status))
      endSession();
    throw e;
  } finally {
    refresh = undefined;
  }
}
async function request(path: string, options: Options) {
  const initial = generation;
  let response = await send(path, options);
  if (response.status === 401 && !options.public) {
    if (!invalid && initial === generation) {
      refresh ??= renew();
      await refresh;
    }
    if (!invalid) response = await send(path, options);
    if (response.status === 401) endSession();
  }
  if (path === "/auth/me" && response.status === 403) endSession();
  return check(response);
}
export async function api<T>(
  path: string,
  options: Options = {},
): Promise<Reply<T>> {
  const res = await request(path, options);
  const payload: Reply<T> = await res.json().catch(() => {
    throw new ApiError(502, "The service sent an unreadable response.");
  });
  if (!payload.success) throw normalizeError(res.status, payload);
  return payload;
}
/** One event from a streamed reply. */
export type StreamEvent = { event: string; data: Record<string, unknown> };
/** Splits a server-sent stream into events, whatever way it was cut up. */
export function eventReader(emit: (e: StreamEvent) => void) {
  let rest = "";
  return (chunk: string) => {
    rest += chunk.replace(/\r/g, "");
    const blocks = rest.split("\n\n");
    rest = blocks.pop() ?? "";
    for (const block of blocks) {
      let event = "message",
        data = "";
      for (const line of block.split("\n"))
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      if (data) emit({ event, data: JSON.parse(data) });
    }
  };
}
/** Sends a request and hands over each event of the reply as it arrives. */
export async function stream(
  path: string,
  options: Options,
  emit: (e: StreamEvent) => void,
) {
  const response = await request(path, { method: "POST", ...options });
  const reader = response.body
    ?.pipeThrough(new TextDecoderStream())
    .getReader();
  if (!reader)
    throw new ApiError(502, "The service sent an unreadable response.");
  const read = eventReader(emit);
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read())
      read(part.value);
  } catch (e) {
    if (options.signal?.aborted || e instanceof ApiError) throw e;
    throw new ApiError(0, "The connection dropped before the answer finished.");
  }
}
export async function download(path: string, name: string, params?: Params) {
  const response = await request(path, { params });
  const blob = await response.blob();
  if (!blob.size || blob.type.includes("json") || blob.type.includes("html"))
    throw new Error("The download did not return a file.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
