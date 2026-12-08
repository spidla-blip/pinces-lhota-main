import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { repo } from '../data';
import { initStorage, type StorageStatus } from './storage';
import { navigate, useRoute, type Tab } from './route';
import { ToastProvider } from './toast';
import { Header } from '../ui/components/Header';
import { BottomNav } from '../ui/components/BottomNav';
import { Evenings } from '../ui/screens/Evenings';
import { Cashier } from '../ui/screens/Cashier';
import { Billing } from '../ui/screens/Billing';
import { Settings } from '../ui/screens/Settings';
import { Tournament } from '../ui/screens/Tournament';
import { useEveningData } from '../ui/useEveningData';

export function App() {
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  useEffect(() => {
    initStorage().then(setStorage);
  }, []);
  return (
    <ToastProvider>
      <div className="app">
        {storage?.likelyPrivate && (
          <div className="banner warn" role="alert">
            Vypadá to na anonymní okno nebo omezené úložiště. Data se po zavření mohou ztratit, otevřete aplikaci v
            běžném okně nebo ji nainstalujte na plochu.
          </div>
        )}
        <Router storage={storage} />
      </div>
    </ToastProvider>
  );
}

function Router({ storage }: { storage: StorageStatus | null }) {
  const route = useRoute();
  if (route.name === 'evenings') {
    return (
      <>
        <Header />
        <Evenings storage={storage} />
      </>
    );
  }
  return <EveningShell eveningId={route.eveningId} tab={route.tab} personId={route.personId} storage={storage} />;
}

function EveningShell(props: { eveningId: string; tab: Tab; personId?: string; storage: StorageStatus | null }) {
  const { eveningId, tab, personId } = props;
  const data = useEveningData(eveningId);
  const exists = useLiveQuery(async () => !!(await repo.getEvening(eveningId)), [eveningId]);

  if (exists === false) {
    return (
      <>
        <Header />
        <main className="content">
          <div className="card grow col">
            <h1>Večer nenalezen</h1>
            <button className="btn primary" onClick={() => navigate({ name: 'evenings' })}>
              Zpět na večery
            </button>
          </div>
        </main>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <Header />
        <main className="content">
          <p className="muted">Načítám…</p>
        </main>
      </>
    );
  }

  const go = (t: Tab, pid?: string) => navigate({ name: 'evening', eveningId, tab: t, personId: pid });
  return (
    <>
      <Header data={data} />
      {data.evening.status === 'closed' && (
        <div className="banner info">
          Večer je uzavřený. Pokladna je jen pro čtení.
          <span className="sp" />
          <button className="btn sm pay" onClick={() => go('settings')}>
            Znovu otevřít v Nastavení
          </button>
        </div>
      )}
      {tab === 'cashier' && <Cashier data={data} personId={personId} go={go} />}
      {tab === 'billing' && <Billing data={data} personId={personId} go={go} />}
      {tab === 'tournament' && <Tournament data={data} go={go} />}
      {tab === 'settings' && <Settings data={data} storage={props.storage} />}
      <BottomNav tab={tab} onChange={(t) => go(t)} />
    </>
  );
}
