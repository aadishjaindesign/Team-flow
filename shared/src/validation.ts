// Field rules shared by the browser forms and the API, so both give the same answer.
import { MIN_PASSWORD_LENGTH } from "./config/limits";

export const MAX_PASSWORD_LENGTH = 256;
export const MAX_NAME_LENGTH = 90;
export const MAX_JOB_TITLE_LENGTH = 120;
export const MAX_PERSON_TEXT_LENGTH = 200;
/** One year, the same ceiling used for manual time entries. */
export const MAX_ESTIMATE_MINUTES = 525_600;
/** A new task may be saved with a deadline this far in the past (clock drift, slow submit). */
export const PAST_DUE_GRACE_MS = 5 * 60_000;

export const PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters, with a letter and a number.`;

export function passwordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  if (password.trim() !== password) return "Password cannot start or end with a space.";
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return "Use at least one letter and one number.";
}

// Letters from any language, plus spaces, dots, apostrophes and hyphens (e.g. "R. D'Souza-Jain").
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]*$/u;

export function nameProblem(raw: string): string | undefined {
  const name = raw.trim();
  if (name.length < 2) return "Enter a full name (at least 2 letters).";
  if (name.length > MAX_NAME_LENGTH) return `Keep the name under ${MAX_NAME_LENGTH} characters.`;
  if (!NAME_PATTERN.test(name)) return "Use only letters, spaces, dots, apostrophes and hyphens in the name.";
}

/** Digits with optional +, spaces, brackets and dashes; 7–15 digits in total. */
export function phoneProblem(raw: string): string | undefined {
  const phone = raw.trim();
  const digits = phone.replace(/\D/g, "").length;
  if (!/^\+?[\d\s()-]+$/.test(phone) || digits < 7 || digits > 15) return "Enter a valid phone number.";
}

/** Shared by task create and update: the start must not come after the deadline. */
export function taskDatesProblem(startAt: string | undefined, dueAt: string | undefined): string | undefined {
  if (startAt && dueAt && new Date(startAt).getTime() > new Date(dueAt).getTime())
    return "Start date must be before the deadline.";
}
