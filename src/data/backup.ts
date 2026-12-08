import type { BackupV1 } from '../domain/types';

const TABLES = ['evenings', 'products', 'people', 'tallies', 'payments', 'tournaments', 'matches'] as const;

export type BackupCheck = { ok: true; backup: BackupV1 } | { ok: false; error: string };

/** Ověří formát a verzi zálohy. */
export function validateBackup(data: unknown): BackupCheck {
  if (!data || typeof data !== 'object') return { ok: false, error: 'Soubor není platná záloha (není JSON objekt).' };
  const b = data as Record<string, unknown>;
  if (b.format !== 'pinces-lhota') return { ok: false, error: 'Soubor není záloha aplikace Pinčes Lhota.' };
  if (b.version !== 1) return { ok: false, error: `Nepodporovaná verze zálohy: ${String(b.version)}.` };
  for (const t of TABLES) {
    if (!Array.isArray(b[t])) return { ok: false, error: `Záloha je poškozená: chybí „${t}“.` };
    for (const row of b[t] as unknown[]) {
      if (!row || typeof row !== 'object' || typeof (row as { id?: unknown }).id !== 'string') {
        return { ok: false, error: `Záloha je poškozená: neplatný záznam v „${t}“.` };
      }
    }
  }
  return { ok: true, backup: data as BackupV1 };
}

export function parseBackup(text: string): BackupCheck {
  try {
    return validateBackup(JSON.parse(text));
  } catch {
    return { ok: false, error: 'Soubor nejde přečíst jako JSON.' };
  }
}

export function backupSummary(b: BackupV1): string {
  return `${b.evenings.length} večerů, ${b.people.length} lidí, ${b.tallies.length} čárek`;
}
