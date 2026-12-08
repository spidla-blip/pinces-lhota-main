import { useRef, useState } from 'react';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import { backupSummary } from '../../data/backup';
import type { BackupV1 } from '../../domain/types';
import { downloadBackup, readBackupFile } from '../backupActions';
import { ConfirmDialog } from './Dialog';

export function BackupControls({ onImported }: { onImported?: () => void }) {
  const { run, notify } = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupV1 | null>(null);
  return (
    <>
      <button className="btn sm ghost" onClick={() => run(downloadBackup)}>
        Stáhnout zálohu
      </button>
      <button className="btn sm" onClick={() => file.current?.click()}>
        Obnovit ze zálohy
      </button>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const res = await readBackupFile(f);
          if (!res.ok) notify(res.error, 'err');
          else setPending(res.backup);
        }}
      />
      {pending && (
        <ConfirmDialog
          title="Obnovit ze zálohy?"
          text={
            <p style={{ margin: 0 }}>
              Obnovení <b>přepíše všechna data</b> v tomto zařízení. Záloha obsahuje {backupSummary(pending)}.
            </p>
          }
          confirm="Přepsat a obnovit"
          danger
          onClose={() => setPending(null)}
          onConfirm={() =>
            run(async () => {
              await repo.importAll(pending);
              notify('Data obnovena ze zálohy.');
              onImported?.();
            })
          }
        />
      )}
    </>
  );
}
