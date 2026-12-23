import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProceduralHand, gripCenter, marbleRadius } from '../src/hand/model.ts';

test('mão tem uma única superfície fechada e dois pontos de apoio da burquinha', () => {
  const hand=new ProceduralHand(),g=hand.skin.geometry;
  const positions=g.attributes.position,indices=g.index!.array,n=positions.count;
  const roots=Int32Array.from({length:n},(_,i)=>i),edges=new Map<number,number>();
  function root(i:number){while(roots[i]!==i){roots[i]=roots[roots[i]];i=roots[i];}return i;}
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3],key=Math.min(a,b)*n+Math.max(a,b);
    edges.set(key,(edges.get(key)??0)+1);roots[root(a)]=root(b);
  }
  assert.equal(new Set(Array.from({length:n},(_,i)=>root(i))).size,1);
  assert.equal([...edges.values()].filter(count=>count!==2).length,0);
  assert.ok(Array.from(g.attributes.normal.array).every(Number.isFinite));
  assert.ok(indices.length/3<100000);
  // Two sides of the grip must touch the glass to within a millimeter.
  let left=Infinity,right=Infinity;
  for(let i=0;i<n;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const d=Math.hypot(x-gripCenter.x,y-gripCenter.y,z-gripCenter.z);
    if(x<gripCenter.x)left=Math.min(left,d);else right=Math.min(right,d);
  }
  assert.ok(Math.abs(left-marbleRadius)<.1);
  assert.ok(Math.abs(right-marbleRadius)<.1);
  g.computeBoundingBox();assert.ok(Math.abs(g.boundingBox!.min.y)<.1);
  assert.equal(hand.nails.length,5);
  console.log({vertices:n,triangles:indices.length/3,closedEdges:edges.size,leftCm:left,rightCm:right,groundCm:g.boundingBox!.min.y});
});

test('polegar retrai para carregar, volta ao contato e estende após a saída', () => {
  const hand=new ProceduralHand(),positions=hand.skin.geometry.attributes.position;
  const vertex=gripCenter.clone();
  function clearance(charge:number,extension:number){
    hand.pose(charge,extension);hand.root.updateMatrixWorld(true);hand.skin.skeleton.update();
    let distance=Infinity;
    for(let i=0;i<positions.count;i++){
      if(positions.getX(i)<gripCenter.x)continue;
      hand.skin.getVertexPosition(i,vertex);
      distance=Math.min(distance,vertex.distanceTo(gripCenter));
    }
    return distance;
  }
  const rest=clearance(0,0),charged=clearance(1,0),contact=clearance(0,0),extended=clearance(0,1);
  assert.ok(Math.abs(rest-marbleRadius)<.1);
  assert.ok(charged>rest+.15);
  assert.equal(contact,rest);
  assert.ok(extended>rest+.5);
  const ao=hand.skin.geometry.attributes.skinOcclusion.array;
  assert.ok(Array.from(ao).every(v=>Number.isFinite(v)&&v>=.59&&v<=1));
  console.log({rest,charged,contact,extended});
});
