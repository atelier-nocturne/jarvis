# Dictée de Jarvis (Whisper large v3 turbo, sur le Mac). Lit {id, hz, son: pcm16 en base64} ligne par ligne, rend [id u32][taille u32][texte], puis taille 0.
# Le son reste en mémoire, rien n'est écrit. S'arrête seule après JARVIS_GARDE minutes sans servir.
import sys, os, json, struct, threading, queue, base64, glob
sortie = os.fdopen(os.dup(1), 'wb', buffering=0); os.dup2(2, 1); file = queue.Queue(); ICI = os.path.dirname(os.path.abspath(__file__))
def lit():
    for l in sys.stdin: file.put(json.loads(l))
    os._exit(0)
threading.Thread(target=lit, daemon=True).start()
import numpy as np, mlx.core as mx
from math import gcd
from scipy.signal import resample_poly
from mlx_audio.stt.utils import load_model
m = load_model(glob.glob(os.path.join(ICI, 'hf/hub/models--mlx-community--whisper-large-v3-turbo-4bit/snapshots/*'))[0]); mx.set_cache_limit(100 * 1024 * 1024)
# Des phrases d'exemple valent mieux qu'une liste de noms : une liste le fait bégayer.
MOTS = 'Jarvis, mets Blinding Lights de The Weeknd sur Spotify. Jarvis, joue du Orelsan, du Stromae, du Ninho, du Jul. l’utilisateur utilise ' + ', '.join(x for x in json.load(open(os.path.join(ICI, '../public/reglages.json')))['mots'] if x != 'Jarvis') + '.'
def ecoute(a): return m.generate(a, language='fr', initial_prompt=MOTS, temperature=0.0, return_timestamps=False, condition_on_previous_text=False).text.strip()
def envoie(i, b=b''): sortie.write(struct.pack('<II', i, len(b)) + b)
ecoute(np.zeros(16000, 'float32')); envoie(0)
while True:
    try: d = file.get(timeout=60 * float(os.environ.get('JARVIS_GARDE', 10)))
    except queue.Empty: os._exit(0)
    t = ''
    try:
        a = np.frombuffer(base64.b64decode(d['son']), '<i2').astype('float32') / 32768; g = gcd(16000, d['hz']); a = resample_poly(a, 16000 // g, d['hz'] // g).astype('float32')
        a *= min(20, .9 / max(1e-4, float(np.percentile(np.abs(a), 99.9)))); a = np.clip(a, -1, 1); t = ecoute(a)
        if len(t.split()) > 4 + 6 * len(a) / 16000: t = ''  # plus de mots que le temps n'en permet : inventé
    except Exception as e: print('oreille', repr(e), file=sys.stderr, flush=True)
    if t: envoie(d['id'], t.encode())
    envoie(d['id'])
