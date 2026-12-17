export type AuthInputResult =
  | { ok: true; email: string; password: string }
  | { ok: false; message: string };

export function validateCredentials(value: unknown): AuthInputResult {
  if (!value || typeof value !== "object") {
    return { ok: false, message: "A valid JSON body is required." };
  }

  const input = value as Record<string, unknown>;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, message: "Password must contain between 8 and 128 characters." };
  }

  return { ok: true, email, password };
}

export function getSafeRedirect(value: string | null, fallback = "/dashboard") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}
