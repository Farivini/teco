import * as THREE from 'three';
import { DAPPLE, SKY, shared } from './light.ts';

export type Glass = { tint: number; ribbon: number; second?: number; clear: number; tilt: number; wave: number; glow: number };
/** Vidro traçado por fragmento: refração na entrada e na saída, absorção e fita de cor interna. */
/** A esfera é unitária; o raio em cm é a escala da malha. */
const SPHERE = new THREE.SphereGeometry(1, 48, 32);
export function createMarble(look: Glass) {
  const material = new THREE.ShaderMaterial({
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
      vec2 band(vec3 q){float r=length(q),a=atan(q.z,q.x),y=q.y-wave*.62*sin(2.*a-3.1416);float w=.125+.030*cos(a-1.5708);
        float m=smoothstep(w,w-.055,abs(y))*smoothstep(.50,.60,r)*smoothstep(.93,.88,r)*smoothstep(-.30,.12,q.z);return vec2(m,smoothstep(-.05,.05,y));}
      void main(){vec3 N=normalize(vP-center),I=normalize(vP-cameraPosition);float c=max(0.,-dot(N,I));
        vec3 R=reflect(I,N);float F=.04+.96*pow(1.-c,5.);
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
  return { mesh, glow: new THREE.Color(look.tint).multiplyScalar(look.glow) };
}
