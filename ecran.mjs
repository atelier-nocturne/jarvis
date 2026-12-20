// Voir l'écran de l’utilisateur : une photo, réduite, envoyée à Claude, jamais gardée sur le Mac.
import { execFile } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const prog = (c, a, ms = 8000) => new Promise(ok => execFile(c, a, { timeout: ms }, (e, o) => ok(e ? null : o.trim()))), jxa = f => prog('/usr/bin/osascript', ['-l', 'JavaScript', '-e', `ObjC.import('CoreGraphics'); $.${f}()`]);
let vu = null; /// Le Mac nous laisse-t-il voir l'écran ? Vérifié toutes les dix secondes au plus.
export async function droitEcran() { if (process.env.JARVIS_ECRAN !== undefined) return !!process.env.JARVIS_ECRAN; if (!vu || Date.now() - vu.t > 1e4) vu = { t: Date.now(), p: jxa('CGPreflightScreenCaptureAccess').then(x => x === 'true' || x === '1') }; return vu.p; }
export const demandeEcran = () => jxa('CGRequestScreenCaptureAccess');
export async function ecran() {
  if (process.env.JARVIS_ECRAN) return fs.readFileSync(process.env.JARVIS_ECRAN).toString('base64'); if (!await droitEcran()) return null;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-')), f = path.join(d, crypto.randomUUID() + '.jpg');
  try { await prog('/usr/sbin/screencapture', ['-x', '-m', '-t', 'jpg', f]); if (!fs.existsSync(f)) return null; await prog('/usr/bin/sips', ['-Z', '1500', f]); return fs.readFileSync(f).toString('base64'); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
