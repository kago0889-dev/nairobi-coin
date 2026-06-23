// Lightweight structured logger. Emits single-line JSON so logs are
// searchable/aggregatable by any log pipeline. Never logs secrets.

type Level = "info" | "warn" | "error" | "security" | "audit";

function emit(level: Level, event: string, data: Record<string, unknown> = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...data,
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn" || level === "security") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, data?: Record<string, unknown>) => emit("info", event, data),
  warn: (event: string, data?: Record<string, unknown>) => emit("warn", event, data),
  error: (event: string, error: unknown, data?: Record<string, unknown>) =>
    emit("error", event, { ...data, error: error instanceof Error ? error.message : String(error) }),
  /** Security-relevant events: failed logins, rate limits, authz denials. */
  security: (event: string, data?: Record<string, unknown>) => emit("security", event, data),
  /** Audit trail: financial actions, admin changes. */
  audit: (event: string, data?: Record<string, unknown>) => emit("audit", event, data),
};
