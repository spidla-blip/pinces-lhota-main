export interface StorageStatus {
  persisted: boolean | null;
  quotaMb: number | null;
  usageMb: number | null;
  /** heuristika: nízká kvóta = pravděpodobně anonymní okno */
  likelyPrivate: boolean;
}

const PRIVATE_QUOTA_LIMIT = 200 * 1024 * 1024; // pod 200 MB

/** Požádá o trvalé úložiště a odhadne anonymní okno. */
export async function initStorage(): Promise<StorageStatus> {
  const s = navigator.storage;
  let persisted: boolean | null = null;
  let quota: number | undefined;
  let usage: number | undefined;
  try {
    if (s?.persisted) persisted = await s.persisted();
    if (s?.persist && !persisted) persisted = await s.persist();
  } catch {
    persisted = null;
  }
  try {
    const est = await s?.estimate?.();
    quota = est?.quota;
    usage = est?.usage;
  } catch {
    /* nedostupné */
  }
  return {
    persisted,
    quotaMb: quota !== undefined ? Math.round(quota / 1024 / 1024) : null,
    usageMb: usage !== undefined ? Math.round((usage / 1024 / 1024) * 10) / 10 : null,
    likelyPrivate: quota !== undefined && quota < PRIVATE_QUOTA_LIMIT,
  };
}
