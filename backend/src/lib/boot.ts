// MUST be the first import of server.ts. Node runs imports in order, so this stamps the moment the process
// starts loading modules; server.ts then logs how long the rest of the imports took. On a small host (e.g. Render
// free: 0.1 CPU) loading firebase-admin, prisma, sharp, socket.io... can take a long time, and without these lines
// the deploy log goes silent and it looks like the app is hung.
export const bootStartedAt = Date.now();
// eslint-disable-next-line no-console
console.log(`[boot] process started, loading modules (node ${process.version}, pid ${process.pid})`);
