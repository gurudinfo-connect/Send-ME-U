// Shrinks a phone video BEFORE it is uploaded. A 7-second clip from a modern phone camera is often 30-80 MB (4K / 60 fps);
// that is what drops on a mobile connection. Re-recording it at 720p / ~2.5 Mbps makes it 1-3 MB. Runs in real time
// (a 7 s clip takes about 7 s). Anything that goes wrong returns the ORIGINAL file, so this can never block a post.
const PICK = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const COMPRESS_ABOVE_BYTES = 8 * 1024 * 1024;

export async function compressVideoForUpload(file, { maxSide = 1280, bitrate = 2_500_000, onProgress } = {}) {
  try {
    if (!file || !/^video\//.test(file.type || '') || file.size < COMPRESS_ABOVE_BYTES) return { file, durationS: null };
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return { file, durationS: null };
    const mimeType = PICK.find((m) => MediaRecorder.isTypeSupported(m));
    if (!mimeType) return { file, durationS: null };

    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
      await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('cannot decode')); setTimeout(() => no(new Error('metadata timeout')), 15000); });
      const dur = v.duration;
      if (!Number.isFinite(dur) || dur <= 0 || dur > 180 || !v.videoWidth) return { file, durationS: null };
      const k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
      const w = Math.max(2, Math.round((v.videoWidth * k) / 2) * 2), h = Math.max(2, Math.round((v.videoHeight * k) / 2) * 2);
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      const stream = canvas.captureStream(30);
      try { (v.captureStream?.() || v.mozCaptureStream?.())?.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch { /* silent clip is better than none */ }
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 96_000 });
      const chunks = []; rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      const done = new Promise((ok) => { rec.onstop = ok; });
      let raf = 0; const draw = () => { ctx.drawImage(v, 0, 0, w, h); if (onProgress && dur) onProgress(Math.min(99, Math.round((v.currentTime / dur) * 100))); raf = requestAnimationFrame(draw); };
      rec.start(500); await v.play(); draw();
      await new Promise((ok) => { v.onended = ok; setTimeout(ok, dur * 1000 + 8000); });
      cancelAnimationFrame(raf); if (rec.state !== 'inactive') rec.stop(); await done;
      const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
      if (!blob.size || blob.size >= file.size) return { file, durationS: Math.round(dur) };
      const ext = blob.type === 'video/mp4' ? 'mp4' : 'webm';
      return { file: new File([blob], `reel.${ext}`, { type: blob.type }), durationS: Math.round(dur) };
    } finally { v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  } catch { return { file, durationS: null }; }
}
