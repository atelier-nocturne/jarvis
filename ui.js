const $=s=>document.querySelector(s),J=$('#j'),IN=$('#in'),TX=$('#tx'),BD=$('#bd'),CC=$('#c');
const natif=m=>window.webkit?.messageHandlers?.jarvis?.postMessage(m),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const calme=matchMedia('(prefers-reduced-motion:reduce)').matches,ENC=+new URLSearchParams(location.search).get('n')||190,HAUT=+new URLSearchParams(location.search).get('h')||32;
$('#mi').style.top=HAUT+'px';let REG={silenceVeille:800,silenceFin:1100,attente:6000},ctx,an,tour=0,mode='',niveau=0,srcs=[],ac,vol;
const etat=m=>{if(m!==mode)natif({k:'mode',v:mode=m})};
// Ressorts : repartent toujours de la position et de la vitesse actuelles
class R{constructor(x,f,rep=.4,am=1){this.x=this.c=x;this.v=0;this.f=f;const w=2*Math.PI/rep;this.k=w*w;this.d=2*am*w;R.t.push(this)}
 va(c,v){this.c=c;if(v!=null)this.v=v;if(calme){this.x=c;this.v=0}this.ok=0;anime();return this}
 pas(dt){if(this.ok)return;for(let n=Math.max(1,Math.ceil(dt/.004)),h=dt/n;n--;){this.v+=(this.k*(this.c-this.x)-this.d*this.v)*h;this.x+=this.v*h}if(Math.abs(this.c-this.x)<(this.fin||.05)&&Math.abs(this.v)<.5){this.x=this.c;this.v=0;this.ok=1}this.f(this.x)}}R.t=[];
let tourne=0,der=0;
const rw=new R(ENC,x=>{J.style.width=x+'px';J.style.marginLeft=-x/2+'px'},.4),rh=new R(HAUT,x=>J.style.height=Math.max(0,x)+'px',.4),rr=new R(12,x=>CC.style.borderRadius=`0 0 ${x}px ${x}px`,.4),ry=new R(0,x=>J.style.transform=`translateY(${x}px)`,.36);
let grand=false;const ORB=$('#on'),pos=()=>ORB.style.transform=`translate(${ox.x}px,${oz.x}px) scale(${os.x})`,ox=new R(165,()=>0,.46),oz=new R(30,()=>0,.46),os=new R(.4,()=>0,.46);for(const r of [ox,oz,os])r.f=pos;os.fin=.001;
const forme=v=>{grand=v;IN.classList.toggle('grand',v);place()},place=()=>{const n=J.classList.contains('on')?'va':'met';ox[n](grand?(L-150)/2:16);oz[n](grand?30:31);os[n](grand?1:.4)};R.prototype.met=function(x){this.x=this.c=x;this.v=0;this.f(x)};
for(const r of R.t)r.f(r.x);
const GM='@@GM@@',SRC=s=>`<div class="src">${s.startsWith('Gmail')?GM:''}<span>${esc(s)}</span></div>`;
class Fin extends Error{}const T=t=>{if(t!==tour)throw new Fin},att=async(t,ms)=>{await new Promise(r=>setTimeout(r,ms));T(t)};
// ---------- Son : joué au fur et à mesure qu'il est fabriqué ----------
function audio(){if(!ctx){ctx=new AudioContext();an=ctx.createAnalyser();an.fftSize=256;vol=ctx.createGain();vol.gain.value=REG.volume??1;an.connect(vol).connect(ctx.destination)}if(ctx.state!=='running')ctx.resume();return ctx}
const tais=()=>{for(const s of srcs)try{s.stop()}catch{}srcs=[];ac?.abort();ac=null};
function prepare(texte,sig){const l=[],o={l,fini:false,n:null};o.p=(async()=>{const r=await fetch('/voix',{method:'POST',headers:{'x-jarvis':'1'},body:JSON.stringify({texte}),signal:sig}),rd=r.body.getReader();let re=new Uint8Array(0);
 for(;;){const{done,value}=await rd.read();if(done)break;const b=new Uint8Array(re.length+value.length);b.set(re);b.set(value,re.length);const n=b.length&~1;if(n){l.push(new Int16Array(b.slice(0,n).buffer));o.n?.()}re=b.slice(n)}})().catch(()=>{}).finally(()=>{o.fini=true;o.n?.()});return o}
async function joue(t,o){const c=audio();let q=0;for(let i=0;;){while(i<o.l.length){const a=o.l[i++],b=c.createBuffer(1,a.length,24000),d=b.getChannelData(0);for(let k=0;k<a.length;k++)d[k]=a[k]/32768;const s=c.createBufferSource();s.buffer=b;s.connect(an);q=Math.max(q,c.currentTime+.03);s.start(q);q+=b.duration;srcs.push(s);etat('parle')}
  if(o.fini)break;await new Promise(r=>o.n=r);T(t)}
 if(q)await att(t,Math.max(0,q-c.currentTime)*1000+40);srcs=[]}
async function parle(t,l,avant,bas){if(bas||muet||REG.voixHaute===false){l.forEach((_,i)=>avant?.(i,l.length));return att(t,4000)}natif({k:'sourd',v:true});ac=new AbortController();const sig=ac.signal,f=[];l=l.filter(x=>x&&x.trim());try{l.slice(0,1).forEach(x=>f.push(prepare(x,sig)));for(let i=0;i<l.length;i++){if(i+1<l.length)f[i].p.then(()=>{});f[i].p.then(()=>{if(l[i+1]&&!f[i+1])f[i+1]=prepare(l[i+1],sig)});avant?.(i,l.length);await joue(t,f[i]);if(l[i+1]&&!f[i+1])f[i+1]=prepare(l[i+1],sig)}}finally{if(t===tour){natif({k:'sourd',v:false});etat('pense')}}}
// ---------- Île ----------
let L=460;const large=l=>{L=Math.min(l,innerWidth-40);IN.style.width=L+'px'};
const mesure=()=>{if(!J.classList.contains('on'))return;const h=IN.offsetHeight+(BD.querySelector(':scope>div:not(.bye)')?0:16);rw.va(L);rh.va(h);place();natif({k:'zone',l:L,h})};new ResizeObserver(mesure).observe(IN);
let sonnette=false,patience=0;let cache;const ouvre=()=>{clearTimeout(cache);if(!J.classList.contains('on')){place();natif({k:'ouvert',v:true});J.classList.remove('mini');J.classList.add('on')}rr.va(32);ry.va(0);mesure();anime()};
const sors=p=>{for(const e of [...p.children]){if(e.classList.contains('bye'))continue;e.classList.remove('ent');e.classList.add('bye');setTimeout(()=>e.remove(),calme?0:210)}};
const pose=(p,h)=>{sors(p);if(!h)return;const d=document.createElement('div');d.className='ent';d.innerHTML=h;p.append(d);return d},vue=h=>pose(BD,h),titre=h=>pose(TX,esc(h));
const D=s=>BD.querySelector(':scope>div:not(.bye) '+s),cues=()=>[...BD.querySelectorAll(':scope>div:not(.bye) .cue')];
const ferme=(v=0)=>{if(sonnette){sonnette=false;post('/calme',{}).catch(()=>{})}patience=0;tour++;tais();if(oy==='ecoute')natif({k:'coupe'});natif({k:'sourd',v:false});oy='veille';etat('repos');if(!J.classList.contains('on'))return;J.classList.remove('on');ry.va(0);vue('');sors(TX);livraison=accueil=false;setTimeout(livre,900);repose(v)};
// En petit sous l'encoche : ce que Claude a en cours, avec une croix pour l'arrêter
const ligne=w=>{const d=document.createElement('div');d.className='m';d.innerHTML=`<i></i><span><b>${esc(w.q.charAt(0).toUpperCase()+w.q.slice(1))}</b><em>${esc(w.etape||'')}</em></span><button aria-label="Arrêter">✕</button>`;d.w=w;d.onclick=e=>{if(w.accord&&!e.target.closest('button')&&!J.classList.contains('on')){if(!prets.includes(w.accord))prets.unshift(w.accord);livre()}};d.lastChild.onclick=()=>{w.stop=true;w.a.abort();cours.delete(w);nbCours();if(J.classList.contains('on'))ferme();else repose()};return d};
const dis=(e,t)=>{e.getAnimations().forEach(a=>a.cancel());e.textContent=t;if(!calme)e.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)'})};
const repose=(v=0)=>{if(J.classList.contains('on'))return;const l=[...cours].filter(w=>w.claude&&!w.stop);clearTimeout(cache);if(l.length){$('#mi').replaceChildren(...l.map(ligne));J.classList.add('mini');natif({k:'ouvert',v:true});const h=HAUT+8+44*l.length;rw.va(320);rh.va(h,v);rr.va(20);natif({k:'zone',l:320,h})}
 else{J.classList.remove('mini');rw.va(ENC);rh.va(HAUT,v);rr.va(12);cache=setTimeout(()=>natif({k:'ouvert',v:false}),calme?30:620)}};
// ---------- Oreille : le Mac envoie ce qu'il entend, rien n'est gardé ----------
const NOM=/(?:^|[^\p{L}])(?:jarvis|jarvi|jarvice|jarvisse|djarvis|charvis|gervis|jar vis)(?![\p{L}])/iu;let oy='veille',base='',dernier='',depuis=0;
// Apple écrit parfois « L'ami » ou « J'arrive » pour « Jarvis » : accepté seulement au tout début, suivi d'un ordre, ou dit seul
const PRESQUE=/^(?:l['’]ami|j['’]arrive|jarre vis|gervais|jarry|chablis|charlie)(?=[\s,.!?]*(?:$|(?:mets?|mais|mes|met|joue|lance|ouvre|balance|envoie|passe|[ée]coute|coupe|arr[êe]te|ajoute|regarde|cherche|demande|dis|fais|propose|rappelle|quel|qu['’]est|tu peux|tu me|est-ce|je veux|j['’]ai envie|spotify|la musique|cette|combien|calcule|il (?:me )?reste|c['’]est quoi|quel(?:le)?s?|retiens|oublie|r[ée]veille|r[ée]p[èe]te|annule|traduis|teste|parle|lis|tous les|batterie|minuteur)(?![\p{L}])))/iu;
const apres=t=>{const m=t.match(NOM)||t.match(PRESQUE);return m?t.slice(m.index+m[0].length).replace(/^[\s,.!?]+/,''):null};
const entendu=t=>{const n=s=>s.toLowerCase().slice(0,6);if(dernier.length>8&&t.length<dernier.length*.6&&n(t)!==n(dernier))base+=dernier+' ';dernier=t;return base+t}; // la dictée d'Apple repart parfois de zéro après une pause
function mots(t){let d=TX.querySelector(':scope>.dit:not(.bye)');if(!d){sors(TX);d=document.createElement('div');d.className='dit';TX.append(d)}const m=t?t.split(/\s+/):[],e=d.children;m.forEach((x,i)=>{if(e[i]){if(e[i].textContent!==x+' ')e[i].textContent=x+' '}else{const n=document.createElement('i');n.textContent=x+' ';d.append(n)}});while(e.length>m.length)d.lastChild.remove()}
function ecoute(man=false,garde=false){patience=garde?12000:0;if(!man)seul=performance.now();manuel=man;livraison=accueil=false;if(!garde)forme(true);tour++;tais();natif({k:'eveil',v:man});natif({k:'sourd',v:false,ms:man?90:350});fetch('/reveil',{method:'POST',headers:{'x-jarvis':'1'},body:'{}'}).catch(()=>{});oy='ecoute';depuis=performance.now();audio();etat('ecoute');if(!garde){vue('');sors(TX);large(400)}ouvre()}
// « mets… », « la musique de… » : la phrase n'est pas finie, on laisse le temps de trouver le nom
const ATTEND=/(?:^|[\s'’])(?:mets?|mes|mais|mettre|mettez|joue[rsz]?|lance[rsz]?|[ée]coute[rsz]?|entendre|balance|envoie|passe|ouvre|cherche|ajoute|dis|fais|est-ce que|tu peux|je veux|je voudrais|moi|[àa]|de|du|des|d|la|le|les|l|un|une|et|ou|pour|sur|avec|dans|par|que|qui|ma|mon|mes|cette|ce|cet|ça|chanson|morceau|titre|artiste|chanteur|album|playlist|euh|heu|spotify)[\s,.…]*$/i,FINI=/^(?:lance|ouvre) spotify$|pause$/i,suspend=c=>ATTEND.test(c)&&!FINI.test(c.trim());
let fige='',figeA=0; // avec du bruit autour, le silence n'arrive jamais : un texte qui ne bouge plus termine aussi la phrase
let close=-1,manuel=false,accueil=false;window.oreille=(t,sil,niv,ph)=>{if(ph===close)return;niveau=niv;const tout=entendu(t);
 if(oy!=='ecoute'){if(apres(tout)!==null){ecoute()}else{if(sil>REG.silenceVeille+(tout.trim().length>3?0:1300)){natif({k:'coupe',t:tout});raz()}return}}
 const c=apres(tout)??(manuel?tout:'');if(c!==fige){fige=c;figeA=performance.now()}if(c)mots(c);
 const long=performance.now()-depuis>(REG.maxEcoute||15000);if(c&&(sil>REG.silenceFin+(suspend(c)?2200:/\b(?:mets?|joue|musique|chanson|[ée]couter|spotify)\b/i.test(c)?500:0)||performance.now()-figeA>(suspend(c)?4800:2600)||long)){oy='occupe';close=ph;const id=Date.now().toString(36);natif({k:'son',id});natif({k:'coupe'});raz();lance(c,id)}else if(!c&&(long||Math.min(sil,performance.now()-depuis)>(patience||REG.attente)))ferme()};
const raz=()=>{base=dernier=''};window.raz=raz;window.suite=()=>{if(dernier)base+=dernier+' ';dernier=''};
// Double J, ou « Parler maintenant » : il répond tout de suite, puis écoute sans qu'on dise son nom
let salut=0;
window.parler=async()=>{muet=false;raz();livraison=false;const t=++tour;tais();fetch('/reveil',{method:'POST',headers:{'x-jarvis':'1'},body:'{}'}).catch(()=>{});accueil=true;oy='occupe';etat('ecoute');forme(true);large(400);const x=REG.nom??'',m=x?[`Oui, ${x} ?`,`Dites-moi, ${x}.`][salut++%2]:'Dis-moi.';titre(m);vue('');ouvre();try{await Promise.race([parle(t,[m]),att(t,REG.voixHaute===false?250:2500)]);T(t);raz();ecoute(true)}catch{}};
window.coupe=async()=>{muet=true;livraison=false;const t=++tour;tais();natif({k:'coupe'});natif({k:'sourd',v:false});oy='occupe';etat('repos');forme(false);large(380);titre('Jarvis est coupé');vue('');ouvre();try{await att(t,1100);ferme()}catch{}};
// Cliquer à côté ferme toujours, même s'il parle. Seule exception : la première seconde d'une ouverture que l’utilisateur n'a pas demandée lui-même.
let seul=-1e4;window.clic=()=>{if(J.classList.contains('on')&&performance.now()-seul>1000)dehors()};
window.dehors=()=>{natif({k:'clic'});ferme()};
// ---------- Réponse ----------
const GRIS=(s,n)=>s.map((v,i)=>{const w=s.slice(Math.max(0,i-3),i+4);return w.reduce((x,y)=>x+y,0)/w.length});
function courbe(a,b){const A=GRIS(a),B=GRIS(b),m=Math.max(1,...A,...B),P=s=>{const q=s.map((v,i)=>[i/Math.max(1,s.length-1)*500,114-v/m*104]);return'M'+q[0]+q.slice(1).map((p,i)=>{const o=q[i],x=(o[0]+p[0])/2;return`C${x},${o[1]} ${x},${p[1]} ${p}`}).join('')};
 return`<svg class="gr" viewBox="0 0 500 120" preserveAspectRatio="none">${b.length>1?`<path class="p" d="${P(B)}"/>`:''}<path class="c" pathLength="1" d="${P(A)}"/></svg><div class="ax"><span>Il y a 28 jours</span><span>En pointillés, les 28 jours d’avant</span><span>Hier</span></div>`}
async function montre(t,r){if(r.ferme)return ferme();const l=r.lignes||[],nb=s=>(s||[]).map(Number).filter(Number.isFinite),a=nb(r.serie),b=nb(r.avant),site=r.genre==='site'&&a.length>1;
 titre(r.titre);const corps=site||l.length||r.texte||r.connecter||r.actions?.length||r.genre==='tache'||(r.dit?.join(' ').length>r.titre.length+12&&!r.court);forme(!corps);large(!corps?400:site||l.some(x=>x.s)?560:l.length?460:r.genre==='tache'?380:460);const li=l.map(x=>`<div class="li cue"><b>${esc(x.t)}</b><em>${esc(x.d)}</em>${x.s?`<span>${esc(x.s)}</span>`:''}</div>`).join('');
 if(r.genre==='tache')vue(`<div class="tk">${esc(r.tache)}${r.rang?`<b>${esc(r.rang)}</b>`:''}</div>`);
 else if(site){const s=a.reduce((x,y)=>x+y,0),e=s-b.reduce((x,y)=>x+y,0);vue(`${SRC(r.src)}<div class="nb"><b id="n">0</b><span>clics</span>${b.length&&e?`<em style="${e<0?'color:#ff9f0a':''}">${e>0?'+':'−'}${Math.abs(e)}</em>`:''}</div>${courbe(a,b)}${li}`);D('.c').animate([{strokeDasharray:'0 1'},{strokeDasharray:'1 0'}],{duration:calme?1:1500,easing:'cubic-bezier(.4,0,.2,1)'});
  const t0=performance.now();(function f(n){const k=Math.min(1,(n-t0)/1400),e=D('#n');if(!e||t!==tour)return;e.textContent=Math.round(s*(1-(1-k)**3));k<1&&requestAnimationFrame(f)})(t0)}
 else if(r.texte){vue(`<div class="tx">${esc(r.texte)}</div><div class="bt">${r.accord?'':'<button class="cp">Copier</button>'}</div>`);if(!r.accord)D('.cp').onclick=e=>{natif({k:'copie',v:r.copie||r.texte});e.target.textContent='Copié'}}
 else if(r.connecter){vue('<div class="bt"><button class="ok">Relier mon compte</button></div>');D('.ok').onclick=()=>{fetch('/connexion',{method:'POST',headers:{'x-jarvis':'1'},body:'{}'});ferme()}}
 else vue(l.length?(r.src?SRC(r.src):'')+li:r.dit?.join(' ').length>r.titre.length+12&&!r.court?`<div class="ma">${esc(r.dit.join(' '))}</div>`:'');
 if(r.actions?.length){let b=D('.bt');if(!b){b=document.createElement('div');b.className='bt';BD.querySelector(':scope>div:not(.bye)')?.append(b)}for(const a of [...r.actions].reverse()){const n=document.createElement('button');n.className=a===r.actions[0]?'ok':'';n.textContent=a.nom;n.onclick=()=>{if(a.dit)return lance(a.dit);if(a.fait){a.fait();return ferme()}n.disabled=true;const p=post('/action',{id:a.id}).then(x=>x.json()).catch(()=>({}));if(a.nom==='Envoyer'){n.textContent='Envoi…';p.then(x=>{if(!x.rep)x.rep={echec:true,titre:'Envoi pas confirmé',dit:['Regarde dans tes messages envoyés avant de recommencer.']};const t2=++tour;tais();oy='occupe';montre(t2,x.rep).catch(()=>{})})}else{ferme();p.then(x=>{if(x.rep){prets.unshift(x.rep);livre()}})}};b.prepend(n)}}
 ouvre();const c=cues(),v=i=>c[i]?.classList.add('v');if(r.mot==null)setTimeout(()=>c.forEach((_,i)=>v(i)),60);
 await parle(t,r.dit||[],(i,n)=>{if(r.mot!=null)v(i-r.mot);if(i===n-1)c.forEach((_,k)=>v(k))},r.silence);c.forEach((_,k)=>v(k));oy='veille';livraison=false;etat('repos');
 if(r.regle)window.regle();if(r.encore){raz();return ecoute(true)}
 const s=REG.suite||'question',der=(r.dit||[]).at(-1)||'';if(!r.sonne&&!r.silence&&!muet&&!r.texte&&!r.actions?.length&&!r.echec&&(s==='toujours'&&!r.court||s!=='jamais'&&/\?\s*$/.test(der))){raz();return ecoute(true,true)}
 if(r.court)await att(t,1300);else{for(let k=0;k<(r.sonne?55:r.texte?90:r.actions?.length?30:12)||survol;k++)await att(t,1000)}ferme()}
// Claude travaille à côté : l'île se referme, et il revient quand il a fini. Cliquer ailleurs ou fermer n'arrête rien.
let muet=false,dort=false,livraison=false,derniere=null;const prets=[],cours=new Set();
const post=(u,b)=>fetch(u,{method:'POST',headers:{'x-jarvis':'1'},body:JSON.stringify(b)});
// Claude demande l'accord de l’utilisateur avant de toucher à un service : la carte revient en cliquant sur la ligne tant qu'il n'a pas répondu
const carte=(w,a)=>{const rep=v=>()=>{w.accord=null;w.etape=v?'C’est parti':'Refusé, il termine';post('/accord',{id:a.id,oui:v}).catch(()=>{})};return{w,accord:true,titre:a.titre,texte:a.texte,src:a.src,dit:['J’ai besoin de ton accord.'],actions:[{nom:'Autoriser',fait:rep(true)},{nom:'Refuser',fait:rep(false)}]}};
const nbCours=()=>natif({k:'travail',v:cours.size});
function envoie(q,id){const w={q,t:tour,a:new AbortController()};let att1;w.att=new Promise(r=>att1=r);cours.add(w);nbCours();
 w.fin=(async()=>{try{const r=await fetch('/demande',{method:'POST',headers:{'x-jarvis':'1'},body:JSON.stringify({texte:q,id}),signal:w.a.signal}),rd=r.body.getReader(),de=new TextDecoder();let b='';
  for(;;){const{done,value}=await rd.read();if(done)break;b+=de.decode(value,{stream:true});let i;while((i=b.indexOf('\n'))>=0){const o=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(o.entendu){w.q=o.entendu;if(oy==='occupe'&&!w.fond&&w.t===tour)mots(o.entendu)}else if(o.etape){w.etape=o.etape;for(const e of document.querySelectorAll('.m'))if(e.w===w)dis(e.querySelector('em'),o.etape)}else if(o.attente){w.claude=true;att1(o.attente);repose()}else if(o.accord){w.accord=carte(w,o.accord);prets.unshift(w.accord);w.reveil?.();livre()}else w.rep=o.rep}}}catch{}
  w.rep||={echec:true,titre:'Je redémarre',dit:['Mon moteur vient de redémarrer. Redemande-moi dans dix secondes.'],actions:[{nom:'Réessayer',dit:q}]};cours.delete(w);nbCours();repose();att1(null);if(w.claude&&!w.stop)derniere=w.rep;if(w.fond&&w.claude&&!w.stop){prets.push(w.rep);livre()}})();return w}
async function lance(q,id){const t=++tour;tais();livraison=false;oy='occupe';etat('pense');forme(true);ouvre();
 if(/^(stop|arr[êe]te|laisse tomber|annule tout)( tout)?[ .!]*$/i.test(q)){for(const w of cours){w.stop=true;w.a.abort()}prets.length=0}
 const w=envoie(q,id);
 try{const a=await w.att;T(t);if(a&&!w.rep){titre(a.titre);vue('<div class="mm"></div>').firstChild.append(ligne(w));if(a.dit){await parle(t,[a.dit]);await att(t,250)}else await Promise.race([w.fin,new Promise(r=>w.reveil=r),att(t,9000)]);T(t)}
  if(w.rep){w.montre=true;return await montre(t,w.rep)}w.fond=true;ferme()}
 catch(e){if(!(e instanceof Fin))console.error(e);if(w.stop||w.montre||w.fond)return;w.fond=true;if(w.rep&&w.claude){prets.push(w.rep);livre()}else repose()}}
async function livre(){if(dort&&!prets[0]?.sonne||oy!=='veille'||J.classList.contains('on')||!prets.length)return;const r=prets.shift();if(r.accord&&(r.w.accord!==r||r.w.stop||!cours.has(r.w)))return livre();const t=++tour;seul=performance.now();livraison=true;oy='occupe';etat('pense');forme(false);large(460);sonnette=!!r.sonne;titre(r.accord||r.annonce?r.titre:'J’ai ta réponse');vue(r.src?SRC(r.src):'');ouvre();fetch('/reveil',{method:'POST',headers:{'x-jarvis':'1'},body:'{}'}).catch(()=>{});
 try{if(r.sonne)await att(t,1500);if(!r.echec&&!r.accord&&!r.annonce&&!muet)await parle(t,[REG.nom?`${REG.nom}, j’ai ta réponse.`:'J’ai ta réponse.']);await montre(t,r)}catch(e){if(!(e instanceof Fin)&&t===tour)ferme()}}
window.revoir=async()=>{if(!derniere)return;const t=++tour;tais();livraison=true;oy='occupe';etat('repos');const m=muet;muet=true;try{const p=montre(t,derniere);muet=m;await p}catch{}};
window.sommeil=v=>{dort=v;if(!v)setTimeout(livre,3000)};
window.lance=lance;
// Minuteurs, alarmes, rappels, routines : le serveur prévient ici
(async()=>{for(;;){try{const r=await fetch('/annonces'),rd=r.body.getReader(),de=new TextDecoder();let b='';for(;;){const{done,value}=await rd.read();if(done)break;b+=de.decode(value,{stream:true});let i;while((i=b.indexOf('\n'))>=0){const o=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(o.rep){o.rep.annonce=true;o.rep.sonne?prets.unshift(o.rep):prets.push(o.rep);livre()}}}}catch{}await new Promise(r=>setTimeout(r,3000))}})();
// ---------- Balayer vers le haut pour fermer ----------
let survol=false,G=null;J.addEventListener('pointerenter',()=>survol=true);J.addEventListener('pointerleave',()=>survol=false);
J.addEventListener('pointerdown',e=>{if(e.target.closest('button,.tx')||!J.classList.contains('on'))return;J.setPointerCapture(e.pointerId);G={y:e.clientY-ry.x,h:[[e.timeStamp,e.clientY]]}});
J.addEventListener('pointermove',e=>{if(!G)return;G.h.push([e.timeStamp,e.clientY]);G.h=G.h.slice(-5);const d=e.clientY-G.y;ry.x=ry.c=d<0?d:d*70*.55/(70+.55*d);ry.v=0;ry.ok=0;anime()});
const lache=()=>{if(!G)return;const a=G.h[0],b=G.h.at(-1),v=(b[1]-a[1])/Math.max(1,b[0]-a[0])*1000;G=null;if(ry.x+v*.12<-50)ferme(v);ry.va(0,v)};J.addEventListener('pointerup',lache);J.addEventListener('pointercancel',lache);
let roue=0,rt;J.addEventListener('wheel',e=>{if(!J.classList.contains('on'))return;if(e.target.closest('.tx'))return;roue+=e.deltaY;clearTimeout(rt);rt=setTimeout(()=>roue=0,160);if(roue>60){roue=0;ferme()}},{passive:true});
// ---------- Images : ne tourne que si l'île est ouverte ou bouge ----------
const fq=new Uint8Array(128);
function anime(){if(tourne)return;tourne=1;der=performance.now();requestAnimationFrame(image)}
function image(n){const dt=Math.min(.034,Math.max(.001,(n-der)/1000));der=n;for(const r of R.t)r.pas(dt);const on=J.classList.contains('on');if(!on&&R.t.every(r=>r.ok)){tourne=0;return}requestAnimationFrame(image);if(!on)return;
 orbe(n/1000,dt)}
const O=Orbe($('#on'),calme);
function orbe(n,dt){let v=.06;if(mode==='parle'){an.getByteFrequencyData(fq);let s=0;for(let i=2;i<26;i++)s+=fq[i];v=Math.min(1,s/24/150)}else if(mode==='ecoute')v=.1+.9*Math.min(1,niveau*14);else if(mode==='pense')v=.22+.12*Math.sin(n*4);O.image(n,dt,v,mode==='pense'?3.2:1)}
// Les réglages de l’utilisateur : relus à chaque changement dans la fenêtre
window.regle=()=>fetch('/reglages.json').then(r=>r.json()).then(r=>{REG=r;O.teinte(r.lueur);document.documentElement.style.setProperty('--a',O.accent());if(vol)vol.gain.value=r.volume}).catch(()=>{});regle();
etat('repos');
