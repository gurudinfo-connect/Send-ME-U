// Picking a trustworthy GPS fix (pure, no dependencies). The first reading a phone returns is often a cell-tower
// estimate that is kilometres out, so wait for a sharper one and never pass a rough one off as where someone is.
export const GOOD_M = 25;    // stop waiting once we are this sharp
export const MAX_M = 100;    // never share anything rougher than this

export const usable = (p) => !!p && (p.accuracy == null || p.accuracy <= MAX_M);

// `watch(onFix, onError)` starts a location watch and returns a stop function.
export function bestFix(watch, { wait = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    let best = null, stop = null, done = false;
    const finish = (error) => {
      if (done) return;
      done = true; clearTimeout(timer); stop?.();
      if (best) resolve(best); else reject(error || Object.assign(new Error('timeout'), { kind: 'timeout' }));
    };
    const timer = setTimeout(() => finish(), wait);
    stop = watch((p) => {
      if (!best || (p.accuracy ?? Infinity) < (best.accuracy ?? Infinity)) best = p;
      if (p.accuracy != null && p.accuracy <= GOOD_M) finish();
    }, finish);
    if (done) stop?.();
  });
}
