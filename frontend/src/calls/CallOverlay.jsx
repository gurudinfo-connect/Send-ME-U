import { useEffect, useRef } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useCall, callEngine } from './callEngine';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Full-screen call UI: ringing (incoming), calling (outgoing), in-call, and a short "call ended" note.
export default function CallOverlay() {
  const c = useCall();
  const remoteRef = useRef(null); const localRef = useRef(null);
  useEffect(() => { callEngine.attach(); }, []);
  useEffect(() => { // (re)attach once a socket exists, e.g. right after signing in
    const t = setInterval(() => callEngine.attach(), 3000); return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const v = remoteRef.current; if (!v) return;
    if (v.srcObject !== (c.remote || null)) { v.srcObject = c.remote || null; v.play?.().catch(() => {}); }
  }, [c.remote, c.phase, c.hasRemoteVideo]);
  useEffect(() => {
    const v = localRef.current; if (v && v.srcObject !== (c.local || null)) { v.srcObject = c.local || null; v.play?.().catch(() => {}); }
  }, [c.local, c.phase]);

  if (c.phase === 'idle') return null;
  const showRemote = c.video && c.hasRemoteVideo && c.phase === 'live';
  const sub = c.phase === 'live' ? clock(c.secs) : c.status;
  const incoming = c.phase === 'incoming';
  const ended = c.phase === 'ended';
  return (
    <div className={`call-ov ${showRemote ? 'has-video' : ''}`} role="dialog" aria-label="Call" aria-live="polite">
      {/* the remote element is always mounted: it is what plays the other person's voice */}
      <video ref={remoteRef} className={`call-remote ${showRemote ? '' : 'call-hid'}`} autoPlay playsInline />
      {!showRemote && (
        <div className="call-center">
          <span className={`call-av ${incoming || c.phase === 'outgoing' ? 'pulse' : ''}`}>
            {c.peer?.avatar ? <img src={c.peer.avatar} alt="" /> : <b>{(c.peer?.name || '?').trim().charAt(0).toUpperCase()}</b>}
          </span>
          <h2>{c.peer?.name}</h2>
          <p>{sub}</p>
        </div>
      )}
      {showRemote && <div className="call-top"><b>{c.peer?.name}</b><small>{sub}</small></div>}
      {c.video && c.local && !ended && <video ref={localRef} className={`call-local ${c.camOff ? 'off' : ''}`} muted autoPlay playsInline />}
      {!ended && (
        <div className="call-bar">
          {incoming ? (
            <>
              <button className="call-btn end" aria-label="Decline call" onClick={() => callEngine.decline()}><PhoneOff size={28} /></button>
              <button className="call-btn accept" aria-label="Answer call" onClick={() => callEngine.accept()}>{c.video ? <Video size={28} /> : <Phone size={28} />}</button>
            </>
          ) : (
            <>
              <button className={`call-btn ${c.muted ? 'off' : ''}`} aria-label={c.muted ? 'Unmute' : 'Mute'} onClick={() => callEngine.toggleMute()}>{c.muted ? <MicOff size={24} /> : <Mic size={24} />}</button>
              {c.video && <button className={`call-btn ${c.camOff ? 'off' : ''}`} aria-label={c.camOff ? 'Turn camera on' : 'Turn camera off'} onClick={() => callEngine.toggleCamera()}>{c.camOff ? <VideoOff size={24} /> : <Video size={24} />}</button>}
              <button className="call-btn end" aria-label="End call" onClick={() => callEngine.hangup()}><PhoneOff size={28} /></button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
