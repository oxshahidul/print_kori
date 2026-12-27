import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileUp,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { PIN_PATTERN, changeAdminPin } from '../lib/auth';
import { createBackupFile, readBackupFile } from '../lib/backup';
import { downloadBlob, formatBytes } from '../lib/format';

function SecretPin({ id, label, value, onChange, autoComplete = 'off', error = false }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={8}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 8))}
          placeholder="4–8 digits"
          className={`input h-11 pr-11 font-bold tracking-[0.22em] placeholder:text-xs placeholder:font-medium placeholder:tracking-normal ${
            error ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''
          }`}
          aria-invalid={error}
        />
        <button
          type="button"
          onClick={() => setShow((current) => !current)}
          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
        >
          {show ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

function PasswordField({ id, value, onChange, placeholder, autoComplete = 'off', invalid = false }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`input h-11 pr-11 ${invalid ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''}`}
        aria-invalid={invalid}
      />
      <button
        type="button"
        onClick={() => setShow((current) => !current)}
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export default function AdminBackup({ authInfo, onAuthChange }) {
  const { documents, photos, orders, pricing, restoreBackupData } = useApp();
  const toast = useToast();

  // Change PIN state
  const [pinForm, setPinForm] = useState({ current: '', next: '', confirm: '' });
  const [pinError, setPinError] = useState('');
  const [pinSuccess, setPinSuccess] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  // Export state
  const [exportPass, setExportPass] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);

  // Restore state
  const restoreInputRef = useRef(null);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restorePass, setRestorePass] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [decrypting, setDecrypting] = useState(false);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const backupSize = useMemo(() => {
    const docsBytes = documents.reduce((sum, doc) => sum + (Number(doc.size) || 0), 0);
    const photosBytes = photos.reduce((sum, photo) => sum + (Number(photo.size) || 0), 0);
    return {
      documents: documents.length,
      photos: photos.length,
      orders: orders.length,
      bytes: docsBytes + photosBytes,
    };
  }, [documents, photos, orders]);

  const updatePin = (key, value) => {
    setPinForm((current) => ({ ...current, [key]: value }));
    if (pinError) setPinError('');
    if (pinSuccess) setPinSuccess(false);
  };

  const handlePinSubmit = async (event) => {
    event.preventDefault();
    if (pinBusy) return;
    setPinError('');
    setPinSuccess(false);

    if (!pinForm.current) {
      setPinError('Enter your current PIN.');
      return;
    }
    if (!PIN_PATTERN.test(pinForm.next)) {
      setPinError('New PIN must be 4 to 8 digits (numbers only).');
      return;
    }
    if (pinForm.next === pinForm.current) {
      setPinError('New PIN must be different from your current PIN.');
      return;
    }
    if (pinForm.next !== pinForm.confirm) {
      setPinError('The new PIN and confirmation do not match.');
      return;
    }

    setPinBusy(true);
    try {
      const result = await changeAdminPin(pinForm.current, pinForm.next, authInfo);
      if (result.ok) {
        onAuthChange?.(result.auth);
        setPinForm({ current: '', next: '', confirm: '' });
        setPinSuccess(true);
        toast.success('Admin PIN updated. Use your new PIN next time you unlock.');
      } else {
        setPinError(result.error || 'Could not update your PIN.');
      }
    } catch (error) {
      setPinError(error?.message || 'Could not update your PIN. Please try again.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExportError('');
    if (exportPass.length < 6) {
      setExportError('Create a backup password with at least 6 characters.');
      return;
    }
    setExporting(true);
    try {
      const result = await createBackupFile({ documents, orders, photos, pricing }, exportPass);
      downloadBlob(result.blob, result.filename);
      toast.success(
        `Encrypted backup downloaded · ${result.summary.documents} document${
          result.summary.documents === 1 ? '' : 's'
        }, ${result.summary.photos} photo${result.summary.photos === 1 ? '' : 's'}, ${
          result.summary.orders
        } order${result.summary.orders === 1 ? '' : 's'}.`,
      );
      setExportPass('');
    } catch (error) {
      setExportError(error?.message || 'Could not create the backup. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreFile = (event) => {
    const file = event.target.files?.[0] || null;
    setRestoreFile(file);
    setRestoreError('');
  };

  const handleDecrypt = async () => {
    if (decrypting) return;
    setRestoreError('');
    if (!restoreFile) {
      setRestoreError('Choose a backup file first.');
      return;
    }
    if (restorePass.length < 6) {
      setRestoreError('Enter the backup password (at least 6 characters).');
      return;
    }
    setDecrypting(true);
    try {
      const payload = await readBackupFile(restoreFile, restorePass);
      setPendingRestore(payload);
    } catch (error) {
      setRestoreError(error?.message || 'Could not read this backup.');
    } finally {
      setDecrypting(false);
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore || restoring) return;
    setRestoring(true);
    try {
      await restoreBackupData(pendingRestore);
      toast.success(
        `Backup restored · ${pendingRestore.documents.length} document${
          pendingRestore.documents.length === 1 ? '' : 's'
        }, ${pendingRestore.photos.length} photo${pendingRestore.photos.length === 1 ? '' : 's'} and ${
          pendingRestore.orders.length
        } order${pendingRestore.orders.length === 1 ? '' : 's'} are back.`,
      );
      setPendingRestore(null);
      setRestoreFile(null);
      setRestorePass('');
      setRestoreError('');
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    } catch (error) {
      toast.error(error?.message || 'Could not restore this backup.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
      {/* Left column: PIN + privacy */}
      <div className="space-y-5">
        <section className="card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Admin PIN
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">
                This PIN guards the admin dashboard on this device. Choose 4 to 8 digits that only
                you know.
              </p>
            </div>
          </div>

          {authInfo?.isDefault && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-3.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-amber-800">
                You are still using the default PIN{' '}
                <strong className="font-mono font-extrabold">2580</strong>. Set your own PIN below
                to keep the console private.
              </p>
            </div>
          )}

          <form onSubmit={handlePinSubmit} noValidate className="mt-5 space-y-4">
            <SecretPin
              id="pin-current"
              label="Current PIN"
              value={pinForm.current}
              onChange={(value) => updatePin('current', value)}
              autoComplete="current-password"
              error={Boolean(pinError)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SecretPin
                id="pin-new"
                label="New PIN"
                value={pinForm.next}
                onChange={(value) => updatePin('next', value)}
                autoComplete="new-password"
                error={Boolean(pinError)}
              />
              <SecretPin
                id="pin-confirm"
                label="Confirm new PIN"
                value={pinForm.confirm}
                onChange={(value) => updatePin('confirm', value)}
                autoComplete="new-password"
                error={Boolean(pinError)}
              />
            </div>

            {pinError && (
              <p
                role="alert"
                className="flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {pinError}
              </p>
            )}
            {pinSuccess && (
              <p
                role="status"
                className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                PIN updated. Keep it somewhere safe — you will need it next time you unlock.
              </p>
            )}

            <button type="submit" className="btn btn-primary h-11" disabled={pinBusy}>
              {pinBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Updating PIN…
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Update PIN
                </>
              )}
            </button>
          </form>

          <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            Only a salted PBKDF2 hash of your PIN is saved — never the PIN itself.
          </p>
        </section>

        <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">How your data stays private</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>• Documents, photos, orders and prices live in this browser&apos;s IndexedDB.</li>
                <li>• Nothing is uploaded to a cloud server, and there are no accounts to create.</li>
                <li>• Backups are encrypted on this device with AES-256-GCM before download.</li>
                <li>• The admin console locks whenever you close this browser tab.</li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Right column: encrypted backup */}
      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
            <HardDrive className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">
              Encrypted backup
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Keep a private copy of your documents, photos, orders and prices. The backup file is
              locked with a password you choose, so you can safely store it on a drive or in your
              own private cloud folder.
            </p>
          </div>
        </div>

        {/* Export */}
        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
              Step 1 · Download backup
            </p>
            <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200">
              AES-256
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-slate-500">
            {backupSize.documents} document{backupSize.documents === 1 ? '' : 's'} ·{' '}
            {backupSize.photos} photo{backupSize.photos === 1 ? '' : 's'} · {backupSize.orders} order
            {backupSize.orders === 1 ? '' : 's'} · {formatBytes(backupSize.bytes)} of files
          </p>

          <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <PasswordField
                id="backup-password"
                value={exportPass}
                onChange={(value) => {
                  setExportPass(value);
                  if (exportError) setExportError('');
                }}
                placeholder="Create a backup password (6+ characters)"
                autoComplete="new-password"
                invalid={Boolean(exportError)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary h-11 shrink-0"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Encrypting…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download backup
                </>
              )}
            </button>
          </div>
          {exportError && (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-600">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {exportError}
            </p>
          )}
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
            You will need this password to restore the backup. It is never stored anywhere and
            cannot be recovered.
          </p>
        </div>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-100" />
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            or restore
          </span>
          <span className="h-px flex-1 bg-slate-100" />
        </div>

        {/* Restore */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
            Step 2 · Restore a backup
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Restoring replaces all current documents, photos, orders and prices with what is inside
            the backup file.
          </p>

          <input
            ref={restoreInputRef}
            id="restore-file"
            type="file"
            accept=".mspbackup,.json,application/json"
            className="sr-only"
            onChange={handleRestoreFile}
          />
          <label
            htmlFor="restore-file"
            className={`mt-3.5 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 transition ${
              restoreFile
                ? 'border-blue-300 bg-blue-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-blue-300 hover:bg-blue-50/40'
            }`}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200">
              <FileUp className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-800">
                {restoreFile ? restoreFile.name : 'Choose backup file'}
              </span>
              <span className="block truncate text-[11px] text-slate-400">
                {restoreFile
                  ? `${formatBytes(restoreFile.size)} · click to choose a different file`
                  : '.mspbackup file exported from My Smart Print'}
              </span>
            </span>
          </label>

          <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <PasswordField
                id="restore-password"
                value={restorePass}
                onChange={(value) => {
                  setRestorePass(value);
                  if (restoreError) setRestoreError('');
                }}
                placeholder="Backup password"
                autoComplete="off"
                invalid={Boolean(restoreError)}
              />
            </div>
            <button
              type="button"
              className="btn btn-secondary h-11 shrink-0"
              onClick={handleDecrypt}
              disabled={decrypting}
            >
              {decrypting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Checking…
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Restore backup
                </>
              )}
            </button>
          </div>
          {restoreError && (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-600">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {restoreError}
            </p>
          )}
        </div>

        <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
          Backups are optional. The app works completely offline — there is no cloud account or
          server involved.
        </p>
      </section>

      {pendingRestore && (
        <ConfirmDialog
          title="Restore this backup?"
          tone="warning"
          message={
            <>
              This backup contains{' '}
              <strong className="font-semibold text-slate-700">
                {pendingRestore.documents.length} document
                {pendingRestore.documents.length === 1 ? '' : 's'}
              </strong>
              ,{' '}
              <strong className="font-semibold text-slate-700">
                {pendingRestore.photos.length} photo
                {pendingRestore.photos.length === 1 ? '' : 's'}
              </strong>{' '}
              and{' '}
              <strong className="font-semibold text-slate-700">
                {pendingRestore.orders.length} order
                {pendingRestore.orders.length === 1 ? '' : 's'}
              </strong>
              . Restoring replaces <strong className="font-semibold text-slate-700">all</strong>{' '}
              current documents, photos, orders and prices on this device. This cannot be undone.
            </>
          }
          confirmLabel="Replace & restore"
          loading={restoring}
          onConfirm={confirmRestore}
          onClose={() => !restoring && setPendingRestore(null)}
        />
      )}
    </div>
  );
}
