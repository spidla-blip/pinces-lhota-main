import { repo } from '../data';
import { backupFileName } from '../domain/dates';
import { parseBackup, type BackupCheck } from '../data/backup';

/** Stáhne zálohu jako pinces-YYYY-MM-DD-HHmm.json. */
export async function downloadBackup() {
  const data = await repo.exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readBackupFile(file: File): Promise<BackupCheck> {
  return parseBackup(await file.text());
}
