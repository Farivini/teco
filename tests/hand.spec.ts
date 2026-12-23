import {test, expect} from '@playwright/test';

for (const viewport of [{width:393,height:852},{width:852,height:393}]) {
  test(`mão procedural e teco em ${viewport.width}x${viewport.height}`, async ({browser}) => {
    const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto('/hand.html');
    const state=page.locator('#loading');
    await expect(state).toHaveAttribute('data-result','ok',{timeout:30000});
    await expect(state).toHaveAttribute('data-phase','ready');
    await expect(state).toHaveAttribute('data-ball-z','-5.820');
    const data=()=>state.evaluate(e=>({...e.dataset}));
    const before=await data();
    expect(Number(before.triangles)).toBeGreaterThan(1000);
    expect(Number(before.triangles)).toBeLessThan(100000);
    const flick=page.locator('#flick');
    const box=(await flick.boundingBox())!;
    // Real CDP touch held for the time needed to charge.
    const session=await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    await expect(state).toHaveAttribute('data-phase','charge');
    await expect.poll(async()=>Number((await data()).thumb),{timeout:15000}).toBeGreaterThan(.055);
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(state).toHaveAttribute('data-phase','roll',{timeout:15000});
    await expect.poll(async()=>Number((await data()).ballZ),{timeout:15000}).toBeLessThan(-12);
    await expect.poll(async()=>Number((await data()).ballY),{timeout:15000}).toBeLessThan(1.2);
    await page.locator('#reset').tap();
    await expect(state).toHaveAttribute('data-phase','ready');
    await expect(state).toHaveAttribute('data-ball-z','-5.820');
    await page.locator('#view-toggle').tap();
    await expect(page.locator('#view-toggle')).toHaveText('Primeira pessoa');
    await page.locator('#view-toggle').tap();
    await expect(page.locator('#view-toggle')).toHaveText('Ver de lado');
    expect(errors).toEqual([]);
    await page.close();
  });
}
