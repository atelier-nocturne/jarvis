# Voix de Jarvis. Lit des demandes JSON ligne par ligne, rend du son en morceaux : [id u32][taille u32][pcm16 24 kHz]. Taille 0 = fini.
# S'arrête toute seule après 4 minutes sans parler, pour rendre la mémoire au Mac.
import sys, os, json, struct, threading, queue, re, time
sortie = os.fdopen(os.dup(1), 'wb', buffering=0); os.dup2(2, 1)  # les messages des bibliothèques ne polluent pas le son
import numpy as np, mlx.core as mx
from mlx_audio.tts.utils import load_model
ICI = os.path.dirname(os.path.abspath(__file__)); file = queue.Queue(); coupes = set()
REF = dict(ref_audio=os.path.join(ICI, 'british-court.wav'), ref_text="Tu as reçu vingt-trois mails, et trois comptent vraiment.")
def lit():
    for l in sys.stdin:
        d = json.loads(l)
        if 'coupe' in d: coupes.add(d['coupe'])
        else: file.put(d)
    os._exit(0)
threading.Thread(target=lit, daemon=True).start()
def envoie(i, b=b''): sortie.write(struct.pack('<II', i, len(b)) + b)
def phrases(t):
    r = ['']
    for p in re.findall(r'[^.!?]+[.!?]*\s*', t) or [t]:
        if r[-1] and len(r[-1]) + len(p) > 180: r.append('')
        r[-1] += p
    return [x.strip() for x in r if x.strip()]
def parle(m, t):
    mx.random.seed(3)
    for q in m.generate(text=t, lang_code='French', stream=True, streaming_interval=.6, max_tokens=int(60 + len(t) * 2.2), **REF): yield np.array(q.audio)
m = load_model('mlx-community/Qwen3-TTS-12Hz-0.6B-Base-4bit'); mx.set_cache_limit(300 * 1024 * 1024)
for _ in parle(m, 'Oui ?'): pass
envoie(0)
while True:
    try: d = file.get(timeout=240)
    except queue.Empty: os._exit(0)
    i = d['id']
    try:
        for p in phrases(d['texte']):
            for a in parle(m, p):
                if i in coupes: break
                envoie(i, (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes())
            if i in coupes: break
    except Exception as e: print('voix', repr(e), file=sys.stderr, flush=True)
    coupes.discard(i); envoie(i)
