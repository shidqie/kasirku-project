import { apiFetch } from "@/lib/api-client";
import { offlineDb } from "./db";

export async function syncOfflineQueue() {
  const pending = await offlineDb.operations.where("synced").equals(0).toArray();
  if (pending.length === 0) return { processed: 0 };

  const res = await apiFetch<{ processed: number }>("/sync/queue", {
    method: "POST",
    body: JSON.stringify({
      operations: pending.map((op) => ({
        clientRef: op.clientRef,
        type: op.type,
        payload: op.payload,
      })),
    }),
  });

  const ids = pending.map((op) => op.id).filter((id): id is number => id !== undefined);
  if (ids.length > 0) {
    await offlineDb.operations.where("id").anyOf(ids).modify({ synced: 1 });
  }
  return res;
}
