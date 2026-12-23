const T=THREE,$=s=>document.getElementById(s),vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.018,54);
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:false,alpha:false,powerPreference:'high-performance'});
scene.add(cam);
scene.fog=new T.FogExp2(0xffca8e,.079);
const hemi=new T.HemisphereLight(0xfff4e6,0x92634d,1.6),sun=new T.DirectionalLight(0xffd199,2.2);
sun.position.set(-5,4,-4);scene.add(hemi,sun);
function mesh(g,m,parent=scene){let o=new T.Mesh(g,m);parent.add(o);return o}
function mat(c){return new T.MeshStandardMaterial({color:c,roughness:.8})}
function shader(vs,fs,uniforms={},opt={}){return new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,...opt})}
const sky=mesh(new T.SphereGeometry(41,32,16),shader(`
 varying vec3 d;
 void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,`
 varying vec3 d;
 void main(){
 vec3 n=normalize(d);float y=max(n.y,0.);
 vec3 rgb=mix(vec3(1.,.805,.565),vec3(.36,.565,.723),smoothstep(0.,.45,y));
 float r=distance(n,normalize(vec3(-.194,.132,-1.)));
 rgb+=vec3(1.,.57,.22)*(.32*exp(-5.*r)+.54*exp(-15.*r)+.86*(1.-smoothstep(.035,.039,r)));
 gl_FragColor=vec4(rgb,1.);}
`,{},{side:T.BackSide,depthWrite:false}));
sky.renderOrder=-1;
function noiseMap(){
 let arr=new Uint8Array(256*256),r=rng(77);
 for(let i=0;i<arr.length;i++)arr[i]=r()*256;
 const tex=new T.DataTexture(arr,256,256,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;return tex
}
const noise=noiseMap();
let shadows=Array.from({length:7},()=>vec(90,90,1));
const soil=shader(`
 attribute float sand; varying vec3 pos,n;varying float loose;
 void main(){pos=position;n=normal;loose=sand;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
`,`
 varying vec3 pos,n;varying float loose;uniform sampler2D grit;uniform vec3 balls[7];
 float dust(vec2 x){return texture2D(grit,x).r-.5;}
 void main(){
 vec2 p=pos.xz;float a=dust(p*.032),b=dust(p*.125),c=dust(p*.59),e=dust(p*1.47);
 float light=dot(normalize(n),normalize(vec3(-.92,.37,-.62)));
 float speck=a*.128+b*.125+c*.17+e*.115;
 float s=smoothstep(.12,.91,loose+.27*a+.105*b);
 vec3 col=mix(vec3(.785,.51,.32),vec3(.515,.273,.18),s)+speck*vec3(1.,.87,.64);
 col+=.128*smoothstep(.255,.39,c+.30*e);
 float ring=abs(length(p-vec2(0.,-2.7))-.88+.004*a+.006*b);
 float chalk=1.-smoothstep(.018,.026+fwidth(ring)+.012*c,ring);
 col=mix(col,vec3(1.,.959,.831)+.22*c,chalk*(.945+.32*e));
 float shade=1.;
 for(int i=0;i<7;i++){
 vec2 r=p-balls[i].xy;float h=balls[i].z;
 if(dot(r,r)>.12 && h<1.)continue;
 vec2 k=r-vec2(.073,.055)*(1.+h);
 float u=dot(k,vec2(.8,.6)),v=dot(k,vec2(-.6,.8));
 float d=length(vec2(u*.61,v));
 shade*=1.-(.51*(1.-smoothstep(.067,.106,d))+.39*(1.-smoothstep(.0,.109,length(r))))/(1.+h);
 col+=vec3(.32,.225,.074)*(1.-smoothstep(.01,.055,length(r-vec2(.13,.095))))/(1.+h);
 }
 float farSide=smoothstep(2.2,5.,abs(pos.x)+a*.54+b*.23);
 float treePatch=smoothstep(.085,.28,a*.72+b*.26+.062*c);
 shade*=1.-farSide*(.27+.31*treePatch);
 col*=mix(vec3(.63,.69,.825),vec3(1.17,1.15,1.04),smoothstep(-.09,.55,light));
 col*=mix(vec3(.23,.264,.388),vec3(1.),shade);
 float dist=length(cameraPosition-pos);
 gl_FragColor=vec4(mix(col,vec3(1.,.794,.57),smoothstep(2.,16.,dist)*.89),1.);
 }`,{grit:{value:noise},balls:{value:shadows}});
let ground,stones,contacts;
const stoneG=new T.IcosahedronGeometry(1,1),stoneM=mat(0xffffff),discG=new T.CircleGeometry(1,13).rotateX(-PI/2),discM=new T.MeshBasicMaterial({color:0x321a21,transparent:true,opacity:.46,depthWrite:false});
const dummy=new T.Object3D();
function instance(obj,i,x,y,z,w,h,d,c,rz=0,ry=0){
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,ry,rz);dummy.updateMatrix();obj.setMatrixAt(i,dummy.matrix);if(c)obj.setColorAt(i,new T.Color(c))
}
function buildField(f){
 if(ground){scene.remove(ground,stones,contacts);ground.children.forEach(t=>t.geometry.dispose());stones.dispose();contacts.dispose()}
 let pts=[],indices=[];
 for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){
  let k=i*(N+1)+j;pts.push(i*D-8,f.h[k],j*D-8);
  if(i<N&&j<N)indices.push(k,k+1,k+N+1,k+N+1,k+1,k+N+2)
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('sand',new T.BufferAttribute(f.soft,1));g.setIndex(indices);g.computeVertexNormals();ground=new T.Group();scene.add(ground);
 // Partes distantes fora do frustum não são enviadas à GPU. Os vértices e normais são compartilhados.
 for(let a=0;a<N;a+=20)for(let b=0;b<N;b+=20){
  const tile=new T.BufferGeometry(),ids=[];
  for(let x=a;x<a+20;x++)for(let z=b;z<b+20;z++){
   let j=(x*N+z)*6;
   for(let u=0;u<6;u++)ids.push(indices[j+u])
  }
  for(const key of Object.keys(g.attributes))tile.setAttribute(key,g.attributes[key]);
  tile.setIndex(ids);
  tile.boundingSphere=new T.Sphere(vec(a*D-7,0,b*D-7),1.54);
  mesh(tile,soil,ground)
 }
 let r=rng(f.seed);
 stones=new T.InstancedMesh(stoneG,stoneM,f.rocks.length);contacts=new T.InstancedMesh(discG,discM,f.rocks.length);
 scene.add(stones,contacts);
 f.rocks.forEach(({x,y,z,r:a},i)=>{
  instance(stones,i,x,y,z,a,a,a,[0x946556,0x845445,0xad7755,0x966e57,0x71514a][Math.floor(r()*5)],r()*4);
  instance(contacts,i,x+.47*a,f.height(x+.47*a,z+.32*a)+.003,z+.32*a,a*1.4,1,a,null,0,-.57)
 })
}
function distanceScenery(){
 const rand=rng(800),boxes=[],crowns=[],grass=[];
 for(let k=0;k<85;k++){
  let a=k*2*PI/85,x=Math.cos(a),z=Math.sin(a),d=13+rand()*8,h=.65+rand()*1.02;
  crowns.push([d*x,-.35,d*z,2.9,h,2.8,0x565659]);
  if(k%2||Math.abs(x)<.35&&z<0)continue;
  d=8.4+rand()*2.9;h=1.13+rand()*1.26;
  boxes.push([d*x,h*.4,d*z,.115,h,.115,0x422e29]);
  for(let j=0;j<10;j++)crowns.push([x*d+rand()*1.7-.85,h+rand()*.92-.36,d*z+rand()*1.4-.7,.38+rand()*.45,.4+rand()*.42,.64,[0x394633,0x596032,0x8b802d,0x383f30][j%4]])
 }
 for(let side of [-1,1]){
  for(let i=0;i<29;i++){
   let x=side*4.8,z=7-i*.53;
   boxes.push([x,.30,z,.105,.8+rand()*.15,.14,0x624131,rand()*.13-.065]);
   if(i%5===0)for(let y of [.25,.58])boxes.push([x,y,z-1.31,.064,.073,2.68,0x845534]);
  }
  for(let i=0;i<740;i++){
   let x=side*(3.45+rand()*1.4),z=rand()*15-7.5,h=.15+rand()*.38;
   grass.push([x,h*.33,z,.036,h,.039,[0x85732d,0xa18736,0xcda052,0x636121][i%4],rand()*1.4-.7])
  }
 }
 for(let i=0;i<11;i++){
  let x=-10+i*2.05,z=-10.4-rand()*1.7,h=.4+rand()*.36;
  boxes.push([x,h/2-.078,z,1.88,h,2,[0xcd8f63,0xd6ad70,0x978075][i%3]]);
  for(let side of [-1,1])boxes.push([x+side*.5,h+.07,z,1.18,.105,2.22,0x984524,-side*.30]);
  for(let dx of [-.48,.4])boxes.push([x+dx,.22,z+1.01,.27,.30,.04,0x503736])
 }
 for(let j=0;j<3;j++){
  let x=j===0?3.6:j===1?1.93:.32,z=-6.9-5*j,h=1.86+j*.1;
  boxes.push([x,h/2,z,.052,h,.05,0x4e3730],[x,h-.115,z,.46,.037,.055,0x413334]);
  if(j===2)break;
  for(let offset of [-.155,.155]){
   let line=[];for(let i=0;i<=24;i++){let t=i/24;line.push(vec(x-1.65*t+offset,h-.1+t*.1-.9*t*(1-t),z-5*t))}
   scene.add(new T.Line(new T.BufferGeometry().setFromPoints(line),new T.LineBasicMaterial({color:0x503638})))
  }
 }
 for(let [arr,geo] of [[boxes,new T.BoxGeometry()],[crowns,new T.IcosahedronGeometry(1,0)],[grass,new T.ConeGeometry(1,1,3)]]){
  const material=new T.MeshLambertMaterial();
  for(let part=0;part<8;part++){
   const section=arr.filter(p=>Math.floor(4+Math.atan2(p[2],p[0])*4/PI)%8===part);
   if(!section.length)continue;
   let obj=new T.InstancedMesh(geo,material,section.length);section.forEach((p,i)=>instance(obj,i,...p));scene.add(obj)
  }
 }
 const base=mesh(new T.PlaneGeometry(70,70),new T.MeshBasicMaterial({color:0xb88550}));base.rotation.x=-PI/2;base.position.y=-.12;
}
distanceScenery();
const orbGeo=new T.SphereGeometry(rad,36,24),targetGeo=new T.SphereGeometry(rad,22,14);
const palette=[
 [[.017,.46,.62],[.09,1.,.97],[1.,.97,.68]],
 [[.87,.055,.024],[1.,.43,.032],[1.,.94,.53]],
 [[.12,.19,.89],[.19,.72,1.],[.94,.97,1.]],
 [[.027,.56,.28],[.68,1.,.08],[.97,.99,.47]],
 [[.94,.5,.013],[1.,.79,.049],[1.,.99,.75]],
 [[.63,.07,.64],[1.,.32,.74],[1.,.83,.87]],
 [[.009,.55,.66],[.25,.98,.96],[1.,.86,.41]]
];
const orbs=palette.map(([base,band,edge],i)=>mesh(i?targetGeo:orbGeo,shader(`
varying vec3 pos,n,local;
void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;local=normal;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}
`,`
varying vec3 pos,n,local;
uniform vec3 base,band,edge;uniform float id;
void main(){
 vec3 N=normalize(n),V=normalize(cameraPosition-pos),r=reflect(-V,N);
 float d=clamp(dot(N,V),0.,1.),rim=pow(1.-d,2.);
 vec3 a=normalize(local);float ph=id*1.07+.45;
 float u=a.x*cos(ph)-a.y*sin(ph),v=a.x*sin(ph)+a.y*cos(ph);
 float t=(v+.27*sin(u*(3.35+mod(id,3.))+1.6*id+a.z*1.8)+.10*u)*(.92+.32*id);
 float strip=1.-smoothstep(.19,.23,abs(t));
 float strand=1.-smoothstep(.036,.064,abs(t+.085));
 vec3 incoming=refract(-V,N,.665);
 vec3 exitN=normalize(N-2.*dot(N,incoming)*incoming);
 vec3 through=refract(incoming,-exitN,1.505);
 vec3 env=mix(vec3(.64,.34,.17),vec3(.64,.89,1.),smoothstep(-.16,.12,through.y));
 float lens=1.-smoothstep(.81,.95,d);
 vec3 body=base*(.39+.56*d-.24*N.y)+env*(.13+.24*lens);
 body*=1.-.52*smoothstep(.31,.63,lens);
 
 body=mix(body,band*(.39+.67*d),strip*smoothstep(.25,.74,d));
 body=mix(body,edge,strand*.88*smoothstep(.21,.8,d));
 float thread=a.z*.68-a.y*.39+sin(4.*u+id)*.16;
 body=mix(body,band,.61*(1.-smoothstep(.045,.093,abs(thread)))*smoothstep(.2,.86,d));
 body+=band*.39*(1.-smoothstep(.022,.047,abs(t-.31)));
 body+=.32*edge*pow(max(0.,dot(N,normalize(vec3(.39,-.54,.74)))),10.);
 float fres=smoothstep(.14,.86,r.y);
 body=mix(body,vec3(.88,.93,1.),.33*fres);
 body*=.60+.44*smoothstep(.06,.43,d);
 body+=vec3(1.,.89,.63)*rim*.97;
 body+=vec3(1.,.995,.89)*(smoothstep(.962,.978,dot(r,normalize(vec3(-.67,.73,.07))))*.96+.65*pow(max(0.,dot(r,normalize(vec3(-.52,.8,.28)))),15.));
 body+=vec3(.8,.92,1.)*smoothstep(.989,.997,dot(r,normalize(vec3(.5,.84,.1))));
 body+=vec3(.74,.92,1.)*.32*smoothstep(.86,.99,r.y)*smoothstep(-.17,.38,r.x);
 body+=vec3(1.,.85,.55)*.54*(1.-smoothstep(.0,.08,abs(d-.39)))*max(0.,-N.y);
 body+=vec3(.9,.96,1.)*.44*smoothstep(.955,.987,dot(r,normalize(vec3(-.92,.24,-.42))));
 gl_FragColor=vec4(body,1.);
}`,{base:{value:base},band:{value:band},edge:{value:edge},id:{value:i}})));
// As pontas ficam no espaço da câmera, à frente do plano de jogo.
const handWorld=new T.Scene(),handAnchor=new T.Group();
handWorld.add(handAnchor,hemi.clone(),sun.clone());
const fingers=[],skin=mat(0xe18a60),nail=mat(0xffbf9a),tipGeo=new T.SphereGeometry(1,22,14);
for(let side of [-1,1]){
 const g=new T.Group();handAnchor.add(g);fingers.push(g);
 let finger=mesh(new T.CapsuleGeometry(.094,.83,9,20),skin,g);finger.position.y=-.415;
 let thumb=mesh(tipGeo,nail,g);thumb.scale.set(.068,.098,.019);thumb.position.set(0,-.055,.081);
 g.userData.side=side
}
const lineGeo=new T.BufferGeometry(),aimPts=new Float32Array(18*6);
lineGeo.setAttribute('position',new T.BufferAttribute(aimPts,3));
const guide=mesh(lineGeo,new T.MeshBasicMaterial({color:0xfff7ca,side:T.DoubleSide,transparent:true,opacity:.94,depthTest:true,depthWrite:false}));guide.frustumCulled=false;guide.renderOrder=2;
function aimGuide(p,az){
 let s=Math.sin(az),c=Math.cos(az),j=0;
 for(let i=0;i<6;i++){
  let d=.31+i*.117;
  for(let [l,w] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]){
   let x=p.x+s*(d+l*.07)+w*c*.009,z=p.z-c*(d+l*.07)+w*s*.009;
   aimPts[j++]=x;aimPts[j++]=table.f.height(x,z)+.037;aimPts[j++]=z
  }
 }
 lineGeo.attributes.position.needsUpdate=true
}
let quality=1,W,H,dirty=true;
function resize(){
 dirty=true;W=innerWidth;H=innerHeight;cam.aspect=W/H;
 cam.fov=cam.aspect<.78?66:cam.aspect<1?60:53;cam.updateProjectionMatrix();
 let ratio=Math.min(devicePixelRatio||1,1.75,Math.sqrt(1250000/(W*H)))*quality;
 renderer.setPixelRatio(ratio);renderer.setSize(W,H,false)
}
addEventListener('resize',resize);resize();
const poses=[[[.18,.238,.91],[.165,.221,-.83]],[[.225,.264,1.21],[.13,.26,-.53]],[[.135,.23,.59],[.135,.23,-.59]],[[.145,.192,1.19],[.193,.28,-.59]]];
function drawHands(time,amount){
 let k=Math.tan(cam.fov*PI/360)*.31;
 fingers.forEach((g,i)=>{
  let [x,y,r]=poses[mode][i],side=g.userData.side;
  g.visible=amount<.999;
  let shake=power**2*[.006,.022,.002,.009][mode];
  let j=shake*Math.sin(time*.104+i*2.1),pull=power*(i?.046:.009);
  g.position.set((side*(x+(cam.aspect<.8?-.025:.016)+pull+.47*amount)+j)*k*2,(-y-pull-amount*.36+Math.sin(time*.151+i)*shake)*k*2,-.31);
  g.scale.setScalar(k*2*(cam.aspect<.8?.68:.91));g.rotation.set(.1,side*.18,-r+side*pull*3-j*2)
 })
}
const motes=new Float32Array(20*3),dustG=new T.BufferGeometry();
dustG.setAttribute('position',new T.BufferAttribute(motes,3));
const dustCloud=new T.Points(dustG,new T.PointsMaterial({color:0xffc783,size:.013,opacity:.4,transparent:true,depthWrite:false}));
dustCloud.frustumCulled=false;scene.add(dustCloud);let dustTime=-10000,dustOrigin;
function dustPuff(p,now){dustTime=now;dustOrigin=p}
function drawDust(now){
 let a=(now-dustTime)/510;dustCloud.visible=a<1;
 if(a>=1)return;
 for(let i=0;i<20;i++){
  let d=.05+a*(.045+.02*(i%6));motes[3*i]=dustOrigin.x+d*Math.cos(i*4);motes[3*i+1]=dustOrigin.y-rad+.014+a*(.025+.012*(i%7));motes[3*i+2]=dustOrigin.z+d*Math.sin(i*4)
 }
 dustCloud.material.opacity=.56*(1-a);dustG.attributes.position.needsUpdate=true
}
