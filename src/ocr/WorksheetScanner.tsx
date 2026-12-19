import { useEffect, useRef, useState } from 'react';
import { ApiError, importWorksheet, type ApiCatalogs } from '../api/client';
import type { AuthSession, Locale } from '../types/production';
import { TRANSLATIONS } from '../i18n/translations';
import {
  invalidFields,
  minutes,
  orderNumber,
  template,
  validHeader,
  type WorksheetRow,
} from '../../shared/worksheet';
import type { Field, ReadRow, Scan } from './recognize';
import './scanner.css';

interface Props {
  session: AuthSession;
  catalogs: ApiCatalogs;
  locale: Locale;
  onExpired: () => void;
  onSaved: (count: number) => void;
  onRefresh: () => Promise<void>;
}

function Preview({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState('');
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return (
    <div className="scan-preview">
      <button
        type="button"
        onClick={() => setZoom(!zoom)}
        aria-pressed={zoom}
        className={zoom ? 'zoomed' : ''}
      >
        {url && <img src={url} alt={alt} />}
      </button>
    </div>
  );
}

function totalTime(row: WorksheetRow) {
  const m = (minutes(row.setup) ?? 0) + (minutes(row.run) ?? 0);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function WorksheetScanner({ session, catalogs, locale, onSaved, onRefresh, onExpired }: Props) {
  const worker = useRef<Worker | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [alreadySavedMessage, setAlreadySavedMessage] = useState('');
  const [duplicates, setDuplicates] = useState<number[]>([]);
  const [headerChecked, setHeaderChecked] = useState(false);
  const bg = locale === 'bg';
  const year = String(new Date().getFullYear());
  const date = scan?.header.date ?? '';
  const currentYearDate = year + date.slice(4);
  const offerYear = scan && /^\d{4}-\d{2}-\d{2}$/.test(date) && date !== currentYearDate &&
    validHeader({ ...scan.header, date: currentYearDate });
  const t = TRANSLATIONS[locale];
  const c = t.columns;
  const labels = {
    order: c.orderNumber,
    mount: bg ? 'Монтаж М' : 'Mount M',
    prefix: bg ? 'Буква' : 'Prefix',
    die: bg ? 'Щанца №' : 'Die #',
    items: c.itemsPerSheet,
    sheets: c.sheets,
    setupSheets: bg ? 'Подготовка (листи)' : 'Setup sheets',
    setup: bg ? 'Подготовка (ЧЧ:ММ)' : 'Setup (HH:MM)',
    run: c.runDuration,
    newDie: c.isNewDie,
    pertinax: c.hasPertinax,
    waste: c.waste,
    laminate: c.laminate,
    pallet: c.palletLoading,
    mySetup: c.mySetup,
    setupOnly: t.badgeSetupOnly,
  };
  useEffect(() => () => worker.current?.terminate(), []);
  function clear() {
    worker.current?.terminate();
    worker.current = null;
    setReading(false);
    setScan(null);
    setHeaderChecked(false);
    setDuplicates([]);
    setError('');
    setAlreadySavedMessage('');
  }
  function start(file?: File) {
    if (!file) return;
    clear();
    if (!window.isSecureContext || !window.Worker || !window.OffscreenCanvas) {
      setError(bg ? 'Използвай актуален браузър и HTTPS връзка.' : 'Use a recent browser and HTTPS.');
      return;
    }
    if (!file.size || file.size > 25 * 1024 * 1024 || !file.type.startsWith('image/')) {
      setError(bg ? 'Избери снимка до 25 MB.' : 'Choose an image up to 25 MB.');
      return;
    }
    setReading(true);
    function fail(reason?: string) {
      clear();
      setError(
        reason === 'markers'
          ? bg
            ? 'Снимай отново с четирите ъглови маркера в кадър.'
            : 'Include all four corner markers.'
          : reason === 'template'
            ? bg
              ? 'Не се чете QR код за SH-1060SE V2. Провери бланката и фокуса.'
              : 'Expected the SH-1060SE V2 QR code. Check the form and focus.'
            : bg
              ? 'Разчитането не успя. Провери връзката и опитай с ясна JPEG или PNG снимка.'
              : 'Scan failed. Check your connection and try a clear JPEG or PNG.'
      );
    }
    try {
      const job = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module' });
      worker.current = job;
      job.onerror = () => {
        if (worker.current === job) fail();
      };
      job.onmessage = ({ data }: MessageEvent<Scan | { error: string }>) => {
        if (worker.current !== job) return;
        if ('error' in data) {
          fail(data.error);
          return;
        }
        job.terminate();
        worker.current = null;
        if (!catalogs.operators.some((o) => o.code === data.header.operator)) data.header.operator = '';
        setReading(false);
        setScan(data);
      };
      job.postMessage({
        file,
        materials: catalogs.materials,
        model: new URL('/ocr/mnist-12.onnx', window.location.origin).href,
      });
    } catch {
      fail();
    }
  }
  const selected = scan?.rows.filter((r) => r.included) ?? [];
  const ready =
    scan &&
    catalogs.operators.some((o) => o.code === scan.header.operator) &&
    validHeader(scan.header) &&
    selected.length > 0 &&
    (!scan.uncertain.length || headerChecked) &&
    selected.every((row) => !invalidFields(row.value).size && (!row.uncertain.length || row.checked));
  function update(line: number, patch: Partial<ReadRow>) {
    setDuplicates([]);
    setError('');
    setScan(
      (old) =>
        old && { ...old, rows: old.rows.map((row) => (row.value.line === line ? { ...row, ...patch } : row)) }
    );
  }
  function setHeader(key: keyof Scan['header'], value: string) {
    setDuplicates([]);
    setError('');
    setHeaderChecked(false);
    setScan((old) => old && { ...old, header: { ...old.header, [key]: value } });
  }
  async function save() {
    if (!ready || !scan || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await importWorksheet(
        {
          ...scan.header,
          sha256: scan.sha256,
          code: template,
          reviewed: true,
          acceptDuplicates: duplicates.length > 0,
          rows: selected.map((row) => row.value),
        },
        session
      );
      if (result.status === 'duplicates') {
        setDuplicates(result.lines);
      } else if (result.status === 'invalidCatalog') {
        setError(
          bg ? 'Провери оператора, машината и материала в каталога.' : 'Check operator, machine and material.'
        );
      } else {
        clear();
        if (result.status === 'saved') {
          onSaved(result.count);
        } else {
          setAlreadySavedMessage(bg ? 'Тази снимка вече е записана.' : 'This image has already been saved.');
        }
        await onRefresh();
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired();
      else if (e instanceof ApiError && e.status === 503) {
        setError(bg ? 'Записът чрез OCR в момента е недостъпен.' : 'OCR import is currently unavailable.');
      }
      else
        setError(
          bg
            ? 'Няма потвърждение за запис. Провери данните и опитай отново.'
            : 'Save not confirmed. Check values and retry.'
        );
    } finally {
      setSaving(false);
    }
  }
  function rowCard({ value: r, uncertain, included, checked }: ReadRow) {
    const invalid = invalidFields(r);
    const warning = uncertain.length > 0 && !checked;
    const state = !included ? 'off' : invalid.size ? 'bad' : warning ? 'warn' : 'ok';
    const statuses = bg
      ? { off: 'Пропуснат', bad: 'Коригирай', warn: 'Провери', ok: 'Готов' }
      : { off: 'Skipped', bad: 'Invalid', warn: 'Review', ok: 'Ready' };
    function edit(changes: Partial<WorksheetRow>) {
      update(r.line, { value: { ...r, ...changes }, checked: false });
    }
    const tone = (key: keyof WorksheetRow) =>
      invalid.has(key) ? 'bad' : uncertain.includes(key) && !checked ? 'warn' : '';
    function field(
      key: 'order' | 'mount' | 'prefix' | 'die' | 'setup' | 'run' | 'items' | 'setupSheets' | 'sheets',
      max: number
    ) {
      const time = key === 'setup' || key === 'run';
      return (
        <label className={tone(key)}>
          {labels[key]}
          <input
            inputMode={key === 'prefix' ? 'text' : 'numeric'}
            value={r[key]}
            maxLength={max}
            aria-invalid={invalid.has(key)}
            placeholder={time ? '00:00' : undefined}
            onChange={(event) => {
              let v = event.target.value.toUpperCase();
              if (time && /^\d{3,4}$/.test(v)) v = v.slice(0, 2) + ':' + v.slice(2);
              edit({ [key]: v, ...(key === 'setup' && { mySetup: !!minutes(v) }) });
            }}
          />
        </label>
      );
    }
    const title = (bg ? 'Ред ' : 'Row ') + r.line;
    return (
      <details key={r.line} className="scan-card" open={included && (warning || !!invalid.size)}>
        <summary>
          <b>{title}</b> <span>{orderNumber(r)}</span>
          <span className={'scan-badge ' + state}>{statuses[state]}</span>
        </summary>
        <Preview blob={scan!.previews[r.line]!} alt={title} />
        <label className="scan-toggle">
          <input
            type="checkbox"
            checked={included}
            onChange={(e) => update(r.line, { included: e.target.checked })}
          />
          {bg ? 'Включи реда' : 'Include row'}
        </label>
        {included && (
          <>
            <div className="scan-grid">
              {field('order', 6)}
              {field('mount', 2)}
              {field('prefix', 1)}
              {field('die', 5)}
              <label className={tone('materialId')}>
                {c.material}
                <select value={r.materialId} onChange={(e) => edit({ materialId: e.target.value })}>
                  <option value="">{bg ? 'Избери материал' : 'Select material'}</option>
                  {catalogs.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={tone('complexity')}>
                {bg ? 'Сложност' : 'Complexity'}
                <select value={r.complexity} onChange={(e) => edit({ complexity: e.target.value })}>
                  <option value="">—</option>
                  <option value="standard">{t.dieComplexityLabels.standard}</option>
                  <option value="complex">{t.dieComplexityLabels.complex}</option>
                </select>
              </label>
              {field('items', 3)}
              {field('setupSheets', 3)}
              {field('setup', 5)}
              {field('sheets', 5)}
              {field('run', 5)}
              <label>
                {c.reportedDuration}
                <strong>{totalTime(r)}</strong>
              </label>
            </div>
            <div className="scan-flags">
              {(['newDie', 'pertinax', 'pallet', 'laminate', 'waste', 'setupOnly', 'mySetup'] as const).map(
                (k) => (
                  <label key={k} className={'scan-toggle ' + tone(k)}>
                    <input type="checkbox" checked={r[k]} onChange={(e) => edit({ [k]: e.target.checked })} />
                    {labels[k]}
                  </label>
                )
              )}
            </div>
            {!!invalid.size && (
              <p className="bad">
                {bg
                  ? 'Провери червените полета. При „Само настр.“ въведи време за подготовка и изчисти тиражните полета.'
                  : 'Check red fields. Setup-only needs setup time and empty production fields.'}
              </p>
            )}
            {!!uncertain.length && (
              <label className="scan-toggle warn">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => update(r.line, { checked: e.target.checked })}
                />
                {bg
                  ? 'Сверих съмнителните полета със снимката'
                  : 'I checked uncertain fields against the image'}
              </label>
            )}
          </>
        )}
      </details>
    );
  }
  const highlight = (field: Field) => (scan?.uncertain.includes(field) && !headerChecked ? 'warn' : '');
  return (
    <section className="scan-panel">
      <div className="scan-bar">
        <div>
          <h2>{bg ? 'Сканирай работен лист' : 'Scan a worksheet'}</h2>
          <a href="/ocr/SH-1060SE-v2.pdf" target="_blank" rel="noopener noreferrer">
            {bg ? 'Бланка за печат' : 'Print worksheet'} · SH-1060SE V2 ↗
          </a>
        </div>
        {!scan && !reading && (
          <div className="scan-actions">
            <input
              hidden
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                start(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              hidden
              ref={gallery}
              type="file"
              accept="image/*"
              onChange={(e) => {
                start(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button type="button" onClick={() => gallery.current?.click()}>
              {bg ? 'От галерията' : 'Choose image'}
            </button>
            <button type="button" className="primary" onClick={() => camera.current?.click()}>
              {bg ? 'Снимай листа' : 'Take photo'}
            </button>
          </div>
        )}
        {(scan || reading) && (
          <button type="button" onClick={clear} disabled={saving}>
            {bg ? 'Отказ' : 'Cancel'}
          </button>
        )}
      </div>
      {reading && <p role="status">{bg ? 'Разчитане на устройството…' : 'Reading on device…'}</p>}
      {!scan && !reading && (
        <p>
          {bg
            ? 'Снимай целия лист с четирите маркера. Снимката остава на устройството.'
            : 'Include all four markers. The photo stays on this device.'}
        </p>
      )}
      {alreadySavedMessage && <strong role="status">{alreadySavedMessage}</strong>}
      {scan && (
        <fieldset disabled={saving}>
          <p>
            {bg
              ? 'Докосни изрезката за увеличение. Отвори всеки ред за преглед и корекции.'
              : 'Tap an image to zoom. Expand rows to review or correct.'}
          </p>
          <Preview
            blob={scan.previews[0]!}
            alt={bg ? 'Дата, смяна и оператор' : 'Date, shift and operator'}
          />
          <div className="scan-grid">
            <label className={highlight('date')}>
              {c.date}
              <input
                type="date"
                value={scan.header.date}
                onChange={(e) => setHeader('date', e.target.value)}
              />
            </label>
            <label className={highlight('operator')}>
              {bg ? 'Оператор' : 'Operator'}
              <select value={scan.header.operator} onChange={(e) => setHeader('operator', e.target.value)}>
                <option value="">—</option>
                {catalogs.operators
                  .filter((o) => ['С.Г.', 'Г.И.'].includes(o.code))
                  .map((o) => (
                    <option key={o.id}>{o.code}</option>
                  ))}
              </select>
            </label>
            <label className={highlight('shift')}>
              {bg ? 'Смяна' : 'Shift'}
              <select value={scan.header.shift} onChange={(e) => setHeader('shift', e.target.value)}>
                <option value="">—</option>
                <option>1</option>
                <option>2</option>
              </select>
            </label>
          </div>
          {!validHeader(scan.header) && (
            <p className="bad">
              {bg ? 'Попълни дата, смяна и оператор.' : 'Enter date, shift and operator.'}
            </p>
          )}
          {offerYear && !headerChecked && (
            <div className="scan-year warn">
              <span>{bg ? 'Провери годината' : 'Check year'} — {date.slice(0, 4)}</span>
              <button type="button" onClick={() => setHeader('date', currentYearDate)}>
                {bg ? 'Използвай ' : 'Use '}{currentYearDate.split('-').reverse().join('.')}
              </button>
            </div>
          )}
          {!!scan.uncertain.length && (
            <label className="scan-toggle warn">
              <input
                type="checkbox"
                checked={headerChecked}
                onChange={(e) => setHeaderChecked(e.target.checked)}
              />
              {bg ? 'Сверих датата, смяната и оператора' : 'I checked the date, shift and operator'}
            </label>
          )}
          {scan.rows.map(rowCard)}
          {!selected.length && (
            <p>
              {bg
                ? 'Няма избрани редове. Отвори ред, за да го включиш.'
                : 'No rows selected. Open a row to include it.'}
            </p>
          )}
          {!!duplicates.length && (
            <div role="alert" className="warn">
              {bg
                ? 'Съвпадение по дата, поръчка и оператор за редове '
                : 'Matching date, order and operator for rows '}
              {duplicates.join(', ')}
              <button type="button" onClick={() => setDuplicates([])}>
                {bg ? 'Върни за преглед' : 'Review'}
              </button>
            </div>
          )}
          <div className="scan-actions">
            <button type="button" className="primary" disabled={!ready || saving} onClick={() => void save()}>
              {saving
                ? bg
                  ? 'Записване…'
                  : 'Saving…'
                : duplicates.length
                  ? bg
                    ? 'Запиши въпреки съвпаденията'
                    : 'Save anyway'
                  : (bg ? 'Запиши всички тиражи' : 'Save all runs') + ' (' + selected.length + ')'}
            </button>
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
    </section>
  );
}
