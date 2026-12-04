import fs from 'node:fs';
const read = (p) => Object.fromEntries((fs.existsSync(p) ? fs.readFileSync(p,'utf8') : '').split(/\r?\n/).filter(x => /^[A-Z_]+=/.test(x)).map(l => { const i=l.indexOf('=');return [l.slice(0,i), l.slice(i+1).trim()]; }));
const env = {...read('.env'), ...read('.env.production')};
const errors=[];
if(env.VITE_USE_MOCK !== 'false') errors.push('VITE_USE_MOCK must be false');
if(!/^https:\/\//.test(env.VITE_API_BASE_URL||'') || /REPLACE_|localhost|127\.0\.0\.1/.test(env.VITE_API_BASE_URL||'')) errors.push('Set HTTPS production VITE_API_BASE_URL');
if(!/^https:\/\//.test(env.VITE_SOCKET_URL||'') || /REPLACE_|localhost/.test(env.VITE_SOCKET_URL||'')) errors.push('Set HTTPS production VITE_SOCKET_URL');
if(errors.length){ console.error('Release configuration failed:\n'+errors.map(e=>' - '+e).join('\n'));process.exit(1); }
console.log('Production frontend configuration checks passed (not a full security audit).');
