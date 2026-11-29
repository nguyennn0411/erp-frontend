import { ApiError } from "./api";

/** Turns any thrown value into a user-facing message via the i18n `errors.*` namespace. */
export function errorMessage(err: unknown, tDynamic: (key: string, fallback?: string) => string): string {
  if (err instanceof ApiError) {
    return tDynamic(`errors.${err.code}`, err.message);
  }
  if (err instanceof TypeError) {
    return tDynamic("errors.NETWORK");
  }
  return tDynamic("errors.INTERNAL_ERROR");
}

/** Maps backend field errors onto react-hook-form fields. */
export function applyFieldErrors(
  err: unknown,
  setError: (name: never, error: { type: string; message: string }) => void,
): boolean {
  if (err instanceof ApiError && err.errors.length > 0) {
    for (const fe of err.errors) {
      setError(fe.field as never, { type: "server", message: fe.message });
    }
    return true;
  }
  return false;
}
