s=open('base.html').read()
def cut(a,b):
    global s
    i=s.index(a);j=s.index(b,i);s=s[:i]+s[j:]
css=s[s.index('<style>')+7:s.index('</style>')]
import re
L=css.split('\n');keep=[]
for l in L:
    if re.match(r'#menu|#vx|#lu|#w\{|#w h2|#ph|#nb|@media\(max',l): continue
    keep.append(l)
css='\n'.join(keep).replace('background:#17120f url(@@W@@) center/cover;','background:transparent;').replace('.fly{position:fixed;left:0;top:0;z-index:9;margin:0;will-change:transform;box-shadow:0 14px 34px rgba(0,0,0,.4)}','').replace('#lu{display:none}','')
css=re.sub(r'\.fl\{height.*?\n','',css)
css=css.replace('.src span:last-child{margin-left:auto;font-variant-numeric:tabular-nums}','').replace(';color-scheme:dark','')
css+='''.tk b{margin-left:auto;color:var(--a);font-weight:600}.cue.v{opacity:1}.tx{max-height:300px;overflow-y:auto;white-space:pre-wrap;font-size:14px;line-height:1.5;padding-bottom:12px;user-select:text;-webkit-user-select:text;overscroll-behavior:contain}.tx::-webkit-scrollbar{display:none}.att{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--t2)}#bd>.vide{padding:0 0 10px}
'''
css=css.replace('--a:#ff6a2b','--a:#4cc4ff').replace('color:#1d0a01','color:#00121c').replace('#on{width:46px;height:30px;flex:none}','#on{position:absolute;left:0;top:0;width:150px;height:150px;transform-origin:0 0;will-change:transform;opacity:0;transition:opacity .22s}.on #on{opacity:1}.hd{padding-left:58px}.grand .hd{padding:148px 0 0;min-height:176px}.grand #tx{text-align:center}.grand #tx>.bye{left:0;right:0}')
css+='''#mi{position:absolute;left:0;right:0;opacity:0;pointer-events:none;transition:opacity .25s}.mini #mi{opacity:1;pointer-events:auto}
.m{display:flex;align-items:center;gap:12px;height:44px;padding:0 10px 0 16px;font-size:13px;line-height:17px}.m i{width:14px;height:14px;flex:none;border-radius:50%;background:conic-gradient(from 0deg,transparent 15%,var(--a));-webkit-mask:radial-gradient(circle,transparent 4.4px,#000 5px);animation:tourne .9s linear infinite}.m span{flex:1;min-width:0}.m b,.m em{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-style:normal}.m b{font-weight:600}.m em{font-size:12px;color:var(--t2)}.m em:empty{display:none}.m button{width:28px;height:28px;flex:none;border-radius:14px;transition:background-color .15s,transform .2s var(--e);text-align:center;font-size:12px;color:var(--t2)}.m button:hover{background:var(--f);color:var(--t)}@keyframes tourne{to{transform:rotate(1turn)}}
.mm{background:var(--f);border-radius:17px}.mm .m{height:48px}
'''
html='''<!doctype html><html lang="fr"><meta charset="utf-8"><title>Jarvis</title>
<style>'''+css+'''</style>
<div id="j" role="status"><div id="c"><div id="in"><canvas id="on" width="300" height="300"></canvas><div class="hd"><div id="tx"></div></div><div id="bd"></div></div><div id="mi"></div></div></div>
<script>
'''
gm=s[s.index("const GM='")+10:s.index("</svg>';",s.index("const GM='"))+6]
js=open('orbe.js').read()+open('ui.js').read().replace('@@GM@@',gm)
open('public/index.html','w').write(html+js+'</script></html>\n')
open('public/reglages.html','w').write(open('reglages.html').read().replace('@@ORBE@@',open('orbe.js').read()))
