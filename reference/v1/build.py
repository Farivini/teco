from pathlib import Path
def read(n):return Path(n).read_text()
a=read('three.js');a=a[a.index('/**'):]
a='!'+a if a.startswith('function') else a.replace('function(t,e){','!function(t,e){',1)
b=read('rapier.cjs').split('//# sourceMappingURL=')[0]
out=read('top.html')+'\n<!-- Three.js r160\n'+read('three.license')+'\n@dimforge/rapier3d-deterministic-compat 0.17.3 • Dimforge\n'+read('rapier.license')+'-->\n<script>'+a+'\n</script>\n<script>const R={};((exports)=>{'+b+'\n})(R);</script>\n<script>\n"use strict";\n'+''.join(read(n)+'\n' for n in ['physics.js','render.js','game.js'])+'</script></body></html>'
Path('Teco-v1.html').write_text(out)
