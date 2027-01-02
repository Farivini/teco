import { test, expect } from '@playwright/test';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { AID, Match } from '../src/street/match.ts';
import { RING } from '../src/street/field.ts';
// Server dependency is intentionally isolated; import only when this opt-in test runs.
const enabled=process.env.TECO_BROWSER_ONLINE==='1';
test('online: sala por link, chat texto, cinco lugares, teco e revanche', async({browser})=>{
  test.skip(!enabled,'Execute com servidor local e VITE_SALA_URL.');
  test.setTimeout(240000);
  const {default:WS}=await import('../server/node_modules/ws/wrapper.mjs');
  await RAPIER.init();
  const base=process.env.TECO_TEST_SERVER??'http://127.0.0.1:8787', origin='http://127.0.0.1:4175', tag=Date.now().toString(36).slice(-5);
  const sockets:any[]=[];
  const a=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true}),b=await browser.newPage({viewport:{width:852,height:393},hasTouch:true,isMobile:true});
  const errors:string[]=[]; for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
  try {
    await a.goto('/rua.html');await expect(a.locator('#loading')).toHaveAttribute('data-result','ok',{timeout:60000});
    await a.locator('#create-room').tap();await a.getByRole('textbox',{name:'Nick',exact:true}).fill('A'+tag);await a.getByRole('button',{name:'Continuar',exact:true}).tap();
    await expect(a.locator('#picker')).toBeVisible({timeout:45000});await a.locator('#picker .main').tap();
    await expect(a.locator('.online-players li')).toHaveCount(1,{timeout:20000});const code=(await a.locator('.online-panel h1').textContent())!.split(' ').at(-1)!;
    expect(new URL(a.url()).searchParams.get('sala')).toBe(code);
    await b.goto('/rua.html?sala='+code);await expect(b.getByRole('textbox',{name:'Nick',exact:true})).toBeVisible({timeout:60000});await b.getByRole('textbox',{name:'Nick',exact:true}).fill('B'+tag);await b.getByRole('button',{name:'Continuar',exact:true}).tap();
    await expect(b.locator('#picker')).toBeVisible({timeout:45000});await b.locator('#picker .main').tap();
    await expect(a.locator('.online-players li')).toHaveCount(2,{timeout:25000});
    await a.getByRole('textbox',{name:'Mensagem do chat'}).fill('<img src=x onerror=alert(1)>');await a.getByRole('button',{name:'Enviar',exact:true}).tap();
    await expect(b.getByRole('log')).toContainText('<img src=x onerror=alert(1)>');await expect(b.getByRole('log').locator('img')).toHaveCount(0);
    // Three headless protocol peers make all five positions visible in both real browser views.
    const v=(await a.locator('#loading').getAttribute('data-version'))!;
    for(let i=0;i<3;i++){
      const ws=new WS(base.replace(/^http/,'ws')+'/room/'+code,{origin});sockets.push(ws);let match:Match|undefined, seq=-1;
      await new Promise<void>((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
      ws.on('message',(raw:any)=>{const m=JSON.parse(String(raw));if(m.type==='state'){
        const s=m.state;
        if(s.phase==='lobby'){const mine=s.players.find((x:any)=>x.id===m.me);if(mine&&!mine.ready)ws.send(JSON.stringify({type:'ready',ready:true}));return;}
        if(!match&&s.phase==='play')match=s.snapshot?Match.load(s.snapshot):new Match(s.seed,s.stake,RING,s.players.length,AID,s.players.map((p:any)=>p.shooter),true);
        if(s.snapshot&&s.seq>seq)match=Match.load(s.snapshot);
      }else if(match&&(m.type==='shot'||m.type==='fact')&&m.seq>seq){seq=m.seq;match.apply(m.type==='shot'?m.shot:m.fact);if(match.round){while(match.round.running)match.round.step();match.settle();}ws.send(JSON.stringify({type:'snapshot',seq,snapshot:match.save(),summary:match.summary()}));}
      else if(m.type==='snapshot'){match=Match.load(m.snapshot);ws.send(JSON.stringify({type:'seen',seq:m.seq}));}});
      ws.send(JSON.stringify({type:'hello',nick:'C'+tag+i,key:crypto.randomUUID(),shooter:'tradicional',version:v}));
    }
    await expect(a.locator('.online-players li')).toHaveCount(5,{timeout:25000});
    await a.getByRole('button',{name:'Estou pronto'}).tap();await b.getByRole('button',{name:'Estou pronto'}).tap();await expect(a.getByRole('button',{name:'Começar',exact:true})).toBeEnabled({timeout:30000});await a.getByRole('button',{name:'Começar',exact:true}).tap();
    await expect(a.locator('#loading')).toHaveAttribute('data-phase','aim',{timeout:30000});await expect(b.locator('#loading')).toHaveAttribute('data-phase','watch',{timeout:30000});
    await expect(a.locator('#points .side:visible')).toHaveCount(5);await expect(b.locator('#points .side:visible')).toHaveCount(5);
    await a.evaluate(()=> (document.activeElement as HTMLElement)?.blur());for(let i=0;i<10;i++)await a.keyboard.press('ArrowUp');await a.evaluate(()=>{const seen:string[]=[],box=document.getElementById('loading')!;(window as any).path=seen;new MutationObserver(()=>{const p=box.dataset.phase!;if(seen.at(-1)!==p)seen.push(p);}).observe(box,{attributes:true,attributeFilter:['data-phase']});});await a.keyboard.press('Space');
    await expect(b.locator('#loading')).toHaveAttribute('data-shots','1',{timeout:60000});
    // Do estalo ao resultado a câmera de quem jogou não pula para a visão de cima.
    const path=await a.evaluate(()=>(window as any).path as string[]);expect(path).toContain('sent');expect(path.slice(path.indexOf('sent'),path.indexOf('fly'))).not.toContain('watch');
    await expect(b.locator('#loading')).toHaveAttribute('data-phase','aim',{timeout:90000});
    for(const ws of sockets){ws.send(JSON.stringify({type:'leave'}));await new Promise(r=>setTimeout(r,800));}
    a.once('dialog',d=>void d.dismiss());await a.locator('#reset').tap({force:true});await expect(a.locator('body')).toHaveClass(/online/); // um toque sem querer não tira ninguém
    a.once('dialog',d=>void d.accept());await a.locator('#reset').tap({force:true});
    await expect(b.locator('.online-result')).toContainText(/ganhou|Empate/,{timeout:90000});
    await expect(b.locator('.online-result')).toContainText(/Faltam? \d+ vitórias? online para você liberar a Boitatá|Amistoso/);
    await b.getByRole('button',{name:'Jogar de novo'}).tap();await expect(b.getByRole('log')).toBeVisible();
    expect(errors).toEqual([]);
  }finally{for(const s of sockets)s.terminate();await a.close();await b.close();}
});

test('online: a mesma sala em duas abas fica na última, sem uma derrubar a outra', async({browser})=>{
  test.skip(!enabled,'Execute com servidor local e VITE_SALA_URL.');test.setTimeout(180000);
  const home=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true}),a=await home.newPage();
  // conta quantas conexões cada aba abriu
  await home.addInitScript(()=>{const W=WebSocket;(window as any).opened=0;(window as any).WebSocket=class extends W{constructor(u:string|URL){super(u);(window as any).opened++;}};});
  const opened=()=>Promise.all([a,b].map(p=>p.evaluate(()=>(window as any).opened as number)));
  await a.goto('/rua.html');await expect(a.locator('#loading')).toHaveAttribute('data-result','ok',{timeout:60000});await a.locator('#create-room').tap();await a.getByRole('textbox',{name:'Nick',exact:true}).fill('D'+Date.now().toString(36).slice(-5));await a.getByRole('button',{name:'Continuar',exact:true}).tap();
  await expect(a.locator('#picker')).toBeVisible({timeout:45000});await a.locator('#picker .main').tap();await expect(a.locator('.online-players li')).toHaveCount(1,{timeout:20000});
  const b=await home.newPage();await b.goto(a.url());await expect(b.locator('.online-players li')).toHaveCount(1,{timeout:60000});
  await expect(a.locator('.online-panel h1').first()).toHaveText('Jogo aberto em outro lugar');const before=await opened();await b.waitForTimeout(6000);expect(await opened(),'ninguém fica caindo e voltando').toEqual(before);await expect(b.locator('.online-players li')).toHaveCount(1);
  await a.getByRole('button',{name:'Jogar aqui'}).tap();await expect(a.locator('.online-players li')).toHaveCount(1);await expect(b.locator('.online-panel h1').first()).toHaveText('Jogo aberto em outro lugar');await home.close();
});
