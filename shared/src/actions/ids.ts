// Both synchronous reducer runs use the same IDs, including dependent commands
// (e.g. creating a task and immediately linking a follow-up to it).
let operation: { id: string; counts: Map<string, number> } | undefined;
export function withOperation<T>(id: string, run: () => T): T {
  const previous = operation;
  operation = { id, counts: new Map() };
  try {
    return run();
  } finally {
    operation = previous;
  }
}

export function uid(prefix = "id"): string {
  if (operation) {
    const n = (operation.counts.get(prefix) ?? 0) + 1;
    operation.counts.set(prefix, n);
    return `${prefix}_${operation.id}_${n}`;
  }
  return prefix + "_" + crypto.getRandomValues(new Uint32Array(4)).join("-");
}
