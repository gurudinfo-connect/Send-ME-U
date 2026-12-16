import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { AppHeader, Button, Modal, Toggle } from '../components/ui';
import { api, errMsg, USE_MOCK } from '../services/api';
import { useAuth, useUI } from '../store';
import { pickGoogleAccount } from '../services/googleAuth';
import { cryptoSupported, decryptJson, deriveKey, encryptJson, forgetKey, hasKey, makeCheck, newSalt, setKey, unlock } from '../services/backupCrypto';

/* ---------- helpers ---------- */
const fmtBytes = (n = 0) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
const fmtWhen = (d) => { const x = new Date(d); return Number.isNaN(x.getTime()) ? '' : `${x.toLocaleDateString([], { month: 'long', day: 'numeric' })}, ${x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; };
const FREQ = [{ v: 'off', label: 'Off' }, { v: 'daily', label: 'Daily' }, { v: 'weekly', label: 'Weekly' }, { v: 'monthly', label: 'Monthly' }];

// Google accounts the person has picked for backups, remembered on this phone (per Send ME/U user): { list: [emails], sel: email }
const acctKey = (id) => `backup-account:${id || 'me'}`;
const loadAccts = (id) => { try { const v = JSON.parse(localStorage.getItem(acctKey(id)) || 'null'); return { list: Array.isArray(v?.list) ? v.list : [], sel: v?.sel || '' }; } catch { return { list: [], sel: '' }; } };
const saveAccts = (id, v) => { try { localStorage.setItem(acctKey(id), JSON.stringify(v)); } catch { /* storage full or blocked */ } };

function Shell({ title, children }) {
  return (
    <div className="screen yp">
      <AppHeader back fallback="/you/chats" title={title} />
      <div className="scroll yp-scroll">{children}</div>
    </div>
  );
}
function Row({ title, sub, right, onClick, danger }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`yp-row ${danger ? 'danger' : ''}`} type={onClick ? 'button' : undefined} onClick={onClick}>
      <span className="yp-t"><b>{title}</b>{sub != null && sub !== '' && <small>{sub}</small>}</span>{right}
    </Tag>
  );
}
const SwitchRow = ({ title, sub, on, onChange }) => (
  <div className="yp-row" onClick={(e) => { if (!e.target.closest('button')) onChange(!on); }}>
    <span className="yp-t"><b>{title}</b>{sub && <small>{sub}</small>}</span>
    <Toggle on={!!on} onChange={onChange} label={title} />
  </div>
);

/* ---------- backup engine (shared by the page and the automatic backups) ---------- */
export async function performBackup(status, includeVideos) {
  if (status?.e2e?.enabled) {
    if (!hasKey()) throw new Error('LOCKED');
    const snap = await api.backupExport(includeVideos);
    const bytes = await encryptJson(snap);
    return api.backupUpload(bytes, { chats: snap.chatCount, messages: snap.messageCount, mediaBytes: snap.mediaBytes, includeVideos });
  }
  return api.backupNow({ includeVideos });
}

function useBackupStatus() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setStatus(await api.backupStatus()); setError(''); } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return { status, error, reload };
}

// Runs in the background: backs up when it is due (Settings → Chats → Chat backup → Automatic backups)
export function AutoBackup() {
  const freq = useUI((s) => s.settings.backupFreq) || 'off';
  const busy = useRef(false);
  useEffect(() => {
    if (USE_MOCK || freq === 'off') return undefined;
    const tick = async () => {
      if (busy.current || !navigator.onLine) return;
      const { settings } = useUI.getState();
      if (navigator.connection?.type === 'cellular' && !settings.backupMobile) return; // wait for Wi-Fi unless mobile data is allowed
      busy.current = true;
      try {
        const st = await api.backupStatus();
        if (st.due && !(st.e2e?.enabled && !hasKey())) await performBackup(st, !!settings.backupVideos);
      } catch { /* try again at the next check */ } finally { busy.current = false; }
    };
    const first = setTimeout(tick, 15000); const t = setInterval(tick, 30 * 60 * 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [freq]);
  return null;
}

/* ---------- Chat backup ---------- */
export function ChatBackupPage() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const settings = useUI((s) => s.settings); const setSetting = useUI((s) => s.setSetting); const notify = useUI((s) => s.notify);
  const { status, error, reload } = useBackupStatus();
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null); // freq | acct | pw | e2e | e2eOff | delete | restore
  // which Google account the person wants shown as the backup account (the signed-in account is the default)
  const [accts, setAccts] = useState(() => loadAccts(user?.id));
  const [picking, setPicking] = useState(false);
  const defaultEmail = user?.email || '';
  const acctList = [...new Set([defaultEmail, ...accts.list].filter(Boolean))];
  const acctSel = acctList.includes(accts.sel) ? accts.sel : defaultEmail;
  const chooseAcct = (email) => { const v = { list: acctList, sel: email }; setAccts(v); saveAccts(user?.id, v); setSheet(null); notify('Backup account changed'); };
  const addAcct = async () => {
    if (picking) return; setPicking(true);
    try { const a = await pickGoogleAccount(); chooseAcct(a.email); }
    catch (e) { const m = errMsg(e); if (!/cancel|closed|popup|12501|dismiss|no credential/i.test(m)) notify(m); }
    finally { setPicking(false); }
  };
  const [intent, setIntent] = useState(null); // what to do once the password is right: 'backup' | 'restore'
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [pwErr, setPwErr] = useState('');

  const b = status?.backup; const e2e = status?.e2e;
  const freq = settings.backupFreq || 'off';
  const closePw = () => { setSheet(null); setPw(''); setPw2(''); setPwErr(''); };

  const runBackup = async () => {
    setBusy(true);
    try { await performBackup(status, !!settings.backupVideos); notify('Backup finished'); await reload(); }
    catch (e) { if (e.message === 'LOCKED') { setIntent('backup'); setSheet('pw'); } else notify(errMsg(e)); }
    finally { setBusy(false); }
  };
  const runRestore = async () => {
    setBusy(true);
    try {
      let r;
      if (b?.encrypted) {
        if (!hasKey()) { setIntent('restore'); setSheet('pw'); return; }
        const snap = await decryptJson(await api.backupData(true));
        const chats = (snap.chats || []).map((c) => ({ id: c.id, from: c.from }));
        const ids = (snap.chats || []).flatMap((c) => (c.messages || []).map((m) => m.id));
        r = { restoredChats: 0, restoredMessages: 0 };
        for (let i = 0; i === 0 || i < ids.length; i += 5000) {
          const part = await api.backupRestore({ ...(i === 0 ? { chats } : {}), messageIds: ids.slice(i, i + 5000) });
          r.restoredChats += part.restoredChats || 0; r.restoredMessages += part.restoredMessages || 0;
        }
      } else r = await api.backupRestore({});
      window.dispatchEvent(new Event('smu:chats-changed'));
      notify(r.restoredChats || r.restoredMessages ? `Restored ${r.restoredChats} ${r.restoredChats === 1 ? 'chat' : 'chats'} and ${r.restoredMessages} ${r.restoredMessages === 1 ? 'message' : 'messages'}` : 'Your chats are already up to date');
    } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };
  const submitPassword = async () => {
    setPwErr('');
    try { await unlock(pw, e2e.salt, e2e.check); } catch (e) { return setPwErr(e.message); }
    const next = intent; closePw(); setIntent(null);
    if (next === 'backup') runBackup(); else if (next === 'restore') runRestore();
  };
  const enableE2E = async () => {
    if (pw.length < 8) return setPwErr('Use at least 8 characters');
    if (pw !== pw2) return setPwErr('The two passwords are different');
    setBusy(true);
    try {
      const salt = newSalt(); const key = await deriveKey(pw, salt);
      await api.backupE2E({ enabled: true, salt, check: await makeCheck(key) });
      setKey(key); closePw(); await reload(); notify('End-to-end encrypted backup is on. Back up again to use it.');
    } catch (e) { setPwErr(errMsg(e)); } finally { setBusy(false); }
  };
  const disableE2E = async () => {
    setBusy(true);
    try { await api.backupE2E({ enabled: false }); forgetKey(); setSheet(null); await reload(); notify('End-to-end encrypted backup is off'); }
    catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };
  const removeBackup = async () => {
    setBusy(true);
    try { await api.deleteBackup(); setSheet(null); await reload(); notify('Backup deleted'); } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Shell title="Chat backup">
      <section className="yp-sec">
        <h3 className="yp-h">Backup settings</h3>
        <p className="yp-note" style={{ marginTop: 0 }}>Back up your chats and media to the cloud so you don’t lose them when you get a new phone.</p>
        <div className="bk-last">
          {b ? <><div>Last backup: <b>{fmtWhen(b.createdAt)}</b></div><div>Size: <b>{fmtBytes(b.totalBytes)}</b>{b.encrypted && <span className="bk-tag"><Lock size={12} /> Encrypted</span>}</div></> : <div>{status ? 'No backup yet' : error || 'Loading…'}</div>}
        </div>
        <button type="button" className="bk-btn" disabled={busy || !status} onClick={runBackup}>{busy ? 'Working…' : 'Back up'}</button>
      </section>

      <section className="yp-sec">
        <Row title="Backup account" sub={acctSel || 'Your Send ME/U account'} onClick={() => setSheet('acct')} right={<ChevronRight size={18} />} />
        <Row title="Manage cloud storage" sub={status ? `${fmtBytes(status.usedBytes)} of ${fmtBytes(status.quotaBytes)} used` : ''} onClick={() => nav('/you/cloud-storage')} right={<ChevronRight size={18} />} />
        <Row title="Automatic backups" sub={FREQ.find((f) => f.v === freq)?.label} onClick={() => setSheet('freq')} />
        <SwitchRow title="Back up over mobile data" on={settings.backupMobile} onChange={(v) => setSetting('backupMobile', v)} />
        <SwitchRow title="Include videos in chats" sub={status ? fmtBytes(status.videoBytes) : ''} on={settings.backupVideos} onChange={(v) => setSetting('backupVideos', v)} />
      </section>

      <section className="yp-sec">
        <h3 className="yp-h">End-to-end encryption</h3>
        <p className="yp-note" style={{ marginTop: 0 }}>For added security, you can protect your backup with end-to-end encryption. Only your password can open it, and we can’t reset it.</p>
        <button type="button" className="yp-row" disabled={!cryptoSupported() || !status} onClick={() => { setPw(''); setPw2(''); setPwErr(''); setSheet(e2e?.enabled ? 'e2eOff' : 'e2e'); }}>
          <span className="yp-ic"><ShieldCheck size={22} /></span>
          <span className="yp-t"><b>End-to-end encrypted backup</b><small className={e2e?.enabled ? 'set' : ''}>{e2e?.enabled ? 'On' : 'Off'}</small></span>
        </button>
      </section>

      <section className="yp-sec">
        <h3 className="yp-h">Your backup</h3>
        <p className="yp-note" style={{ marginTop: 0 }}>Restore brings back chats you cleared and messages you deleted for yourself since the last backup. Messages are never sent to anyone again.</p>
        <Row title="Restore from backup" sub={b ? `From ${fmtWhen(b.createdAt)}` : 'No backup to restore'} onClick={b ? () => setSheet('restore') : undefined} />
        <Row title="Delete backup" sub="Free up your cloud storage" danger onClick={b ? () => setSheet('delete') : undefined} />
      </section>

      <Modal open={sheet === 'acct'} onClose={() => setSheet(null)} title="Choose account">
        <p className="yp-note" style={{ marginTop: 0 }}>Pick the Google account to use for your chat backup.</p>
        <div role="radiogroup" aria-label="Backup account">
          {acctList.map((email) => (
            <button key={email} type="button" role="radio" aria-checked={email === acctSel} className={`mx-radio ${email === acctSel ? 'on' : ''}`} onClick={() => chooseAcct(email)}>
              <span className="dot">{email === acctSel && <i />}</span><span className="grow"><b>{email}</b>{email === defaultEmail && <small className="muted" style={{ display: 'block' }}>Your Send ME/U account</small>}</span>
            </button>
          ))}
        </div>
        <button type="button" className="yh-act" disabled={picking} onClick={addAcct}><Plus size={22} />{picking ? 'Opening…' : 'Choose another Google account'}</button>
      </Modal>

      <Modal open={sheet === 'freq'} onClose={() => setSheet(null)} title="Automatic backups">
        <div role="radiogroup" aria-label="Automatic backups">
          {FREQ.map((f) => (
            <button key={f.v} type="button" role="radio" aria-checked={f.v === freq} className={`mx-radio ${f.v === freq ? 'on' : ''}`} onClick={() => { setSetting('backupFreq', f.v); setSheet(null); }}>
              <span className="dot">{f.v === freq && <i />}</span><span className="grow"><b>{f.label}</b></span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={sheet === 'pw'} onClose={closePw} title="Backup password">
        <p className="muted" style={{ marginBottom: 10 }}>Enter the password you chose for your encrypted backup.</p>
        <label className="input"><input type="password" autoFocus placeholder="Backup password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitPassword()} /></label>
        {pwErr && <p className="bk-err" role="alert">{pwErr}</p>}
        <Button style={{ marginTop: 12 }} disabled={!pw} onClick={submitPassword}>Continue</Button>
      </Modal>

      <Modal open={sheet === 'e2e'} onClose={closePw} title="Create a backup password">
        <p className="muted" style={{ marginBottom: 10 }}>Your chats are locked on this phone before they are uploaded. <b>If you forget this password, your backup cannot be restored.</b> Turning this on replaces your current backup, so back up again afterwards.</p>
        <label className="input" style={{ marginBottom: 8 }}><input type="password" autoFocus placeholder="Password (8 or more characters)" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="input"><input type="password" placeholder="Confirm password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enableE2E()} /></label>
        {pwErr && <p className="bk-err" role="alert">{pwErr}</p>}
        <Button style={{ marginTop: 12 }} loading={busy} onClick={enableE2E}>Turn on</Button>
      </Modal>

      <Modal open={sheet === 'e2eOff'} onClose={() => setSheet(null)} title="Turn off encrypted backup?">
        <p className="muted" style={{ marginBottom: 16 }}>Your current backup will be deleted. Your next backup will not be end-to-end encrypted.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={disableE2E}>Turn off</Button>
        </div>
      </Modal>

      <Modal open={sheet === 'delete'} onClose={() => setSheet(null)} title="Delete backup?">
        <p className="muted" style={{ marginBottom: 16 }}>Your chats on this account are not affected. Only the saved backup is deleted.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={removeBackup}>Delete</Button>
        </div>
      </Modal>

      <Modal open={sheet === 'restore'} onClose={() => setSheet(null)} title="Restore from backup?">
        <p className="muted" style={{ marginBottom: 16 }}>Chats you cleared and messages you deleted for yourself since {b ? fmtWhen(b.createdAt) : 'the backup'} will come back.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button onClick={() => { setSheet(null); runRestore(); }}>Restore</Button>
        </div>
      </Modal>
    </Shell>
  );
}

/* ---------- Cloud storage ---------- */
export function CloudStoragePage() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const { status, error, reload } = useBackupStatus();
  const [ask, setAsk] = useState(false);
  const b = status?.backup;
  const pct = status ? Math.min(100, Math.round((status.usedBytes / status.quotaBytes) * 100)) : 0;
  const remove = async () => { try { await api.deleteBackup(); setAsk(false); await reload(); notify('Backup deleted'); } catch (e) { notify(errMsg(e)); } };
  return (
    <Shell title="Cloud storage">
      <section className="yp-sec">
        <h3 className="yp-h">Backup storage</h3>
        <div className="bk-meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
        <p className="yp-note" style={{ marginTop: 8 }}>{status ? `${fmtBytes(status.usedBytes)} of ${fmtBytes(status.quotaBytes)} used` : error || 'Loading…'}</p>
      </section>
      <section className="yp-sec">
        <Row title="Chat backup" sub={b ? `${fmtBytes(b.sizeBytes)} · ${b.chatCount} chats, ${b.messageCount} messages` : 'No backup yet'} onClick={() => nav('/you/chat-backup')} right={<ChevronRight size={18} />} />
        {b && <Row title="Photos and videos in the backup" sub={`${fmtBytes(b.mediaBytes)} (kept in your media storage, not counted above)`} />}
        {b && <Row title="Last backup" sub={fmtWhen(b.createdAt)} />}
        {b && <Row title="Delete backup" sub="Free up your cloud storage" danger onClick={() => setAsk(true)} right={<Trash2 size={18} />} />}
      </section>
      <Modal open={ask} onClose={() => setAsk(false)} title="Delete backup?">
        <p className="muted" style={{ marginBottom: 16 }}>Your chats on this account are not affected. Only the saved backup is deleted.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setAsk(false)}>Cancel</Button>
          <Button variant="danger" onClick={remove}>Delete</Button>
        </div>
      </Modal>
    </Shell>
  );
}

/* ---------- Transfer chats ---------- */
export function TransferChatsPage() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const { status } = useBackupStatus();
  const b = status?.backup;
  const saveFile = async () => {
    if (!b) return notify('Back up your chats first');
    try {
      const enc = !!b.encrypted; const data = await api.backupData(enc);
      const blob = new Blob([enc ? data : JSON.stringify(data)], { type: enc ? 'application/octet-stream' : 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = enc ? 'sendmeu-chats.smubackup' : 'sendmeu-chats.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      notify('Backup file saved');
    } catch (e) { notify(errMsg(e)); }
  };
  return (
    <Shell title="Transfer chats">
      <section className="yp-sec">
        <h3 className="yp-h">Move to a new phone</h3>
        <ol className="bk-steps">
          <li>Back up your chats on this phone.</li>
          <li>Install Send ME/U on your new phone and sign in with the same account. Your chats, groups and settings are already waiting there.</li>
          <li>Open Chats → Chat backup → Restore from backup to bring back anything you had cleared or deleted.</li>
        </ol>
        <button type="button" className="bk-btn" onClick={() => nav('/you/chat-backup')}>Back up now</button>
      </section>
      <section className="yp-sec">
        <Row title="Save a backup file" sub={b ? `Download your latest backup (${fmtBytes(b.totalBytes)}) to keep a copy of your own` : 'You have no backup yet'} onClick={saveFile} />
      </section>
    </Shell>
  );
}
