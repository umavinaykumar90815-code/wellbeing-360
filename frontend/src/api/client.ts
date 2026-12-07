import { SESSION_TOKEN_KEY } from "@/constants";

type RequestOptions = RequestInit & {
  authenticated?: boolean;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const JAVA_API_URL = (
  import.meta.env.VITE_JAVA_API_URL ?? "http://localhost:8080"
).replace(/\/+$/, "");
const PYTHON_API_URL = (
  import.meta.env.VITE_PYTHON_API_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { authenticated = true, headers: suppliedHeaders, ...init } = options;
  const headers = new Headers(suppliedHeaders);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated && typeof window !== "undefined") {
    const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  const responseText = await response.text();
  let payload: unknown;

  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      authenticated &&
      path.split("?")[0] !== "/api/auth/login" &&
      typeof window !== "undefined"
    ) {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }

    let apiError: string | null = null;
    if (typeof payload === "object" && payload !== null) {
      if ("message" in payload && typeof payload.message === "string") {
        apiError = payload.message;
      } else if ("details" in payload && Array.isArray(payload.details)) {
        const messages = payload.details.flatMap((detail) => {
          if (
            typeof detail === "object" &&
            detail !== null &&
            "message" in detail &&
            typeof detail.message === "string"
          ) {
            const field =
              "field" in detail && typeof detail.field === "string"
                ? `${detail.field}: `
                : "";
            return [`${field}${detail.message}`];
          }
          return [];
        });
        if (messages.length > 0) apiError = messages.join(" ");
      }

      if (!apiError && "error" in payload && typeof payload.error === "string") {
        apiError = payload.error;
      } else if (
        !apiError &&
        "detail" in payload &&
        typeof payload.detail === "string"
      ) {
        apiError = payload.detail;
      }
    }

    throw new ApiError(
      typeof apiError === "string"
        ? apiError
        : `Request failed (${response.status}).`,
      response.status,
    );
  }

  return payload as T;
}

export function javaFetch<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return requestJson<T>(JAVA_API_URL, path, options);
}

export function pythonFetch<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return requestJson<T>(PYTHON_API_URL, path, options);
}
