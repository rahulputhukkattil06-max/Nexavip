import { useEffect, useState } from 'react';
import { AlertCircle, Gamepad2 } from 'lucide-react';
import { UserProfile } from '../../types';

interface ScriptCasinoLobbyProps {
  user: UserProfile;
  phoneToken: string | null;
  onSyncAccount: () => Promise<void>;
}

interface CasinoStatus {
  configured?: boolean;
}

export function ScriptCasinoLobby(_props: ScriptCasinoLobbyProps) {
  const [status, setStatus] = useState<CasinoStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/casino/status')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Casino status request failed (${response.status}).`);
        return (await response.json()) as CasinoStatus;
      })
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Unable to check casino availability.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-700">
          <Gamepad2 className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-sm font-bold text-slate-900">Live Casino</h2>
          {loadError ? (
            <p role="alert" className="mt-1 text-xs text-red-700">{loadError}</p>
          ) : status?.configured ? (
            <p className="mt-1 text-xs text-slate-600">
              Casino service is connected, but its game lobby is not included in this app build yet.
            </p>
          ) : status ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              The casino service is not configured. Please try again later.
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Checking casino availability…</p>
          )}
        </div>
      </div>
    </section>
  );
}
