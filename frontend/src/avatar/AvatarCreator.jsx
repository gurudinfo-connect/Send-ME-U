import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Undo2, Redo2 } from 'lucide-react';
import { api, errMsg } from '../services/api';
import { useAuth, useUI } from '../store';
import { kindOf } from '../couple/gender';
import {
  SKIN, HAIR_COLORS, LIPS, SHADOWS, BODY, ITEMS, HAIRS, OUTFITS,
  defaultConfig, fitConfig, figureSVG, avatarPngBlob, ownedKindsFor,
} from './avatarArt';
import './avatar.css';

const TABS = [['style', 'Style'], ['hair', 'Hair'], ['makeup', 'Makeup'], ['face', 'Face'], ['body', 'Body'], ['closet', 'Closet']];
const CHIPS = [['discover', 'Discover'], ['tops', 'Tops'], ['bottoms', 'Bottoms'], ['shoes', 'Shoes'], ['outfits', 'Outfits']];
const CHIP_KIND = { tops: 'top', bottoms: 'bottom', shoes: 'shoes' };
const KIND_LABEL = { top: 'top', bottom: 'bottom', shoes: 'shoe' };
const GENDER_LABEL = { men: 'men', women: 'women' };

const keyFor = (uid) => `smu_avatar_${uid}`;
const closetKey = (uid) => `smu_avatar_closet_${uid}`;
const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };

// small pictures used on the cards
const full = (c) => figureSVG(c, { view: '60 0 280 560', size: 120 });
const bust = (c) => figureSVG(c, { view: '96 8 208 200', size: 112 });

export default function AvatarCreator() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const notify = useUI((s) => s.notify);
  const uid = user?.id || 'me';
  const startGender = kindOf(user?.gender) === 'her' ? 'women' : 'men';

  const [cfg, setCfg] = useState(() => {
    const saved = readJSON(keyFor(uid), null);
    const g = saved?.gender || startGender;
    return fitConfig(saved || defaultConfig(g), g);
  });
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [tab, setTab] = useState('style');
  const [chip, setChip] = useState('discover');
  const [busy, setBusy] = useState(false);
  const [owned, setOwned] = useState(() => readJSON(closetKey(uid), null)
    || { men: ownedKindsFor('men'), women: ownedKindsFor('women') });

  useEffect(() => { localStorage.setItem(closetKey(uid), JSON.stringify(owned)); }, [owned, uid]);

  const g = cfg.gender;
  const ownedOf = (kind) => owned[g]?.[kind] || [];

  // every change is an undo step
  const change = (patch) => {
    const merged = { ...cfg, ...(typeof patch === 'function' ? patch(cfg) : patch) };
    setPast((p) => [...p.slice(-49), cfg]);
    setFuture([]);
    setCfg(fitConfig(merged, merged.gender));
  };
  const undo = () => { if (!past.length) return; setFuture((f) => [cfg, ...f]); setCfg(past[past.length - 1]); setPast((p) => p.slice(0, -1)); };
  const redo = () => { if (!future.length) return; setPast((p) => [...p, cfg]); setCfg(future[0]); setFuture((f) => f.slice(1)); };

  const addOwned = (kind, id, gender = g) => setOwned((o) => {
    const list = o[gender]?.[kind] || [];
    if (list.includes(id)) return o;
    return { ...o, [gender]: { ...o[gender], [kind]: [...list, id] } };
  });
  const wear = (kind, id) => { change({ [kind]: id }); addOwned(kind, id); };

  const setGender = (next) => {
    if (next === g) return;
    const d = defaultConfig(next);
    setPast((p) => [...p.slice(-49), cfg]);
    setFuture([]);
    setCfg(fitConfig({ ...cfg, gender: next, hair: d.hair, top: d.top, bottom: d.bottom, shoes: d.shoes, beard: d.beard }, next));
  };

  const close = () => (window.history.state && window.history.state.idx > 0 ? nav(-1) : nav('/profile', { replace: true }));

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await avatarPngBlob(cfg, 512);
      const updated = await api.uploadAvatar(new File([blob], 'avatar.png', { type: 'image/png' }));
      setUser({ ...user, ...(updated || {}) });
      localStorage.setItem(keyFor(uid), JSON.stringify(cfg));
      notify('Avatar saved');
      nav('/profile', { replace: true });
    } catch (e) {
      notify(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const preview = useMemo(() => figureSVG(cfg, { bg: true, view: '0 0 400 560' }), [cfg]);

  return (
    <div className="avc" role="dialog" aria-modal="true" aria-label="Create your avatar">
      <section className="avc-stage">
        <div className="avc-top">
          <button type="button" className="avc-round" aria-label="Close" onClick={close}><X size={22} /></button>
          <div className="avc-gender" role="radiogroup" aria-label="Avatar style">
            {[['men', 'Men'], ['women', 'Women']].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={g === id} className={g === id ? 'on' : ''} onClick={() => setGender(id)}>{label}</button>
            ))}
          </div>
          <button type="button" className="avc-save" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
        <div className="avc-figure" dangerouslySetInnerHTML={{ __html: preview }} />
        <div className="avc-side">
          <button type="button" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={20} /></button>
          <button type="button" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={20} /></button>
        </div>
      </section>

      <section className="avc-sheet">
        <nav className="avc-tabs" role="tablist" aria-label="Avatar options">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <div className="avc-panel">
          {tab === 'style' && (
            <StylePanel g={g} cfg={cfg} chip={chip} setChip={setChip} wear={wear} change={change} addOwned={addOwned} />
          )}
          {tab === 'hair' && <HairPanel g={g} cfg={cfg} change={change} />}
          {tab === 'makeup' && <MakeupPanel cfg={cfg} change={change} />}
          {tab === 'face' && <FacePanel g={g} cfg={cfg} change={change} />}
          {tab === 'body' && <BodyPanel cfg={cfg} change={change} />}
          {tab === 'closet' && (
            <ClosetPanel g={g} cfg={cfg} ownedOf={ownedOf} wear={wear} onFindMore={(kind) => { setTab('style'); setChip(kind === 'top' ? 'tops' : kind === 'bottom' ? 'bottoms' : 'shoes'); }} />
          )}
        </div>
      </section>
    </div>
  );
}

function Card({ on, onClick, art, name, sub, badge, label }) {
  return (
    <button type="button" className={`avc-card ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on} aria-label={label || name}>
      {badge && <span className="avc-badge">{badge}</span>}
      <div className="avc-mini" dangerouslySetInnerHTML={{ __html: art }} />
      <b>{name}</b>
      {sub && <small>{sub}</small>}
    </button>
  );
}

function StylePanel({ g, cfg, chip, setChip, wear, change, addOwned }) {
  const outfits = OUTFITS[g];
  const applyOutfit = (o) => {
    change({ top: o.top, bottom: o.bottom, shoes: o.shoes, hair: o.hair, hairColor: o.hairColor });
    addOwned('top', o.top); addOwned('bottom', o.bottom); addOwned('shoes', o.shoes);
  };
  const outfitArt = (o) => full({ ...cfg, top: o.top, bottom: o.bottom, shoes: o.shoes, hair: o.hair, hairColor: o.hairColor });

  return (
    <>
      <div className="avc-chips" role="tablist" aria-label="Style categories">
        {CHIPS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={chip === id} className={chip === id ? 'on' : ''} onClick={() => setChip(id)}>{label}</button>
        ))}
      </div>

      {chip === 'discover' && (
        <>
          <div className="avc-banner">
            <h3>{g === 'women' ? 'Bold, soft and everyday' : 'Clean, bold and everyday'}</h3>
            <p>{g === 'women' ? 'Looks for every day and every night' : 'Looks for work, weekends and everything between'}</p>
            <button type="button" onClick={() => setChip('outfits')}>See collection</button>
          </div>
          <div className="avc-h">Top outfits <button type="button" onClick={() => setChip('outfits')}>See all</button></div>
          <div className="avc-grid">
            {outfits.slice(0, 3).map((o) => (
              <Card key={o.name} name={o.name} art={outfitArt(o)} onClick={() => applyOutfit(o)} />
            ))}
          </div>
        </>
      )}

      {chip === 'outfits' && (
        <div className="avc-grid">
          {outfits.map((o) => (
            <Card key={o.name} name={o.name} art={outfitArt(o)} onClick={() => applyOutfit(o)} />
          ))}
        </div>
      )}

      {(chip === 'tops' || chip === 'bottoms' || chip === 'shoes') && (
        <div className="avc-grid">
          {ITEMS[CHIP_KIND[chip]].filter((i) => i.g.includes(g)).map((i) => (
            <Card
              key={i.id}
              name={i.name}
              art={full({ ...cfg, [CHIP_KIND[chip]]: i.id })}
              on={cfg[CHIP_KIND[chip]] === i.id}
              badge={cfg[CHIP_KIND[chip]] === i.id ? 'On' : null}
              onClick={() => wear(CHIP_KIND[chip], i.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

function HairPanel({ g, cfg, change }) {
  return (
    <>
      <div className="avc-group"><span>Hairstyle</span>
        <div className="avc-grid">
          {HAIRS[g].map((h) => (
            <Card key={h.id} name={h.name} art={bust({ ...cfg, hair: h.id })} on={cfg.hair === h.id} onClick={() => change({ hair: h.id })} />
          ))}
        </div>
      </div>
      <div className="avc-group"><span>Hair colour</span>
        <div className="avc-swatches">
          {HAIR_COLORS.map((col, i) => (
            <button key={col} type="button" aria-label={`Hair colour ${i + 1}`} aria-pressed={cfg.hairColor === i} className={cfg.hairColor === i ? 'on' : ''} style={{ background: col }} onClick={() => change({ hairColor: i })} />
          ))}
        </div>
      </div>
    </>
  );
}

function MakeupPanel({ cfg, change }) {
  return (
    <>
      <div className="avc-group"><span>Lipstick</span>
        <div className="avc-swatches">
          {LIPS.map((col, i) => (
            <button key={i} type="button" aria-label={col ? `Lipstick ${i}` : 'No lipstick'} aria-pressed={cfg.lip === i} className={`${cfg.lip === i ? 'on' : ''} ${col ? '' : 'none'}`} style={col ? { background: col } : undefined} onClick={() => change({ lip: i })}>{col ? '' : '∅'}</button>
          ))}
        </div>
      </div>
      <div className="avc-group"><span>Eyeshadow</span>
        <div className="avc-swatches">
          {SHADOWS.map((col, i) => (
            <button key={i} type="button" aria-label={col ? `Eyeshadow ${i}` : 'No eyeshadow'} aria-pressed={cfg.shadow === i} className={`${cfg.shadow === i ? 'on' : ''} ${col ? '' : 'none'}`} style={col ? { background: col } : undefined} onClick={() => change({ shadow: i })}>{col ? '' : '∅'}</button>
          ))}
        </div>
      </div>
      <div className="avc-group">
        <button type="button" className="avc-toggle" aria-pressed={!!cfg.blush} onClick={() => change({ blush: !cfg.blush })}>
          Blush <i aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

function Options({ label, value, options, onChange }) {
  return (
    <div className="avc-group"><span>{label}</span>
      <div className="avc-opts" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function FacePanel({ g, cfg, change }) {
  return (
    <>
      <div className="avc-group"><span>Skin tone</span>
        <div className="avc-swatches">
          {SKIN.map((col, i) => (
            <button key={col} type="button" aria-label={`Skin tone ${i + 1}`} aria-pressed={cfg.skin === i} className={cfg.skin === i ? 'on' : ''} style={{ background: col }} onClick={() => change({ skin: i })} />
          ))}
        </div>
      </div>
      <Options label="Eyes" value={cfg.eyes} onChange={(v) => change({ eyes: v })} options={[['dot', 'Round'], ['almond', 'Almond']]} />
      <Options label="Brows" value={cfg.brows} onChange={(v) => change({ brows: v })} options={[['thin', 'Thin'], ['thick', 'Bold']]} />
      <Options label="Expression" value={cfg.mouth} onChange={(v) => change({ mouth: v })} options={[['smile', 'Smile'], ['grin', 'Grin'], ['neutral', 'Neutral']]} />
      <Options label="Glasses" value={cfg.glasses} onChange={(v) => change({ glasses: v })} options={[['none', 'None'], ['round', 'Round'], ['square', 'Square']]} />
      {g === 'men' && (
        <Options label="Beard" value={cfg.beard} onChange={(v) => change({ beard: v })} options={[['none', 'Clean'], ['stubble', 'Stubble'], ['beard', 'Beard']]} />
      )}
    </>
  );
}

function BodyPanel({ cfg, change }) {
  return (
    <div className="avc-grid">
      {Object.values(BODY).map((b) => (
        <Card key={b.id} name={b.label} art={full({ ...cfg, body: b.id })} on={cfg.body === b.id} onClick={() => change({ body: b.id })} />
      ))}
    </div>
  );
}

function ClosetPanel({ g, cfg, ownedOf, wear, onFindMore }) {
  const sections = [['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Shoes']];
  return (
    <>
      {sections.map(([kind, title]) => {
        const ids = ownedOf(kind);
        const items = ITEMS[kind].filter((i) => ids.includes(i.id) && i.g.includes(g));
        return (
          <div className="avc-group" key={kind}>
            <div className="avc-h">My {title.toLowerCase()} ({items.length})</div>
            <div className="avc-grid">
              {items.map((i) => (
                <Card key={i.id} name={i.name} art={full({ ...cfg, [kind]: i.id })} on={cfg[kind] === i.id} badge={cfg[kind] === i.id ? 'On' : null} onClick={() => wear(kind, i.id)} />
              ))}
              <button type="button" className="avc-card" onClick={() => onFindMore(kind)} aria-label={`Find more ${KIND_LABEL[kind]}s`}>
                <div className="avc-mini" style={{ display: 'grid', placeItems: 'center', height: 150, fontSize: 30 }}>+</div>
                <b>Find more</b>
              </button>
            </div>
          </div>
        );
      })}
      {!ownedOf('top').length && <p className="avc-empty">Your closet is empty. Find more {GENDER_LABEL[g]} clothes in Style.</p>}
    </>
  );
}
