import { useEffect, useState } from "react";
import { offlineDb } from "../db";

interface SyncStatus {
  online: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  syncingCount: number;
}

export function useSyncStatus(): SyncStatus {
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [syncingCount, setSyncingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // Reactive count from Dexie outbox
  useEffect(() => {
    const updateCounts = async () => {
      const totalPending = await offlineDb.operations.where("status").equals("pending").count();
      const totalFailed = await offlineDb.operations.where("status").equals("failed").count();
      const totalSyncing = await offlineDb.operations.where("status").equals("syncing").count();
      
      setPendingCount(totalPending);
      setFailedCount(totalFailed);
      setSyncingCount(totalSyncing);
    };

    updateCounts();
    // Refresh counts setiap 10 detik
    const interval = setInterval(updateCounts, 10_000);
    return () => clearInterval(interval);
  }, []);

  return {
    online: false, // Akan diupdate oleh useOnlineStatus orang tua
    isSyncing,
    pendingCount,
    failedCount,
    syncingCount,
  };
}
