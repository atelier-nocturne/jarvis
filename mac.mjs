// Le pont entre Claude et Jarvis : Claude appelle un outil, Jarvis le fait sur le Mac. Rien n'est décidé ici.
import readline from 'node:readline'; import { OUTILS } from './outils.mjs';
const { JARVIS_PONT: url, JARVIS_CLE: cle } = process.env, dit = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
readline.createInterface({ input: process.stdin }).on('line', async l => {
  let m; try { m = JSON.parse(l); } catch { return; } const { id, method, params: p } = m; if (id === undefined) return;
  if (method === 'initialize') return dit({ id, result: { protocolVersion: p.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'mac', version: '1' } } });
  if (method === 'ping') return dit({ id, result: {} }); if (method === 'tools/list') return dit({ id, result: { tools: OUTILS } });
  if (method !== 'tools/call') return dit({ id, error: { code: -32601, message: 'inconnu' } });
  try { const r = await (await fetch(url, { method: 'POST', headers: { 'x-jarvis': '1' }, body: JSON.stringify({ cle, nom: p.name, args: p.arguments || {} }) })).json(); dit({ id, result: { content: [{ type: 'text', text: r.texte || 'Échec : Jarvis n’a pas répondu.' }], isError: !!r.rate || !r.texte } }); }
  catch (e) { dit({ id, result: { content: [{ type: 'text', text: 'Échec : ' + e.message }], isError: true } }); }
}).on('close', () => process.exit(0));
