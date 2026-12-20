import { joue, commande, cherche as morceau, souvenir, artistes } from './musique.mjs'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn, execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { simple, planner, sans, versClaude, raccourci } from './local.mjs'; import * as C from './claude.mjs'; import * as M from './mails.mjs'; import { R, regle } from './reglages.mjs'; import { outil, annulable } from './outils.mjs'; import dns from 'node:dns/promises'; import { iso } from '../planner-2027/public/parse.js'; import * as Q from './plus.mjs'; import { droitEcran, demandeEcran } from './ecran.mjs'; import * as N from './navigateur.mjs'; import { scanne } from './candidatures.mjs';
const ICI = path.dirname(fileURLToPath(import.meta.url)), PORT = +process.env.JARVIS_PORT || 4779, DATA = process.env.JARVIS_DATA || path.join(ICI, 'data'), SONS = path.join(DATA, 'sons'); fs.mkdirSync(SONS, { recursive: true });
const P = planner(process.env.JARVIS_PLANNER || 'http://localhost:4778'), V = path.join(ICI, 'voix');
// ---------- Voix ----------
function moteur(script) { // un programme Python à part, chargé au réveil, qui s'arrête seul après quelques minutes
  const o = { py: null, pret: null, num: 0, att: new Map() };
  o.reveille = () => {
    if (o.py) return o.pret; let tampon = Buffer.alloc(0), ok; const att = o.att;
    const p = o.py = spawn(path.join(V, 'env/bin/python'), [path.join(V, script)], { env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin', HF_HOME: path.join(V, 'hf'), HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', TOKENIZERS_PARALLELISM: 'false', JARVIS_GARDE: String(R().garde || 10) }, stdio: ['pipe', 'pipe', process.env.JARVIS_BAVARD ? 'inherit' : 'ignore'] });
    o.pret = new Promise(r => ok = r); p.stdin.on('error', () => {});
    p.stdout.on('data', d => { tampon = Buffer.concat([tampon, d]); while (tampon.length >= 8) { const i = tampon.readUInt32LE(0), n = tampon.readUInt32LE(4); if (tampon.length < 8 + n) break; const b = tampon.subarray(8, 8 + n); tampon = tampon.subarray(8 + n); if (!i) { ok(true); continue; } const a = att.get(i); if (!a) continue; n ? a.son(Buffer.from(b)) : (att.delete(i), a.fin(true)); } });
    const mort = () => { if (o.py === p) o.py = null; ok(false); for (const [i, a] of att) if (a.p === p) { att.delete(i); a.fin(false); } }; p.on('error', mort); p.on('close', mort); return o.pret;
  };
  o.dit = x => o.py?.stdin.write(JSON.stringify(x) + '\n'); return o;
}
const VX = moteur('voix.py'), OR = moteur('oreille.py'), SANS = process.env.JARVIS_SANS_OREILLE;
// La phrase relue par Whisper. Trop long, vide ou inventé : on garde la dictée d'Apple.
const lectures = new Map(), NOM = /^.{0,12}?\b(?:jarvis|jarvie|jarvi|jarby|jarvy|gervais|djarvis)\b[\s,.!?]*/i, FAUX = /sous-titr|amara\.org|merci d.avoir regard|on parle à jarvis/i;
function relit(id, son, hz) { if (SANS || son.length < hz) return; OR.reveille(); const i = ++OR.num, l = []; lectures.set(id, new Promise(ok => { const t = setTimeout(() => { OR.att.delete(i); ok(''); }, 9000); OR.att.set(i, { p: OR.py, son: b => l.push(b), fin: () => { clearTimeout(t); const x = Buffer.concat(l).toString().trim(); ok(FAUX.test(x) ? '' : x.replace(NOM, '').trim()); } }); OR.dit({ id: i, hz, son: son.toString('base64') }); })); setTimeout(() => lectures.delete(id), 20000).unref(); }
const fichier = t => path.join(SONS, crypto.createHash('sha1').update('british1' + t).digest('hex') + '.pcm');
const serre = b => { const a = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1))); let i = 0, j = a.length; while (i < j && Math.abs(a[i]) < 350) i++; while (j > i && Math.abs(a[j - 1]) < 350) j--; return Buffer.from(a.buffer.slice(Math.max(0, i - 960) * 2, Math.min(a.length, j + 1920) * 2)); }; // sans les blancs du début et de la fin : il répond plus vite
async function parle(t, son, req) { // son(morceau) au fil de l'eau ; les phrases courtes sont gardées pour être instantanées
  if (process.env.JARVIS_SILENCE) { son(Buffer.alloc(24000)); return true; } // essais : une demi-seconde de silence
  const f = fichier(t); if (fs.existsSync(f)) { son(serre(fs.readFileSync(f))); return true; }
  if (!await VX.reveille() || !VX.py) return false; const { att } = VX, i = ++VX.num, l = []; let coupe = false;
  const r = await new Promise(fin => { att.set(i, { son: b => { l.push(b); son(b); }, fin, p: VX.py }); VX.dit({ id: i, texte: t }); req?.on('close', () => { if (att.has(i)) { coupe = true; att.delete(i); VX.dit({ coupe: i }); fin(false); } }); });
  if (r && !coupe && t.length < 70 && l.length) fs.writeFileSync(f, Buffer.concat(l)); return r;
}
const fixes = () => ['Oui ?', 'C’est noté.', 'C’est coché.', 'C’est annulé.', 'C’est noté. Bien joué.', 'Je n’ai rien à annuler.', 'C’est retenu.', 'C’est oublié.', 'Combien de temps ?', 'Comme ça ?', 'Je ne trouve pas cette tâche.', 'Voilà.', 'J’ai besoin de ton accord.', 'C’est envoyé.', 'C’est prêt dans Claude. Tu n’as plus qu’à l’envoyer.', 'Je n’ai pas compris. Redis-le moi.', 'Il faut d’abord me relier à ton compte Claude.', 'Pas d’internet. Vérifie ton Wi-Fi, puis redemande-moi.', 'Planner 2027 est fermé. Ouvre-le, puis redemande-moi.', ...Object.values(C.ACCORD), ...((n) => n ? [`Oui, ${n} ?`, `Dites-moi, ${n}.`, `${n}, j’ai ta réponse.`] : ['Dis-moi.', 'J’ai ta réponse.'])(R().nom)];
let fabrique = false; const prepare = async () => { if (fabrique || process.env.JARVIS_SANS_VOIX) return; fabrique = true; try { if (fixes().some(t => !fs.existsSync(fichier(t)))) for (const t of fixes()) await parle(t, () => {}); } finally { fabrique = false; } };
// ---------- Demandes ----------
// Ouvrir : seulement des adresses web, l'appli Claude, une appli ou un fichier choisis ici. La page ne reçoit qu'un numéro, jamais l'adresse.
const ACTIONS = new Map(); let na = 0;
const ouvre = o => { const a = o.url ? /^(https|claude|spotify|x-apple\.systempreferences):/.test(o.url) ? [...(o.app ? ['-a', o.app] : []), o.url] : null : o.fichier ? [o.fichier] : o.app ? ['-a', o.app] : null; if (!a) return; if (process.env.JARVIS_OUVRE) return fs.appendFileSync(process.env.JARVIS_OUVRE, JSON.stringify(a) + '\n'); spawn('/usr/bin/open', a, { stdio: 'ignore' }).on('error', () => {}); };
const action = (nom, o) => { ACTIONS.set(++na, o); ACTIONS.delete(na - 30); return { nom, id: na }; };
// Une demande confiée à Claude : ce qu'il peut faire pendant qu'elle tourne, et les accords que l’utilisateur donne d'un clic.
const PONTS = new Map(), ACCORDS = new Map();
function ouvrePont(texte, ecris, signal) {
  const cle = crypto.randomUUID(), x = { P, texte, ecris, dossier: C.JARVIS, ouvre, faits: [], vus: new Set(), accords: new Set(), prive: false, brouillon: null, fichier: null, defaire: annulable(), file: Promise.resolve(),
    demande: q => x.file = x.file.then(() => new Promise(ok => { const id = crypto.randomUUID(), fin = v => { clearTimeout(t); ACCORDS.delete(id); ok(v); }, t = setTimeout(fin, 6e5, null); if (signal.aborted) return fin(null); signal.addEventListener('abort', () => fin(null), { once: true }); ACCORDS.set(id, fin); ecris({ etape: 'J’attends ton accord' }); ecris({ accord: { ...q, id } }); })) };
  PONTS.set(cle, x); return { x, ferme: () => PONTS.delete(cle), pont: { cle, url: `http://localhost:${PORT}/outil`, lu: () => x.prive = true, prive: () => x.prive, agi: () => x.faits.length > 0 || !!x.fichier || x.accords.size > 0 } };
}
// Le mail affiché à l'écran : il part seulement si l’utilisateur clique sur Envoyer, ou dit « envoie-le ». Une seule fois.
let pret = null; const ROBOT = /no-?_?reply|ne-?pas-?repondre|donotreply|notifications?@|mailer-daemon/i;
function carteMail(r) { const b = r.brouillon, peut = b.a && !ROBOT.test(b.a) && !/\[[^\]]+\]/.test(b.corps + b.objet); b.t = Date.now(); pret = peut ? b : null; r.titre = b.a ? `Pour ${b.a}`.slice(0, 60) : r.titre; r.texte = `${b.de ? `De : ${b.de}\n` : ''}Objet : ${b.objet}\n\n${b.corps}`; r.copie = b.corps; r.lignes = []; r.src = 'Mail'; r.actions = [...(peut ? [action('Envoyer', { envoi: b })] : []), action('Modifier dans Mail', { brouillon: b })]; }
async function poste(b) { if (b.parti) return { titre: 'Déjà envoyé', dit: ['Ce mail est déjà parti.'], court: true }; b.parti = true; pret = null; try { await M.envoie(b.a, b.objet, b.corps, b.de); return { titre: 'Mail envoyé', dit: ['C’est envoyé.'], court: true }; } catch (e) { console.error('envoi', e.message); return e.message === 'droit' ? cause({ erreur: 'droit' }) : bloc('Envoi pas confirmé', 'Mail n’a pas confirmé l’envoi. Regarde dans tes messages envoyés avant de recommencer.', action('Ouvrir Mail', { app: 'Mail' })); } }
// Quand ça bloque : on vérifie ce qui est vérifiable, puis on dit la cause et quoi faire. Aucun token.
const enLigne = () => process.env.JARVIS_HORS_LIGNE ? false : Promise.race([dns.lookup('api.anthropic.com').then(() => true, () => false), new Promise(r => setTimeout(r, 3000, false))]);
const RELIER = 'https://claude.ai/settings/connectors', pref = v => 'x-apple.systempreferences:com.apple.preference.security?' + v, bloc = (titre, dit, ...actions) => ({ echec: true, titre, dit: [dit], actions });
async function cause(r, texte) {
  const encore = { nom: 'Réessayer', dit: texte };
  if (r.erreur === 'droit') return bloc('Mail ne m’est pas ouvert', 'Ton Mac m’empêche de lire Mail. Active Mail sous mon nom dans les réglages.', action('Ouvrir les réglages', { url: pref('Privacy_Automation') }));
  if (r.erreur === 'ecran') { demandeEcran(); return bloc('Je ne vois pas ton écran', 'Ton Mac m’empêche de voir l’écran. Active Jarvis dans la page qui s’ouvre, puis redemande-moi.', action('Ouvrir les réglages', { url: pref('Privacy_ScreenCapture') })); }
  if (r.erreur === 'page') return permission(N.panne(r.page));
  if (r.erreur === 'copie') return bloc('Rien de copié', 'Tu n’as rien copié. Copie le texte, puis redemande-moi.', encore);
  if (r.erreur === 'mail') return r.absent ? bloc('Boîte absente de Mail', `${r.absent} n’est pas dans l’appli Mail. Ajoute ce compte dans Mail, ou change l’adresse dans mes réglages.`, action('Ouvrir Mail', { app: 'Mail' })) : bloc('L’appli Mail ne répond pas', 'Mail ne m’a pas répondu à temps. Ouvre-la, attends qu’elle ait fini de charger, puis redemande-moi.', action('Ouvrir Mail', { app: 'Mail' }), encore);
  if (!await enLigne()) return bloc('Pas d’internet', 'Pas d’internet. Vérifie ton Wi-Fi, puis redemande-moi.', encore);
  if (r.erreur === 'connexion') return { echec: true, titre: 'Relie-moi à Claude', dit: ['Il faut d’abord me relier à ton compte Claude.'], connecter: true };
  if (r.erreur === 'limite') { const l = await C.limites(), p = l?.filter(x => x.p >= 95).sort((a, b) => b.semaine - a.semaine)[0]; return bloc('Limite Claude atteinte', `${p ? `Tu as utilisé toute ta limite ${p.semaine ? 'de la semaine' : 'de cinq heures'}.${p.quand ? ` Elle repart ${p.quand}.` : ''}` : 'Ton abonnement Claude a atteint sa limite.'} Tâches, agenda et recherches marchent toujours.`); }
  if (r.erreur === 'outil') { const n = /Search Console/.test(r.src) ? 'Windsor.ai' : r.src, ok = (await C.services()).includes(n); return ok ? bloc(`${r.src} n’a pas répondu`, `Je suis bien relié à ${r.src}, mais il n’a rien renvoyé. Réessaie. Si ça recommence, relie-le à nouveau dans Claude.`, encore, action('Voir mes services', { url: RELIER })) : bloc(`Pas relié à ${r.src}`, `Je ne suis pas relié à ${r.src}${n !== r.src ? `. Ça passe par ${n}` : ''}. Relie-le dans ton compte Claude, puis redemande-moi.`, action(`Relier ${n}`, { url: RELIER })); }
  if (r.erreur === 'temps') return bloc('Trop long', `Claude n’avait pas fini au bout de ${r.minutes} minutes, j’ai arrêté. Demande-moi une partie à la fois.`, encore);
  return bloc('Réponse inutilisable', 'Internet et ton compte Claude marchent, mais la réponse est arrivée vide ou coupée, deux fois. Redemande-le autrement.', encore);
}
const contexte = async () => [await journee(), Q.memoire.texte()].filter(Boolean).join('\n'), journee = async () => { try { const { S, l } = await P.jour(iso(new Date())); return `Agenda du jour : ${l.slice(0, 8).map(e => e.titre + (e.min === null ? '' : ` ${Math.floor(e.min / 60)}h${e.min % 60 || ''}`)).join(' ; ') || 'rien'}. Tâches (S = priorité) : ${S.taches.filter(t => !t.fait).slice(0, 10).map(t => (t.rang ? `[${t.rang}] ` : '') + t.t).join(' ; ') || 'aucune'}.`; } catch { return ''; } };
// Ce qui est court et sans nom propre part tout de suite avec la dictée d'Apple ; le reste attend la relecture (environ une seconde).
const VITE = /^(stop|arrete|tais|chut|c'est bon|laisse tomber|rien|merci|non|ok|d'accord|parfait|ferme|annule|defais|quelle heure|il est quelle|on est|quel jour|quelle date|j'ai (bu|dormi|lu|couru|nage)|qu'est[- ]ce que j'ai|c'est quoi mon (programme|agenda))\b/;
async function musique(r) {
  const a = R().musique || 'Spotify', v = r.musique, essai = process.env.JARVIS_OUVRE, nom = [v.titre, v.artiste].filter(Boolean).join(', '); delete r.musique;
  if (R().sansPouvoirs?.includes('musique')) return bloc('Musique coupée', 'Tu as coupé la musique dans mes réglages. Rallume-la dans la page Pouvoirs.');
  const page = () => a === 'Spotify' ? { url: 'spotify:search:' + encodeURIComponent(`${v.titre} ${v.artiste}`.trim()) } : { url: 'https://music.apple.com/fr/search?term=' + encodeURIComponent(`${v.titre} ${v.artiste}`.trim()) };
  if (v.manque) { if (v.panne && !await enLigne()) return bloc('Pas d’internet', 'Pas d’internet. Vérifie ton Wi-Fi, puis redemande-moi.'); return bloc(v.perso ? 'Playlist inconnue' : 'Titre introuvable', v.perso ? `Je ne connais pas ta playlist ${v.titre}. Colle son lien dans mes réglages, page Musique.` : v.panne ? `La recherche de musique ne répond pas. Réessaie, ou lance ${nom} dans ${a}.` : `Je n’ai pas trouvé ${nom} à coup sûr. Choisis-le dans ${a}.`, action(`Chercher dans ${a}`, page())); }
  if (v.uri && a !== 'Spotify') { ouvre(page()); return { titre: v.titre, dit: [`Je t’ai ouvert ${nom} dans Apple Music. Lance-le d’un clic.`], court: true }; }
  if (essai) { fs.appendFileSync(essai, JSON.stringify([a, v.uri || v.fais]) + '\n'); return v.uri ? { ...r, titre: v.titre, dit: [nom + '.'] } : r; }
  let x = v.uri ? await joue(v.uri) : await commande(v.fais, a); const liste = R().playlists?.find(x => x.lien);
  if (v.fais === 'play' && x.dit !== 'playing' && !/-1743/.test(x.erreur) && liste && a === 'Spotify') x = await joue(liste.lien);
  if (x.erreur && /-1743|autoris|authori/i.test(x.erreur)) return bloc(`${a} ne m’est pas ouvert`, `Ton Mac m’empêche de piloter ${a}. Active ${a} sous mon nom dans les réglages.`, action('Ouvrir les réglages', { url: pref('Privacy_Automation') }));
  if (v.fais === 'quoi') { const [t, qui] = (x.dit || '').split('\t'); return t ? { titre: t, dit: [`C’est ${t}, ${qui}.`], court: true } : { titre: 'Rien en cours', dit: [`${a} ne joue rien.`], court: true }; }
  if (x.erreur || x.dit === 'muet') return bloc(`${a} ne lance rien`, `${a} ne répond pas. Ouvre-le et vérifie que tu es connecté à ton compte.`, action(`Ouvrir ${a}`, { app: a }));
  if (!v.uri) return r; const [t, qui] = x.dit.split('\t'); return { ...r, titre: t || v.titre, dit: [`${v.artiste ? v.titre : t ? `${v.titre}, avec ${t}` : v.titre}${v.artiste ? ', ' + (qui || v.artiste) : ''}.`] };
}
let attendMusique = 0; const finMusique = (r, ecris) => { if (process.env.JARVIS_OUVRE) console.error('réponse :', r.titre, '|', r.dit?.join(' ')); if (r.attendMusique) { attendMusique = Date.now(); delete r.attendMusique; } ecris({ rep: r }); };
// La phrase est de la musique, mais le titre est mal entendu : Claude retrouve le vrai nom, puis le Mac le cherche et le lance.
async function devine(dictees, ecris, signal, force, piste) {
  dictees = dictees.filter((x, i) => !i || x && x.split(' ').length > 2); // l'autre dictée n'aide que si elle a entendu une phrase
  const k = dictees[0]; let d = souvenir(k), tk = 0; if (!d) { ecris({ etape: 'Je cherche le titre' }); const x = await C.titre([...new Set(dictees.filter(Boolean))], artistes(), signal, piste); tk = x.tokens || 0; C.compte(tk); if (x.erreur) return force ? cause(x, k) : null; if (!x.joue && !force) return null;
    d = x.album ? { album: `${x.album} ${x.artiste}`.trim() } : x.recent && x.artiste ? { recent: x.artiste } : x.titre ? { titre: `${x.titre} ${x.artiste}`.trim(), nom: x.titre, par: x.artiste } : x.artiste ? { titre: x.artiste, artiste: true } : x.ambiance ? { ambiance: x.ambiance } : null; if (!d) return { titre: 'Quelle musique ?', dit: ['Quelle musique ?'], encore: true, attendMusique: true }; }
  let v; try { v = await morceau({ ...d, force: true }); } catch (e) { console.error('musique', e.message); v = { manque: true, panne: true, titre: d.nom || d.titre || k, artiste: d.par || '' }; } if (v?.uri) souvenir(k, d);
  const r = await musique({ titre: 'Musique', dit: ['Voilà.'], court: true, musique: v || { manque: true, titre: d.nom || d.titre || k, artiste: d.par || '' } }); r.tokens = tk; return r;
}
// Le Wi-Fi saute souvent quelques secondes : on patiente au lieu d'échouer tout de suite.
async function patiente(ecris, signal) { for (let i = 0; i < 4; i++) { if (await enLigne()) return true; if (signal?.aborted) return false; if (!i) ecris({ etape: 'J’attends le Wi-Fi' }); if (process.env.JARVIS_HORS_LIGNE) return false; await new Promise(r => setTimeout(r, 2500)); } return false; }
let dernier = null;
/// Une autorisation du Mac manque : on la demande, et un bouton ouvre la bonne page de réglages.
const permission = r => { if (!r.acces) return r; if (r.acces === 'Privacy_Accessibility') N.demandeDroit(); const x = { ...r, actions: [action('Ouvrir les réglages', { url: pref(r.acces) })] }; delete x.acces; return x; };
/// « Clique sur Contact » : un lien part tout de suite, un bouton attend l'accord de l’utilisateur. null : Claude cherchera dans la page.
async function clique(texte, ecris, signal) {
  const nom = N.clic(sans(texte).replace(/^(?:hey |ok )?jarvis[ ,]*/, '').replace(/[ .!?]+$/, '')); if (!nom) return null; const p = await N.lirePage(); if (p.erreur) return N.panne(p); if (!p.objets.length) return N.panne({ erreur: 'droit' }); const o = N.trouveObjet(p, nom); if (!o) return null;
  let l; try { l = N.prepare(p, [{ n: o.n }]); } catch (e) { return { echec: true, titre: 'À toi de cliquer', src: 'Navigateur', dit: [`${o.nom} engage de l’argent ou vérifie que tu es humain. Clique toi-même.`] }; }
  if (!N.libre(o)) { const { x, ferme } = ouvrePont(texte, ecris, signal); try { const oui = await x.demande({ titre: 'Cliquer pour toi ?', texte: N.enClair(p, l), src: 'Navigateur' }); if (!oui) return { titre: 'Pas cliqué', dit: ['D’accord, je n’ai touché à rien.'], court: true }; } finally { ferme(); } }
  const r = await N.fais(p, l); return r.erreur ? N.panne(r) : !r.vu ? { titre: o.nom.slice(0, 60), src: 'Navigateur', dit: ['J’ai cliqué, mais je ne vois rien changer dans la page.'] } : { titre: o.nom.slice(0, 60), src: 'Navigateur', dit: ['C’est cliqué.'], court: true };
}
async function demande(texte, envoi, signal, id) {
  const ecris = o => { if (o.rep && !o.rep.ferme && !o.rep.encore && !/^Répète/.test(o.rep.src || '')) dernier = structuredClone(o.rep); envoi(o); }; Q.tais();
  const apple = texte;
  if (id && !SANS && !(texte.length < 40 && VITE.test(sans(texte)))) { for (let i = 0; i < 12 && !lectures.has(id); i++) await new Promise(r => setTimeout(r, 25)); const x = await lectures.get(id); if (x) ecris({ entendu: texte = x }); }
  if (process.env.JARVIS_OUVRE) console.error(`apple « ${apple} » whisper « ${texte} »`); // essais seulement
  if (attendMusique && Date.now() - attendMusique < 45000 && !/^(?:non|rien|laisse|annule|stop|arrete|merci)\b/.test(sans(texte))) { const t = sans(texte).replace(/^(?:jarvis )?/, ''); if (!/^(?:mets?|joue|lance|je veux|balance|envoie|passe) /.test(t)) texte = 'mets la musique ' + texte; } attendMusique = 0;
  if (/^(?:(?:hey |ok )?jarvis,? )?(?:repete|redis|tu peux repeter|qu'est-ce que tu as dit|tu as dit quoi|pardon)(?:[- ](?:le|la|moi|ca|ta reponse|s'il te plait))*[ .!?]*$/.test(sans(texte))) { C.compte(0); return envoi({ rep: dernier || { titre: 'Rien à répéter', dit: ['Je n’ai encore rien dit.'], court: true } }); }
  let r = raccourci(texte); if (r?.demande) { texte = r.demande; r = null; } r = r?.rep;
  if (!r && pret && Date.now() - pret.t < 6e5 && /^(?:oui,? )?(?:vas-y,? )?envoie(?:[- ]le|[- ]la)?(?: mail)?[ .!]*$/.test(sans(texte))) { C.compte(0); return ecris({ rep: await poste(pret) }); }
  if (!r) try { r = await simple(texte, P); } catch (e) { console.error(e.message); r = bloc('Planner 2027 est fermé', 'Planner 2027 est fermé. Ouvre-le, puis redemande-moi.', action('Ouvrir Planner 2027', { app: 'Planner 2027' }), { nom: 'Réessayer', dit: texte }); }
  if (r?.musique?.doute) { r = await devine([texte, apple], ecris, signal, false, r.musique.piste); if (r) return finMusique(r, ecris); r = await simple(texte, P, new Date(), true); }
  if (r?.attendMusique) return finMusique(r, ecris);
  if (r?.musique) r = await musique(r);
  if (r?.agenda) { r.actions = [action('Ouvrir les réglages', { url: pref('Privacy_Calendars') })]; delete r.agenda; }
  if (r?.chercher) { r.actions = [action('Chercher son site', { url: 'https://www.google.com/search?q=' + encodeURIComponent(r.chercher) })]; delete r.chercher; }
  // Deux oreilles ont écouté : si celle de Whisper n'a pas donné d'ordre clair, celle d'Apple l'a peut-être
  if (!r && apple !== texte) { const t = apple.replace(/^[\s,]*(?:(?:hey|ok|dis)[\s,]+)*(?:jarvis[\s,.!]*)?/i, '').replace(/[\s.!?]+$/, ''); r = await N.navigue(t, sans(t)).catch(() => null); }
  if (!r) r = await clique(texte, ecris, signal); if (r?.acces) r = permission(r);
  if (r?.ouvre) { [].concat(r.ouvre).forEach(ouvre); delete r.ouvre; }
  if (r) { if (!r.ferme && !r.encore) C.compte(0); return ecris({ rep: r }); }
  if (/\b(limites?|quota|plafond)\b/.test(sans(texte)) && texte.length < 90 && !/\b(pourquoi|comment|vitesse|legale?s?|fonctions?)\b/.test(sans(texte)) || /\b(reste|consomme|utilise|usage|conso)\b.*\b(tokens?|claude|cloud|abonnement)\b/.test(sans(texte))) {
    const l = await C.limites(), s = l?.find(x => x.semaine && !x.modele), h = l?.find(x => !x.semaine), c = C.conso(); C.compte(0);
    if (l) return ecris({ rep: { titre: s && /\breste/.test(sans(texte)) ? `Il te reste ${100 - s.p} %` : s ? `${s.p} % de ta semaine` : `${h.p} % de ta session`, src: 'Abonnement Claude', lignes: [...l.map(x => ({ t: x.semaine ? `Semaine${x.modele ? `, ${x.modele}` : ''}` : 'Session de 5 heures', s: x.quand ? `Repart à zéro ${x.quand}` : '', d: `${x.p} %` })), { t: 'Jarvis aujourd’hui', s: '', d: `${c.tokens.toLocaleString('fr-FR')} tokens` }], mot: 0, dit: /\breste/.test(sans(texte)) ? [s && `Il te reste ${100 - s.p} pour cent de ta semaine${s.quand ? `. Elle repart ${s.quand}` : ''}.`, h && `Et ${100 - h.p} pour cent de ta session de cinq heures.`].filter(Boolean) : [s && `Tu as utilisé ${s.p} pour cent de ta limite de la semaine.`, h && `Et ${h.p} pour cent de ta session de cinq heures.`].filter(Boolean) } });
    return ecris({ rep: await enLigne() ? await C.connecte() ? bloc('Chiffres indisponibles', 'Claude n’a pas donné tes limites cette fois. Redemande dans une minute.', { nom: 'Réessayer', dit: texte }) : await cause({ erreur: 'connexion' }) : await cause({ erreur: 'reponse' }, texte) });
  }
  if (['mails', 'ecrire'].includes(C.genre(texte)) && R().sansPouvoirs?.includes('mails')) return ecris({ rep: { echec: true, titre: 'Mails coupés', dit: ['Tu as coupé les mails dans mes réglages. Rallume-les dans la page Pouvoirs.'] } });
  const ge = C.genre(texte); if (['ecran', 'copie'].includes(ge) && R().sansPouvoirs?.includes(ge)) return ecris({ rep: { echec: true, titre: ge === 'ecran' ? 'Écran coupé' : 'Texte copié coupé', dit: ['Tu as coupé ce pouvoir dans mes réglages. Rallume-le dans la page Pouvoirs.'] } });
  ecris({ attente: C.attente(texte) }); if (!await patiente(ecris, signal)) return ecris({ rep: await cause({ erreur: 'reponse' }, texte) }); if (!await C.connecte()) return ecris({ rep: await cause({ erreur: 'connexion' }, texte) });
  const { x, pont, ferme } = ouvrePont(texte, ecris, signal); try { r = await C.demande(texte, await contexte(), signal, e => ecris({ etape: e }), pont); } catch (e) { console.error(e.message); r = { erreur: 'reponse' }; } finally { ferme(); } C.compte(r.tokens || 0);
  if (r.erreur) { if (r.detail) console.error('claude :', r.detail); r = await cause(r, texte); if (x.faits.length) r.dit = [...r.dit, 'Une partie est déjà faite. Dis « annule » pour revenir en arrière.']; }
  if (r.passe === 'musique') { const m = await devine([texte, apple], ecris, signal, true); return finMusique(m, ecris); }
  if (r.propose && !x.faits.length) r.actions = [{ nom: 'Appliquer', dit: 'Applique ta proposition' }];
  if (x.faits.length) { r.lignes = x.faits.slice(0, 8); r.src = x.srcFaits || 'Planner 2027'; delete r.texte; r.mot = 0; } if (x.acces && !x.faits.length) r = permission(x.acces); if (x.brouillon) r.brouillon = x.brouillon; if (x.fichier) { r.fichier = x.fichier; delete r.texte; }
  if (r.brouillon) carteMail(r);
  if (r.fichier) { r.actions = [...(r.actions || []), action(/docx$/.test(r.fichier) ? 'Ouvrir dans Word' : 'Ouvrir', { fichier: r.fichier })]; }
  if (r.genre === 'site' && r.lignes?.length && C.genre(texte) === 'bilan') r.actions = [action('Corriger avec Claude', versClaude(`Améliore le référencement de mon site ${R().site || ''}. Voici ce que Jarvis a trouvé aujourd’hui dans Search Console et sur le site :\n${r.lignes.map(l => `- ${l.t} : ${l.s} (${l.d})`).join('\n')}\nVérifie ces points, corrige ce qui doit l’être, puis montre-moi le résultat avant de publier.`, 'site'))];
  if (r.manque && !(await C.services()).some(n => sans(n) === sans(r.manque))) r.actions = [...(r.actions || []), action('Voir les services', { url: RELIER })];
  ecris({ rep: r });
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' }, corps = req => new Promise((ok, no) => { let b = ''; req.setEncoding('utf8'); req.on('data', d => { b += d; if (b.length > (['/outil', '/candidatures'].includes(req.url) ? 1e6 : 1e4)) { no(new Error('trop long')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { no(e); } }); });
http.createServer(async (req, res) => {
  const json = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host || '')) return json({}, 403); const u = new URL(req.url, 'http://x').pathname;
    if (req.method === 'POST') {
      if (req.headers['x-jarvis'] !== '1') return json({}, 403); if (u === '/son') { const l = []; let n = 0; for await (const x of req) { if ((n += x.length) > 4e6) return json({}, 413); l.push(x); } const q = new URL(req.url, 'http://x').searchParams; relit(String(q.get('id')), Buffer.concat(l), Math.min(96000, Math.max(8000, +q.get('hz') || 48000))); return json({}); }
      const b = await corps(req); // un site web ne peut pas envoyer cet en-tête
      if (u === '/demande') { const ac = new AbortController(); res.on('close', () => ac.abort()); res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' }); await demande(String(b.texte || '').slice(0, 600), o => res.write(JSON.stringify(o) + '\n'), ac.signal, String(b.id || '')); return res.end(); }
      if (u === '/voix') { res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }); res.flushHeaders(); await parle(String(b.texte || '').slice(0, 900), x => res.write(x), res); return res.end(); }
      if (u === '/reveil') { VX.reveille(); if (!SANS) OR.reveille(); return json({}); } if (u === '/action') { const a = ACTIONS.get(+b.id); if (a?.envoi) return json({ rep: await poste(a.envoi) }); if (a?.brouillon) { const m = a.brouillon; try { await M.brouillon(m.a, m.objet, m.corps, m.de); } catch (e) { return json({ rep: await cause({ erreur: e.message === 'droit' ? 'droit' : 'mail' }, '') }); } return json({}); } if (a) ouvre(a); return json({}); }
      if (u === '/accord') { ACCORDS.get(String(b.id))?.(b.oui === true); return json({}); } if (u === '/outil') { const x = PONTS.get(String(b.cle)); return x ? json(await outil(String(b.nom), b.args || {}, x)) : json({ texte: 'Demande terminée', rate: true }, 403); } if (u === '/ouvrir') { const o = { pl: { app: 'Planner 2027' }, services: { url: RELIER }, mailapp: { app: 'Mail' }, micro: { url: pref('Privacy_Microphone') }, parole: { url: pref('Privacy_SpeechRecognition') }, clavier: { url: pref('Privacy_ListenEvent') }, mail: { url: pref('Privacy_Automation') }, spotify: { url: pref('Privacy_Automation') }, spotifyapp: { app: 'Spotify' }, agenda: { url: pref('Privacy_Calendars') }, wifi: { url: 'x-apple.systempreferences:com.apple.wifi-settings-extension' }, travaux: { fichier: C.JARVIS } }[b.quoi]; if (b.quoi === 'travaux') fs.mkdirSync(C.JARVIS, { recursive: true }); if (o) ouvre(o); return json({}); } if (u === '/memoire') return json(Q.memoire.pose(b.l)); if (u === '/horloge') { Q.horloge.enleve(String(b.id)); return json(Q.horloge.liste()); } if (u === '/calme') { Q.tais(); return json({}); } if (u === '/sonne') { Q.sonne(1); return json({}); } if (u === '/page') { await N.demandeDroit(); ouvre({ url: pref('Privacy_Accessibility') }); return json({}); } if (u === '/ecran') { demandeEcran(); ouvre({ url: pref('Privacy_ScreenCapture') }); return json({}); }
      if (u === '/candidatures') { const ac = new AbortController(); res.on('close', () => ac.abort()); res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' }); const dis = o => res.write(JSON.stringify(o) + '\n'), vie = setInterval(() => dis({}), 20000); try { dis({ fin: await scanne(b, (s, t, p) => C.trie(s, t, p, ac.signal), etape => dis({ etape })) }); } catch (e) { console.error('candidatures', e.message); dis({ fin: { erreur: ['droit', 'absent'].includes(e.message) ? e.message : 'mail' } }); } clearInterval(vie); return res.end(); }
      if (u === '/regle') { const n = R().nom, av = R().routines, x = regle(b); if (b.routines) Q.routinesVues(av, x.routines); if (x.nom !== n) prepare(); return json(x); } if (u === '/connexion') { C.connexion(); return json({}); } if (u === '/deconnexion') { await C.deconnexion(); return json({ connecte: await C.connecte() }); } return json({}, 404);
    }
    if (u === '/annonces') { res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' }); res.write('{}\n'); const fin = Q.abonne(a => res.write(JSON.stringify({ rep: a }) + '\n')), b = setInterval(() => res.write('{}\n'), 20000); res.on('close', () => { clearInterval(b); fin(); }); return; }
    if (u === '/memoire') return json(Q.memoire.liste()); if (u === '/horloge') return json(Q.horloge.liste());
    if (u === '/reglages.json') return json(R());
    if (u === '/tableau') return json({ ...C.conso(), semaine: C.semaine(), connecte: await C.connecte(), limites: await C.limites(), planner: await fetch((process.env.JARVIS_PLANNER || 'http://localhost:4778') + '/api/state').then(r => r.ok, () => false), enLigne: await enLigne() });
    if (u === '/acces') { const auj = iso(new Date()), [connecte, en, ecran, page, a] = await Promise.all([C.connecte(), enLigne(), droitEcran(), N.droitPage(), P.ag({ op: 'liste', du: auj, au: auj })]); return json({ connecte, ecran, page, attente: C.enConnexion() && !connecte, enLigne: en, planner: a.auth !== 'erreur' || a.error !== 'injoignable', agenda: a.auth }); }
    if (u === '/services') return json(await C.services()); if (u === '/adresses') return json(await M.adresses().catch(e => ({ erreur: e.message })));
    if (u === '/etat') return json({ ...C.conso(), connecte: await C.connecte() });
    const f = { '/': 'index.html', '/reglages': 'reglages.html' }[u]; if (!f) return json({}, 404);
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)], 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:" }); res.end(fs.readFileSync(path.join(ICI, 'public', f)));
  } catch (e) { console.error(e.message); res.headersSent ? res.end() : json({ erreur: 1 }, 500); }
}).on('error', e => { console.error(e.code); process.exit(1); }).listen(PORT, '127.0.0.1', async () => { console.log('Jarvis', PORT); prepare(); if (!SANS && !process.env.JARVIS_OUVRE && !process.env.JARVIS_DATA) setTimeout(() => OR.reveille(), 4000); setInterval(() => Q.tic(P, fais).catch(e => console.error('horloge', e.message)), 1000); });
// Une routine : la demande part comme si l’utilisateur l'avait dite ; un accord demandé pendant ce temps est refusé, il n'est peut-être pas là.
const fais = texte => new Promise(ok => { const ac = new AbortController(); demande(texte, o => { if (o.accord) ACCORDS.get(o.accord.id)?.(false); if (o.rep) ok(o.rep); }, ac.signal, '').catch(() => ok(null)); setTimeout(() => { ac.abort(); ok(null); }, 9e5).unref(); });
const fin = () => { VX.py?.kill(); OR.py?.kill(); };
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { fin(); process.exit(0); });
if (process.ppid !== 1) setInterval(() => { if (process.ppid === 1) { fin(); process.exit(0); } }, 2000).unref(); // l'appli a disparu : on s'arrête aussi
