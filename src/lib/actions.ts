export type ActionError = { error: string; path?: string };

export function sendError(message: string, path?: string): ActionError {
  return { error: message, path };
}

/** Narrow an action result to its error branch: `if (isActionError(res)) …` */
export function isActionError(value: unknown): value is ActionError {
  return typeof value === "object" && value !== null && "error" in value;
}
