import { createRequire } from 'node:module';
const { answer } = createRequire(import.meta.url)('./fixture.cjs');
globalThis.fetch = async (u) => { const [t, b] = answer(String(u)); return new Response(b, { headers: { 'content-type': t } }); };
await import('../../server.ts');
