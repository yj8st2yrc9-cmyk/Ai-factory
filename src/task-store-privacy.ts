export type TaskStoreContentMode = "metadata_only" | "full";

const CONTENT_FIELD = /(prompt|message|content|output|response|transcript|reasoning|review|brief|objective|acceptance.?criteria|original.?request|query|context|description|body|input|text|note|error|url)/i;

/** Persistent task history defaults to metadata-only. Full content requires explicit operator opt-in. */
export function resolveTaskStoreContentMode(value = process.env.EFFECTORY_TASK_STORE_CONTENT_MODE): TaskStoreContentMode {
  return value === "full" ? "full" : "metadata_only";
}

/** Retains structured routing/metrics fields while removing free-form task and model content. */
export function redactPersistentTaskContent(value: unknown, key = "payload"): unknown {
  if (CONTENT_FIELD.test(key)) return "[REDACTED_CONTENT]";
  if (Array.isArray(value)) return value.map(item => redactPersistentTaskContent(item, ""));
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
      result[childKey] = redactPersistentTaskContent(childValue, childKey);
    }
    return result;
  }
  return value;
}
