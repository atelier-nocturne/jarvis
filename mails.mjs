// Les mails, lus directement dans l'appli Mail du Mac : aucun connecteur, rien n'est marqué comme lu, rien n'est envoyé.
import { execFile } from 'node:child_process'; import fs from 'node:fs'; import { sans } from './local.mjs'; import { R } from './reglages.mjs';
const BOITES = () => R().boites || {};
/// Le nom affiché de chaque groupe de boîtes (profil : nomsBoites).
export const NOMS = new Proxy({}, { get: (_, k) => R().nomsBoites?.[k], has: (_, k) => !!R().nomsBoites?.[k] });
/// « mes mails » : la boîte principale, et la seconde seulement s'il y a une urgence. Un groupe nommé (ou un de ses mots, profil : alias) : ce groupe. « tous mes mails » : les deux.
export function choix(t) {
  const q = sans(t), l = [], r = R(), B = r.boites || {}, mot = m => { try { return new RegExp(`\\b(?:${sans(m)})\\b`).test(q); } catch { return false; } };
  for (const k of Object.keys(B)) if ([sans(k).replace(/[^a-z0-9 ]/g, '.'), ...(r.alias?.[k] || [])].some(mot)) l.push(k);
  const p = B[r.principal] ? r.principal : Object.keys(B)[0], a = r.aussi !== p && B[r.aussi] ? r.aussi : null, deux = [p, a].filter(Boolean);
  return l.length ? { l } : /\b(tous|toutes|deux|partout|chaque)\b/.test(q) ? { l: deux } : { l: deux, discret: a };
}
const nomDe = k => NOMS[k] || k[0].toUpperCase() + k.slice(1);
export const source = t => { const c = choix(t); return c.l.filter(x => x !== c.discret).map(nomDe).join(' et '); };
const osa = (s, a = [], ms = 45000) => new Promise((ok, no) => execFile('/usr/bin/osascript', ['-e', s, ...a], { timeout: ms, maxBuffer: 4e6 }, (e, o, err) => e ? no(new Error(/-1743|not authori[sz]ed|autoris/i.test(err) ? 'droit' : (err || e.message).slice(0, 200))) : ok(o.replace(/\n$/, ''))));
const LIRE = `on run argv
set A to item 1 of argv
set N to (item 2 of argv) as integer
set C to (item 3 of argv) as integer
set US to ASCII character 31
set RS to ASCII character 30
tell application "Mail"
set noms to name of every account
set adr to email addresses of every account
end tell
set compte to ""
repeat with i from 1 to count of noms
if (item i of adr) contains A then set compte to item i of noms
end repeat
if compte is "" then return "ABSENT"
set trouve to false
repeat with nom in {"INBOX", "Inbox", "Boîte de réception"}
try
set nom to nom as text
tell application "Mail" to set nb to count of messages of mailbox nom of account compte
set trouve to true
exit repeat
end try
end repeat
if not trouve then return "ABSENT"
if nb = 0 then return ""
if nb < N then set N to nb
tell application "Mail" to set {ss, ff, dd, rr, tt} to {subject, sender, date received, read status, message size} of messages 1 thru N of mailbox nom of account compte
set sortie to ""
set depart to current date
repeat with i from 1 to N
set corps to ""
if i ≤ C and (depart - (item i of dd)) < 4 * days and ((current date) - depart) < 7 and (item i of tt) < 800000 then
try
with timeout of 3 seconds
tell application "Mail" to set corps to source of message i of mailbox nom of account compte
end timeout
if (length of corps) > 90000 then set corps to text 1 thru 90000 of corps
end try
end if
set sortie to sortie & (item i of ff) & US & (item i of ss) & US & (((item i of dd) as «class isot») as string) & US & (item i of rr) & US & corps & RS
end repeat
return sortie
end run`;
// Le texte d'un mail brut : la partie « texte », sinon la page HTML sans ses balises. (Demander le texte à Mail prend parfois 30 secondes.)
const octets = (s, cs) => { const b = Buffer.from(s, 'latin1'); try { return new TextDecoder(cs || 'utf-8').decode(b); } catch { return b.toString(); } };
export function clair(src) {
  const part = (s, prof = 0) => { const m = /\r\n\r\n|\n\n|\r\r/.exec(s); if (!m) return {}; const tete = s.slice(0, m.index).replace(/[\r\n]+[ \t]+/g, ' '), corps = s.slice(m.index + m[0].length), h = n => (new RegExp(`^${n}:(.*)$`, 'im').exec(tete.replace(/\r/g, '\n')) || [])[1]?.trim() || '', type = h('content-type') || 'text/plain', lim = /boundary="?([^";]+)"?/i.exec(type)?.[1];
    if (lim && prof < 5) { const o = {}; for (const x of corps.split('--' + lim).slice(1)) { if (x.startsWith('--')) break; const p = part(x.replace(/^[\r\n]+/, ''), prof + 1); o.texte ||= p.texte; o.html ||= p.html; } return o; }
    if (!/^text\/(plain|html)/i.test(type) || /attachment/i.test(h('content-disposition'))) return {}; const enc = h('content-transfer-encoding').toLowerCase(), cs = /charset="?([\w-]+)/i.exec(type)?.[1];
    const t = enc === 'base64' ? octets(Buffer.from(corps.replace(/[^A-Za-z0-9+/]/g, ''), 'base64').toString('latin1'), cs) : enc === 'quoted-printable' ? octets(corps.replace(/=(\r\n|\r|\n)/g, '').replace(/=([0-9A-F]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))), cs) : corps;
    return /html/i.test(type) ? { html: t } : { texte: t }; };
  if (!/^[\w-]+:/m.test(src.slice(0, 300))) return src; const p = part(src); if (p.texte?.trim().length > 40) return p.texte;
  return (p.html || p.texte || '').replace(/<(style|script|head|title)[\s\S]*?(<\/\1>|$)/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&zwnj;|&#8199;|&#847;/gi, ' ').replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(+n); } catch { return ''; } }).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(eacute|egrave|agrave|ccedil|ecirc|rsquo);/g, (_, n) => ({ eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ecirc: 'ê', rsquo: '’' }[n]));
}
const ESSAI = process.env.JARVIS_MAILS;
async function boite(adresse, n, c) {
  if (ESSAI) return JSON.parse(fs.readFileSync(ESSAI, 'utf8'))[adresse] || [];
  const o = await osa(LIRE, [adresse, String(n), String(c)]); if (o === 'ABSENT') return null;
  return o.split('\x1e').filter(x => x.includes('\x1f')).map(x => { const [de, objet, date, lu, corps] = x.split('\x1f'); return { de, objet, date, lu: lu === 'true', corps: clair(corps).replace(/https?:\/\/\S+/g, '').replace(/[\s\u200b-\u200f\u034f\ufeff]+/g, ' ').trim().slice(0, 420) }; });
}
/// Le texte donné à Claude : expéditeur, objet, date et début des mails récents.
export async function lire(t, etape = () => {}) {
  const c = choix(t), B = BOITES(), l = [], absent = []; let texte = '';
  for (const nom of noms(t)) { etape(`Je cherche ${nom}`); const r = await cherche(nom).catch(e => { if (e.message === 'droit') throw e; console.error('recherche', e.message); return null; }); if (!r) continue; l.push(...r); texte += `\n### Recherche « ${nom} » dans toutes les boîtes\n${r.length ? enTexte(r) : 'Aucun mail récent trouvé.'}\n`; }
  for (const g of c.l) { etape(`Je lis ${nomDe(g)}`); for (const a of B[g] || []) { const m = await boite(a, g === c.discret ? 15 : 25, g === c.discret ? 6 : 10); if (!m) { absent.push(a); continue; } l.push(...m.map(x => ({ ...x, boite: a })));
    texte += `\n### ${nomDe(g)} (${a})${g === c.discret ? ', à ne citer que si un mail y attend vraiment une action de l’utilisateur' : ''}\n` + (m.length ? m.map(x => `- ${x.lu ? 'lu' : 'NON LU'} | ${x.date.replace('T', ' ').slice(0, 16)} | ${x.de} | ${x.objet}${x.corps ? `\n  ${x.corps}` : ''}`).join('\n') : 'Boîte vide.') + '\n'; } }
  if (!l.length && absent.length) throw new Error('absent ' + absent[0]); return { texte, l, src: source(t), absent };
}
/// Les adresses que l'appli Mail connaît, pour la fenêtre Réglages
export const adresses = async () => ESSAI ? Object.keys(JSON.parse(fs.readFileSync(ESSAI, 'utf8'))) : [...new Set((await osa(`tell application "Mail" to set l to email addresses of every account\nset r to ""\nrepeat with a in l\nrepeat with x in a\nset r to r & x & linefeed\nend repeat\nend repeat\nreturn r`, [], 15000)).toLowerCase().split('\n').filter(x => x.includes('@')))];
const ECRIRE = `on run argv
tell application "Mail"
set m to make new outgoing message with properties {subject:item 2 of argv, content:item 3 of argv, visible:true}
if item 1 of argv is not "" then tell m to make new to recipient at end of to recipients with properties {address:item 1 of argv}
try
if item 4 of argv is not "" then set sender of m to item 4 of argv
end try
activate
end tell
end run`;
/// Ouvre un brouillon à l'écran. C'est l’utilisateur qui relit et qui envoie.
export const brouillon = (a, objet, corps, de) => ESSAI ? fs.appendFileSync(ESSAI + '.ecrit', JSON.stringify({ a, objet, corps, de }) + '\n') : osa(ECRIRE, [a, objet, corps, de]);
// ---------- Chercher un expéditeur ou un objet dans toutes les boîtes ----------
const CHERCHER = `function run([q,n,z]){const M=Application('Mail'),o=[];for(const c of M.accounts()){if(!c.enabled())continue;let b;for(const x of ['INBOX','Inbox','Boîte de réception']){try{const m=c.mailboxes.byName(x);m.messages.length;b=m;break}catch(e){}}if(!b)continue;try{const l=b.messages.whose({_or:[{sender:{_contains:q}},{subject:{_contains:q}},{sender:{_contains:z}}]})(),a=(c.emailAddresses()||[])[0]||'';for(const m of l.slice(0,+n)){let s='';try{if(m.messageSize()<1500000)s=m.source().slice(0,200000)}catch(e){}o.push({boite:a,de:m.sender(),objet:m.subject(),date:m.dateReceived().toISOString(),lu:m.readStatus(),corps:s})}}catch(e){}}return JSON.stringify(o)}`;
const jxa = (s, a, ms) => new Promise((ok, no) => execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', s, ...a], { timeout: ms, maxBuffer: 2e7 }, (e, o, err) => e ? no(new Error(/-1743|not authori[sz]ed|autoris/i.test(err) ? 'droit' : (err || e.message).slice(0, 200))) : ok(o)));
export async function cherche(mots) {
  if (!mots.trim()) return []; const q = sans(mots), l = ESSAI ? Object.entries(JSON.parse(fs.readFileSync(ESSAI, 'utf8'))).flatMap(([boite, m]) => m.filter(x => sans(x.de + ' ' + x.objet).includes(q) || sans(x.de).includes(q.replace(/ /g, ''))).map(x => ({ ...x, boite }))) : JSON.parse(await jxa(CHERCHER, [mots, '3', mots.replace(/ /g, '')], 60000)).map(m => ({ ...m, date: new Date(m.date).toLocaleString('sv'), corps: clair(m.corps) }));
  return l.sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5).map(m => ({ ...m, corps: String(m.corps || '').replace(/[ \t\u200b-\u200f\u034f\ufeff]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/(https?:\/\/[^\s>)]{60})[^\s>)]*/g, '$1…').trim().slice(0, 2500) }));
}
export const enTexte = l => l.map(x => `- ${x.lu ? 'lu' : 'NON LU'} | boîte ${x.boite} | ${x.date.replace('T', ' ').slice(0, 16)} | ${x.de} | ${x.objet}\n  ${x.corps.replace(/\n/g, '\n  ')}`).join('\n');
/// Les noms cités dans la demande : « réponds à JobTeaser », « le mail de Claire »
export const noms = t => { const l = [...t.matchAll(/(?:^|[^\p{L}])(?:à|a|au|aux|de|du|par|chez)\s+(\p{Lu}[\p{L}\d.&-]+(?:\s+\p{Lu}[\p{L}\d.&-]+)?)/gu)].map(m => m[1]).filter(n => !/^(jarvis|claude|hotmail|gmail|outlook|yahoo|mail|envoyer$|r[ée]pondre$|faire$|[ée]crire$|relire$)/i.test(n) && ![R().nom, ...Object.keys(R().boites || {}), ...Object.values(R().nomsBoites || {})].some(x => x && sans(n).startsWith(sans(x)))); const m = sans(t).match(/\b(?:repon\w+|ecri\w+) (?:a|au|aux) (?:mail de |message de |l'offre de )?([a-z0-9]+(?: [a-z0-9]+)?)/); if (!l.length && m) { const x = m[1].replace(/ (?:que|pour|en|et|sur|avec|car|je|il|elle|la|le|les|de|du|a|au)$/, ''); if (!/^(?:ce|ces|cet|cette|mon|ma|mes|son|sa|ses|la|le|les|un|une|mail|ca)\b/.test(x)) l.push(x); } return [...new Set(l)].slice(0, 2); };
const ENVOYER = ECRIRE.replace('visible:true', 'visible:false').replace('activate\n', 'if not (send m) then error "refus"\n');
/// Envoie un mail. Appelé seulement quand l’utilisateur a cliqué sur « Envoyer » ou dit « envoie-le ».
export const envoie = (a, objet, corps, de) => ESSAI ? fs.appendFileSync(ESSAI + '.envoye', JSON.stringify({ a, objet, corps, de }) + '\n') : osa(ENVOYER, [a, objet, corps, de]);
