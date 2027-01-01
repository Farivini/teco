import * as THREE from 'three';
import { DAPPLE, SKY, shared } from './light.ts';
import { on } from './fx-keys.ts';
/** Com a cor nova, a cena baixa o tom e o vidro sobe o dele. */
const VIVID = on('cor') ? 'gl_FragColor.rgb=max(vec3(0.),mix(vec3(dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722))),gl_FragColor.rgb,1.28));' : '';

/** Cada desenho muda a forma, e não só a cor: dá para distinguir em tela pequena e sem ver cor. */
const KINDS = ['fita', 'lisa', 'olho', 'estrela', 'cafe', 'trancada', 'leite', 'aco', 'boitata', 'boca', 'trovoada'] as const;
export type Kind = typeof KINDS[number];
export type Glass = { tint: number; ribbon: number; second?: number; clear: number; tilt: number; wave: number; glow: number; /** desenho: `fita` nas burquinhas comuns; os outros são das jogadeiras */ kind?: Kind };
/** Vidro traçado por fragmento: refração na entrada e na saída, absorção e fita de cor interna. */
/** A esfera é unitária; o raio em cm é a escala da malha. */
const SPHERE = new THREE.SphereGeometry(1, 48, 32);
export function createMarble(look: Glass) {
  const material = new THREE.ShaderMaterial({ defines: { KIND: KINDS.indexOf(look.kind ?? 'fita') },
    uniforms: { ...shared, radius: { value: 1 }, center: { value: new THREE.Vector3() }, spin: { value: new THREE.Matrix3() },
      tint: { value: new THREE.Color(look.tint) }, ribbon: { value: new THREE.Color(look.ribbon) }, second: { value: new THREE.Color(look.second ?? look.ribbon) }, clear: { value: look.clear }, wave: { value: look.wave } },
    vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: /* glsl */`varying vec3 vP;uniform vec3 center;uniform float radius;uniform mat3 spin;uniform vec3 tint;uniform vec3 ribbon;uniform vec3 second;uniform float clear;uniform float wave;uniform sampler2D tNoise;
      ${DAPPLE}${SKY}
      vec3 world(vec3 d,vec3 from){vec3 c=skyLight(d,sunDir);
        float leaf=smoothstep(.22,.50,d.y)*smoothstep(.35,-.5,d.z);c=mix(c,vec3(.15,.17,.05),leaf*.28*texture2D(tNoise,d.xz*.35).a);
        c=mix(c,vec3(.52,.30,.17),smoothstep(.16,.10,d.y)*smoothstep(.0,.02,d.y)*.7);
        float t=from.y/max(.02,-d.y);vec3 g=from+d*min(t,400.);float near=1.-exp(-length(g.xz-center.xz)/radius*.9);
        vec3 soil=vec3(.42,.205,.108)*mix(.30,1.,near)*(.45+.75*dappleAt(vec3(g.x,0.,g.z)))*(.75+.5*texture2D(tNoise,g.xz/14.).b);
        return mix(c,soil,smoothstep(.015,-.015,d.y));}
      // xy: opacidade da fita e mistura das cores
      #if KIND==0
      vec2 band(vec3 q){float r=length(q),a=atan(q.z,q.x),y=q.y-wave*.62*sin(2.*a-3.1416);float w=.125+.030*cos(a-1.5708);
        float m=smoothstep(w,w-.055,abs(y))*smoothstep(.50,.60,r)*smoothstep(.93,.88,r)*smoothstep(-.30,.12,q.z);return vec2(m,smoothstep(-.05,.05,y));}
      #elif KIND==1 // vidro liso, com poucas bolhas de ar
      vec2 band(vec3 q){float m=0.;m=max(m,smoothstep(.075,.05,length(q-vec3(.30,.22,.42))));m=max(m,smoothstep(.055,.035,length(q-vec3(-.38,-.10,.36))));m=max(m,smoothstep(.05,.03,length(q-vec3(.05,-.46,-.30))));m=max(m,smoothstep(.06,.04,length(q-vec3(-.12,.40,-.45))));return vec2(m*.5,0.);}
      #elif KIND==2 // olho de gato: três lâminas finas cruzadas, em forma de folha
      vec2 band(vec3 q){float h=q.y/.88,w=.60*max(0.,1.-h*h),l=length(q.xz),a=atan(q.z,q.x)+q.y*.5,d=l*abs(sin(1.5*a+.4))*.667;return vec2(smoothstep(.075,.035,d)*smoothstep(w,w-.06,l),smoothstep(w-.20,w-.08,l));}
      #elif KIND==3 // carambola: miolo em estrela de cinco pontas, com a quina das pontas mais escura
      vec2 band(vec3 q){float a=atan(q.z,q.x),l=length(q.xz),t=sqrt(max(0.,1.-q.y*q.y/.60)),r=(.20+.56*pow(.5+.5*cos(5.*a),1.5))*t;return vec2(smoothstep(r,r-.05,l),smoothstep(.62*t,.44*t,l));}
      #elif KIND==4 // cafezinho: vidro marrom com um fio de leite espalhado
      vec2 band(vec3 q){float l=length(q.xz),a=atan(q.z,q.x),y=q.y-.30*sin(a+5.*l)-.10*sin(3.*a+2.);float m=smoothstep(.15,.05,abs(y))*smoothstep(.95,.84,length(q));return vec2(m*.8,smoothstep(.02,.10,abs(y)));}
      #elif KIND==5 // burcão: quatro cordões trançados perto da superfície
      vec2 band(vec3 q){float r=length(q),a=atan(q.z,q.x)+2.1*q.y,s=abs(sin(2.*a));return vec2(smoothstep(.46,.32,s)*smoothstep(.66,.74,r)*smoothstep(.97,.91,r),step(0.,sin(2.*a+1.5708)));}
      #else
      vec2 band(vec3 q){return vec2(0.);}
      #endif
      void main(){vec3 N=normalize(vP-center),I=normalize(vP-cameraPosition);float c=max(0.,-dot(N,I));
        vec3 R=reflect(I,N);float F=.04+.96*pow(1.-c,5.);
        #if KIND>=6
        vec3 q=spin*N;float sun=dappleAt(center),lit=max(0.,dot(N,sunDir)),h=dot(R,sunDir);
        #if KIND==6 // leitosa: vidro branco opaco com rajas por fora
        float veio=q.y+.34*sin(q.x*3.1+q.z*2.2)+.16*sin(q.z*5.3+q.x*1.7),raja=smoothstep(.13,.05,abs(fract(veio*1.15+.12)-.5)*(1.+.8*sin(q.x*2.+q.z*3.))),fio=smoothstep(.07,.03,abs(fract(veio*1.15+.42)-.5));
        vec3 body=mix(mix(tint,ribbon,raja*.9),second,fio*.85);
        vec3 color=body*(vec3(.34,.33,.36)+vec3(1.15,.98,.78)*(.75*lit+.25*smoothstep(-.6,.8,dot(N,sunDir)))*sun*.8);
        color=mix(color,world(R,vP)*mix(.35,1.,smoothstep(-.2,.3,R.y)),clamp(F,0.,.9));color+=vec3(1.,.92,.78)*(smoothstep(.985,.997,h)*4.+smoothstep(.90,1.,h)*.25)*min(1.,sun);
        #elif KIND>=8 // supremas: vidro escuro com luz própria. O desenho fica um pouco atrás da superfície, como na cartinha (art.ts).
        vec3 m=spin*normalize(N+I*.28),heat=vec3(0.);float t=atan(m.z,m.x),flat_=sqrt(max(0.,1.-m.y*m.y));vec3 inside=tint;
        #if KIND==8 // a cobra dá voltas da base ao topo
        float y=m.y*1.55-t/6.2832,k=abs(fract(y)-.5)*2.,wide=.56*(1.-.75*abs(m.y)),snake=smoothstep(wide+.08,wide-.06,1.-k),scale=.55+.45*abs(sin(t*9.+floor(m.y*26.)*1.57)*sin(m.y*81.68));
        heat=mix(ribbon,second,smoothstep(.35,1.,k*scale))*snake*(.35+1.1*k);
        #elif KIND==9 // casario na sombra, janelas acesas, estrelas
        float at=t*2.7056,id=floor(at),x=fract(at),h1=fract(sin(id*91.7)*4375.5),wall=-.28+.13*h1,roof=wall+.15*(1.-abs(x-.5)*2.),a=x-.30,b=x-.72;
        heat=ribbon*mix(1.1,.12,smoothstep(-.4,.9,m.y));vec2 st=vec2(t*6.,m.y*7.);float s=fract(sin(dot(floor(st),vec2(12.98,78.23)))*43758.5);heat+=vec3(.8,.9,1.)*step(.74,s)*smoothstep(.17,.04,length(fract(st)-.5))*step(roof+.06,m.y);
        if(m.y<roof){float h=(m.y+.56)/(wall+.56),pane=step(abs(a),.11)*step(abs(h-.60),.18)+step(abs(b),.09)*step(0.,h)*step(h,.80);heat=second*(pane*1.5+step(m.y,-.56)*.5*exp((m.y+.56)*7.)*(exp(-b*b*49.)+.6*exp(-a*a*49.)));inside=tint*.4;}
        #else // nuvem carregada e três raios em volta
        float cloud=texture2D(tNoise,m.xy*.32+m.z*.21).r,turn=(fract(t*.47746+.5)-.5)*2.0944*flat_,zig=turn-.10*sin(m.y*11.)-.05*sin(m.y*27.+1.),fade=smoothstep(.96,.70,abs(m.y));
        heat=ribbon*(smoothstep(.35,.70,cloud)*(.45+.35*m.y)+exp(-abs(zig)*7.)*.75*fade)+second*smoothstep(.060,.014,abs(zig))*1.7*fade;
        #endif
        vec3 color=inside*(.6+.6*lit*sun)+heat*(.45+.55*c)+ribbon*pow(1.-c,2.2)*.7;
        color=mix(color,world(R,vP),clamp(F,0.,.8));color+=vec3(1.,.95,.86)*(smoothstep(.985,.997,h)*4.+smoothstep(.90,1.,h)*.2)*min(1.,sun);
        #else // aço de rolimã: espelho escuro com riscos da pista
        float risco=smoothstep(.86,.97,abs(sin(q.y*21.+.7*sin(q.x*3.))))*.5;vec3 n=normalize(N+(texture2D(tNoise,q.xy*1.7+q.z).rgb-.5)*.05);R=reflect(I,n);h=dot(R,sunDir);
        vec3 color=world(R,vP);color=mix(color,vec3(dot(color,vec3(.3,.55,.15))),.72)*mix(tint,vec3(1.),F)*(1.-.45*risco)*1.9;color*=1.-.55*smoothstep(.09,.05,abs(q.y-.1));
        color+=vec3(1.,.95,.86)*(smoothstep(.97,.995,h)*5.+smoothstep(.80,1.,h)*.5)*min(1.,sun);
        #endif
        color*=mix(.35,1.,smoothstep(-1.,-.45,N.y));gl_FragColor=vec4(color,1.);
        #else
        vec3 T=refract(I,N,1./1.48);float L=-2.*dot(N,T);vec3 light=vec3(0.);float through=1.;
        float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        const int STEPS=18;float dl=L/float(STEPS);
        for(int i=0;i<STEPS;i++){vec3 p=N+T*dl*(float(i)+.25+.5*jitter);vec2 b=band(spin*p);if(b.x<.01)continue;
          float a=1.-exp(-b.x*dl*15.);float lit=.42+.75*pow(.5+.5*dot(normalize(p),sunDir),1.5)+.22*p.y;
          vec3 col=mix(ribbon,second,b.y)*lit*vec3(1.30,1.12,.92)*pow(tint,vec3(float(i)*dl*clear*.55));
          light+=through*a*col;through*=1.-a;if(through<.02)break;}
        vec3 X=N+T*L,E=refract(T,-X,1.48);if(dot(E,E)<.1)E=reflect(T,-X);
        vec3 body=pow(tint,vec3(clear*L*.75));vec3 behind=(world(normalize(E),center+X*radius)*1.35+.10)*body+tint*.11;
        // o sol atravessa o vidro e acende o lado oposto
        float focus=dot(X,-sunDir);float sun=dappleAt(center);
        behind+=tint*(vec3(.9,.80,.6)*.55*smoothstep(.10,.95,focus)+vec3(5.,4.2,2.8)*smoothstep(.945,.992,focus))*sun;
        light+=through*behind;
        vec3 sky=world(R,vP);sky*=mix(.35,1.,smoothstep(-.2,.3,R.y));
        vec3 color=mix(light,sky,clamp(F*.85,0.,1.));
        float h=dot(R,sunDir);color+=vec3(1.,.92,.78)*(smoothstep(.985,.997,h)*4.5+smoothstep(.90,1.,h)*.32)*min(1.,sun);
        // janela de céu: brilho largo na parte de cima
        color+=vec3(.75,.85,1.)*.16*smoothstep(.86,.985,dot(N,normalize(vec3(-.40,.80,.45))));
        color*=mix(.45,1.,smoothstep(-1.,-.45,N.y));
        gl_FragColor=vec4(color,1.);
        #endif
        ${VIVID}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(SPHERE, material);
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(.25, 0, look.tilt));
  mesh.onBeforeRender = () => {
    material.uniforms.radius.value = mesh.scale.x; material.uniforms.center.value.setFromMatrixPosition(mesh.matrixWorld); mesh.getWorldQuaternion(q).multiply(tilt).invert();
    material.uniforms.spin.value.setFromMatrix4(m.makeRotationFromQuaternion(q)); material.uniformsNeedUpdate = true;
  };
  return { mesh, tint: new THREE.Color(look.clear > .6 ? look.tint : look.ribbon), glow: new THREE.Color(look.tint).multiplyScalar(look.glow) };
}
