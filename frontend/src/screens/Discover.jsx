import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronLeft, Plus, Check, X, MapPin, MessageCircle } from 'lucide-react';
import { CategoryIcon3D, Heart3D } from '../components/Discover3DIcons';
import { Avatar, Modal, Button, ErrorState, Empty, Skeleton, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';

const CATS = ['Travel', 'Music', 'Movies', 'Fitness', 'Food', 'Books'];

export default function Discover() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [cat, setCat] = useState(null);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [all, setAll] = useState(false);
  const [added, setAdded] = useState({});
  const [profile, setProfile] = useState(null);
  const people = useAsync(() => api.people({ interest: cat, q }), [cat, q]);
  const list = (people.data || []).filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  const shown = all || cat || q ? list : list.slice(0, 2);

  const goBack = () => (window.history.state?.idx > 0 ? nav(-1) : nav('/home', { replace: true }));
  const message = async (p) => {
    try { const c = await api.createConversation({ name: p.name, avatar: p.avatar, userId: p.id }); setProfile(null); nav(`/chats/${c.id}`); }
    catch (e) { notify(errMsg(e)); }
  };

  const act = async (kind, p) => {
    try {
      kind === 'follow' ? await api.follow(p.id) : await api.addFriend(p.id);
      setAdded((a) => ({ ...a, [`${kind}${p.id}`]: true })); notify(kind === 'follow' ? `Following ${p.name}` : `Request sent to ${p.name}`);
    } catch (e) { notify(errMsg(e)); }
  };

  return (
    <div className="screen">
      <header className="app-header d3-header">
        <button className="d3-back" aria-label="Back" onClick={goBack}><ChevronLeft size={24} strokeWidth={2.6} /></button>
        {searching ? (
          <label className="input" style={{ flex: 1, height: 42, borderRadius: 999 }}><Search size={16} /><input autoFocus placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} /><button aria-label="Close search" onClick={() => { setSearching(false); setQ(''); }}><X size={16} /></button></label>
        ) : (<><div className="title">Discover</div><button className="icon-btn d3-search" aria-label="Search" onClick={() => setSearching(true)}><Search size={21} /></button></>)}
      </header>
      <div className="scroll">
        <div className="hero-card d3-hero" role="button" tabIndex={0} onClick={() => { setAll(true); setCat(null); notify('Showing people with similar interests'); }} onKeyDown={(e) => e.key === 'Enter' && (setAll(true), setCat(null))}>
          <i className="d3-orb o1" /><i className="d3-orb o2" /><i className="d3-spark s1" /><i className="d3-spark s2" />
          <div className="d3-hero-copy">
            <h2 className="h2">Find People</h2>
            <p>with Similar Interests</p>
          </div>
          <span className="d3-hero-art"><Heart3D size={96} /></span>
        </div>
        <div className="cat-grid">
          {CATS.map((n) => (
            <button key={n} className={`cat ${cat === n ? 'sel' : ''}`} onClick={() => setCat(cat === n ? null : n)} aria-pressed={cat === n}>
              <CategoryIcon3D name={n} size={72} />{n}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '4px 0 10px' }}>
          <h3 className="h2" style={{ fontSize: 17 }}>Trending People</h3>
          <button className="link" style={{ fontSize: 13 }} onClick={() => setAll(!all)}>{all ? 'Show less' : 'View All'}</button>
        </div>
        {people.loading && <div className="people-grid"><Skeleton h={250} /><Skeleton h={250} /></div>}
        {people.error && <ErrorState message={people.error} onRetry={people.reload} />}
        {!people.loading && !people.error && shown.length === 0 && <Empty title="No one found" text="Try another interest or search." />}
        <div className="people-grid">
          {shown.map((p) => {
            const on = added[`follow${p.id}`];
            return (
              <div key={p.id} className="card person d3-person">
                <div className="d3-banner" aria-hidden="true"><i /><i /></div>
                <button className="d3-pic" onClick={() => setProfile(p)} aria-label={`Open ${p.name}'s profile`}>
                  <span className="d3-pic-ring"><Avatar src={p.avatar} size={78} /></span>
                </button>
                <b className="d3-name">{p.name}</b>
                {p.distance && <span className="d3-dist"><MapPin size={12} />{p.distance}</span>}
                {!!p.interests?.length && <div className="d3-tags">{p.interests.slice(0, 2).map((t) => <em key={t}>{t}</em>)}</div>}
                <div className="d3-actions">
                  <button className={`add-btn d3-follow ${on ? 'done' : ''}`} onClick={() => act('follow', p)} aria-label={`Follow ${p.name}`}>
                    {on ? <><Check size={16} strokeWidth={3} /> Following</> : <><Plus size={16} strokeWidth={3} /> Follow</>}
                  </button>
                  <button className="d3-msg" onClick={() => message(p)} aria-label={`Message ${p.name}`}><MessageCircle size={17} /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Modal open={!!profile} onClose={() => setProfile(null)}>
        {profile && (
          <div className="center">
            <Avatar src={profile.avatar} size={96} ring />
            <h3 className="h2" style={{ marginTop: 10 }}>{profile.name}</h3>
            <p className="muted">{profile.distance} · {profile.interests.join(', ')}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
              <Button onClick={() => act('follow', profile)}>{added[`follow${profile.id}`] ? 'Following' : 'Follow'}</Button>
              <Button variant="outline" onClick={() => act('friend', profile)}>{added[`friend${profile.id}`] ? 'Requested' : 'Add friend'}</Button>
            </div>
            <Button variant="login" style={{ marginTop: 10 }} onClick={() => message(profile)}>Message</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
