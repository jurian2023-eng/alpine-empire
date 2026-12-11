import { useEffect, useRef, useState } from 'react';
import { clearErrorLog, featureReport, readErrorLog, type ErrorEntry, type FeatureReport } from '../../app/diagnostics';
import { gameController } from '../../app/gameController';
import type { GraphicsQuality } from '../../app/settings';
import { pushToast, useAppStore } from '../../app/store';
import { BALANCE } from '../../game/config/balance';
import { formatDuration } from '../../game/format';
import { ConfirmDialog } from '../components/Modal';
import { Icon } from '../components/Icon';

const QUALITY: { id: GraphicsQuality; label: string }[] = [
  { id: 'low', label: 'Niedrig' },
  { id: 'medium', label: 'Mittel' },
  { id: 'high', label: 'Hoch' },
];

export function SettingsPanel() {
  const settings = useAppStore((s) => s.settings);
  const lastSavedAt = useAppStore((s) => s.lastSavedAt);
  const saveError = useAppStore((s) => s.saveError);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onExport = () => {
    const { filename, text } = gameController.exportSave();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushToast('success', 'Spielstand exportiert.');
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      pushToast('error', 'Datei ist zu gross für einen Spielstand.');
      return;
    }
    setPendingImport(await file.text());
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="panel-body" data-testid="settings-panel">
      <section className="set-block">
        <h3>Grafik</h3>
        <div className="segmented" role="radiogroup" aria-label="Grafikqualität">
          {QUALITY.map((q) => (
            <button
              key={q.id}
              role="radio"
              aria-checked={settings.quality === q.id}
              className={settings.quality === q.id ? 'is-active' : ''}
              onClick={() => gameController.updateSettings({ quality: q.id })}
              data-testid={`quality-${q.id}`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <Toggle label="3D-Ansicht" hint="Aus: schonende 2D-Übersicht" checked={settings.render3d} onChange={(v) => gameController.updateSettings({ render3d: v })} testId="toggle-3d" />
        <Toggle label="Schneefall-Effekte" checked={settings.snowEffects} onChange={(v) => gameController.updateSettings({ snowEffects: v })} testId="toggle-snow" />
        <Toggle label="Akkusparmodus" hint="Begrenzt die Bildrate auf 30 FPS" checked={settings.batterySaver} onChange={(v) => gameController.updateSettings({ batterySaver: v })} testId="toggle-battery" />
        <Toggle
          label="Tag-Nacht-Zyklus"
          hint="Aus: immer Tag. Rein optisch – Einnahmen laufen rund um die Uhr."
          checked={settings.dayNight === 'cycle'}
          onChange={(v) => gameController.updateSettings({ dayNight: v ? 'cycle' : 'day' })}
          testId="toggle-daynight"
        />
        <Toggle
          label="Jahreszeiten darstellen"
          hint="Aus: Landschaft immer winterlich. Rein optisch – Wetter, Saison und Einnahmen laufen unverändert."
          checked={settings.seasonLook === 'auto'}
          onChange={(v) => gameController.updateSettings({ seasonLook: v ? 'auto' : 'winter' })}
          testId="toggle-seasons"
        />
        <Toggle label="Bildrate anzeigen" checked={settings.showFps} onChange={(v) => gameController.updateSettings({ showFps: v })} testId="toggle-fps" />
      </section>

      <section className="set-block">
        <h3>Spielstand</h3>
        <p className="set-note">
          {saveError ? (
            <span className="is-bad">Speicherfehler: {saveError}</span>
          ) : lastSavedAt ? (
            <>Automatisch gespeichert um {new Date(lastSavedAt).toLocaleTimeString('de-CH')}</>
          ) : (
            'Noch nicht gespeichert.'
          )}
        </p>
        <div className="btn-grid">
          <button className="btn btn--ghost" onClick={() => gameController.save() && pushToast('success', 'Gespeichert.')} data-testid="save-now">
            <Icon name="save" size={16} /> Speichern
          </button>
          <button className="btn btn--ghost" onClick={onExport} data-testid="export-save">
            <Icon name="download" size={16} /> Exportieren
          </button>
          <button className="btn btn--ghost" onClick={() => fileRef.current?.click()} data-testid="import-save">
            <Icon name="upload" size={16} /> Importieren
          </button>
          <button className="btn btn--danger-ghost" onClick={() => setConfirmReset(true)} data-testid="reset-game">
            <Icon name="reset" size={16} /> Neu beginnen
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} data-testid="import-file" />
      </section>

      <section className="set-block">
        <h3>Info</h3>
        <dl className="facts">
          <div>
            <dt>Version</dt>
            <dd>{__APP_VERSION__} · Phase 05</dd>
          </div>
          <div>
            <dt>Offline-Fortschritt</dt>
            <dd>bis {formatDuration(BALANCE.offline.maxSeconds)}</dd>
          </div>
          <div>
            <dt>Speicherort</dt>
            <dd>Lokal auf diesem Gerät</dd>
          </div>
        </dl>
        <p className="set-note">Keine Werbung · Keine Echtgeldkäufe · Keine Konto-Pflicht</p>
      </section>

      <Diagnostics />

      {confirmReset ? (
        <ConfirmDialog
          title="Skigebiet zurücksetzen?"
          text={<p>Der gesamte Fortschritt auf diesem Gerät wird gelöscht. Tipp: Exportiere vorher deinen Spielstand.</p>}
          confirmLabel="Endgültig zurücksetzen"
          danger
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            setConfirmReset(false);
            gameController.resetGame();
          }}
        />
      ) : null}
      {pendingImport !== null ? (
        <ConfirmDialog
          title="Spielstand importieren?"
          text={<p>Der aktuelle Fortschritt wird durch den importierten Spielstand ersetzt.</p>}
          confirmLabel="Importieren"
          onCancel={() => setPendingImport(null)}
          onConfirm={() => {
            const error = gameController.importSave(pendingImport);
            setPendingImport(null);
            if (error) pushToast('error', `Import fehlgeschlagen: ${error}`, 6000);
          }}
        />
      ) : null}
    </div>
  );
}

function yesNo(v: boolean | null): string {
  return v === null ? 'unbekannt' : v ? 'ja' : 'nein';
}

/** Device report and error log – helps when the game misbehaves on a device. */
function Diagnostics() {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<FeatureReport | null>(null);
  const [errors, setErrors] = useState<ErrorEntry[]>([]);
  const renderMode = useAppStore((s) => s.renderMode);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void featureReport().then((r) => alive && setReport(r));
    setErrors(readErrorLog());
    return () => {
      alive = false;
    };
  }, [open]);

  const text = () =>
    [
      `ALPINE EMPIRE ${__APP_VERSION__}`,
      report ? JSON.stringify(report, null, 1) : '',
      `Ansicht: ${renderMode}`,
      ...errors.map((e) => `${new Date(e.at).toISOString()} [${e.kind}] ${e.message}`),
    ].join('\n');

  return (
    <section className="set-block">
      <details className="diag" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="diagnostics">
        <summary>
          <h3>Diagnose</h3>
        </summary>
        {report ? (
          <dl className="facts">
            <div>
              <dt>3D (WebGL 2)</dt>
              <dd data-testid="diag-webgl2">{yesNo(report.webgl2)}</dd>
            </div>
            <div>
              <dt>Aktive Ansicht</dt>
              <dd>{renderMode === '3d' ? '3D' : '2D'}</dd>
            </div>
            <div>
              <dt>Lokaler Speicher</dt>
              <dd>{yesNo(report.localStorage)}</dd>
            </div>
            <div>
              <dt>Speicher geschützt</dt>
              <dd>{yesNo(report.persisted)}</dd>
            </div>
            {report.storageEstimate ? (
              <div>
                <dt>Belegt</dt>
                <dd>{report.storageEstimate}</dd>
              </div>
            ) : null}
            <div>
              <dt>Offline bereit</dt>
              <dd data-testid="diag-offline">{report.serviceWorkerControlled ? 'ja' : report.serviceWorker ? 'nach dem nächsten Start' : 'nicht unterstützt'}</dd>
            </div>
            <div>
              <dt>Als App gestartet</dt>
              <dd>{yesNo(report.standalone)}</dd>
            </div>
            <div>
              <dt>Bildschirm</dt>
              <dd>
                {report.screen} @{report.pixelRatio}x
              </dd>
            </div>
          </dl>
        ) : (
          <p className="set-note">Wird geprüft …</p>
        )}
        <p className="set-note diag__ua">{report?.userAgent}</p>
        <h4 className="diag__title">Fehlerprotokoll</h4>
        {errors.length === 0 ? (
          <p className="set-note" data-testid="diag-no-errors">
            Keine Fehler aufgezeichnet.
          </p>
        ) : (
          <ul className="diag__log" data-testid="diag-errors">
            {errors
              .slice()
              .reverse()
              .map((e, i) => (
                <li key={i}>
                  <time>{new Date(e.at).toLocaleString('de-CH')}</time> {e.message}
                </li>
              ))}
          </ul>
        )}
        <div className="btn-grid">
          <button
            className="btn btn--ghost"
            onClick={() => {
              navigator.clipboard?.writeText(text()).then(
                () => pushToast('success', 'Diagnose kopiert.'),
                () => pushToast('warning', 'Kopieren nicht möglich.'),
              );
            }}
          >
            Kopieren
          </button>
          <button
            className="btn btn--ghost"
            onClick={() => {
              clearErrorLog();
              setErrors([]);
            }}
          >
            Protokoll leeren
          </button>
        </div>
      </details>
    </section>
  );
}

function Toggle({ label, hint, checked, onChange, testId }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
      <span className="toggle__track" aria-hidden="true">
        <span />
      </span>
    </label>
  );
}
