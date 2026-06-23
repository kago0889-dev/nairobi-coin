// Centralized input validation & sanitization helpers.
// All throw ValidationError with a safe, user-facing message on failure.

export class ValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function str(value: unknown, field: string, opts: { min?: number; max?: number; required?: boolean } = {}): string {
  const { min = 0, max = 5000, required = true } = opts;
  if (value === undefined || value === null || value === "") {
    if (required) throw new ValidationError(`${field} is required`);
    return "";
  }
  if (typeof value !== "string") throw new ValidationError(`${field} must be text`);
  const v = value.trim();
  if (required && v.length < Math.max(min, 1)) throw new ValidationError(`${field} is too short`);
  if (v.length > max) throw new ValidationError(`${field} is too long`);
  return v;
}

export function email(value: unknown): string {
  const v = str(value, "Email", { max: 320 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw new ValidationError("Enter a valid email address");
  return v;
}

export function num(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; required?: boolean } = {}
): number {
  const { min = -Infinity, max = Infinity, required = true } = opts;
  if (value === undefined || value === null || value === "") {
    if (required) throw new ValidationError(`${field} is required`);
    return 0;
  }
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) throw new ValidationError(`${field} must be a valid number`);
  if (n < min) throw new ValidationError(`${field} must be at least ${min}`);
  if (n > max) throw new ValidationError(`${field} must be at most ${max}`);
  return n;
}

export function intId(value: unknown, field = "id"): number {
  const n = num(value, field, { min: 1, max: Number.MAX_SAFE_INTEGER });
  if (!Number.isInteger(n)) throw new ValidationError(`${field} must be an integer`);
  return n;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  const v = str(value, field, { max: 50 });
  if (!allowed.includes(v as T)) throw new ValidationError(`${field} is invalid`);
  return v as T;
}

export async function parseJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("Invalid request body");
    }
    return body as Record<string, unknown>;
  } catch (e) {
    if (e instanceof ValidationError) throw e;
    throw new ValidationError("Malformed JSON body");
  }
}
