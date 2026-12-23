import * as THREE from 'three';
import { patch } from './light.ts';

/** Pele: tom quente, dispersão subsuperficial aproximada, poros, sulcos e poeira de terra. */
export type SkinUniforms = { fillDir: THREE.IUniform<THREE.Vector3>; armAxis: THREE.IUniform<THREE.Vector3>; wristAt: THREE.IUniform<number>; fillPower: THREE.IUniform<number> };
export function skinMaterial(uniforms: SkinUniforms) {
  const material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .46, metalness: 0, specularIntensity: .85, ior: 1.42 });
  return patch(material, {
    key: 'skin', uniforms, sun: 'dappleAt(vPos)*mix(.42,1.,smoothstep(-2.6,2.2,vRest.x+.10*vRest.y))',
    varyingHead: 'attribute float skinAO;attribute float groove;attribute vec3 tint;varying float vAO;varying float vGroove;varying vec3 vTint;\n',
    vertex: 'vAO=skinAO;vGroove=groove;vTint=tint;',
    head: /* glsl */`varying float vAO;varying float vGroove;varying vec3 vTint;uniform sampler2D tSkin;uniform vec3 fillDir;uniform vec3 armAxis;uniform float wristAt;uniform float fillPower;uniform mat3 normalMatrix;uniform sampler2D tWrinkle;
      float gFine;float gPore;float gMottle;vec3 gGrad;
      void skinDetail(){vec3 w=pow(abs(normalize(vRestN)),vec3(4.));w/=w.x+w.y+w.z;float s=1./1.9;
        vec4 a=texture2D(tSkin,vRest.zy*s),b=texture2D(tSkin,vRest.xz*s),c=texture2D(tSkin,vRest.xy*s);
        gFine=a.b*w.x+b.b*w.y+c.b*w.z;gPore=a.a*w.x+b.a*w.y+c.a*w.z;
        vec2 ga=a.rg-.5,gb=b.rg-.5,gc=c.rg-.5;gGrad=vec3(gb.x*w.y+gc.x*w.z,ga.y*w.x+gc.y*w.z,ga.x*w.x+gb.y*w.y);
        gMottle=texture2D(tNoise,vRest.xy*.105+vRest.z*.05).r*.6+texture2D(tNoise,vRest.zy*.23).b*.4;}
    `,
    color: /* glsl */`
      skinDetail();
      vec3 skin=mix(vec3(.470,.182,.108),vec3(.565,.240,.153),smoothstep(.25,.75,gMottle));
      skin*=vTint*mix(vec3(1.),vec3(.93,.86,.82),smoothstep(-19.,-11.,vRest.z));
      // poeira de terra e pintinhas onde a mão tocou o chão
      vec3 gw=pow(abs(normalize(vRestN)),vec3(6.));gw/=gw.x+gw.y+gw.z;
      float gr=texture2D(tNoise,vRest.zy*.30).b*gw.x+texture2D(tNoise,vRest.xz*.30).b*gw.y+texture2D(tNoise,vRest.xy*.30).b*gw.z;
      float where=texture2D(tNoise,vRest.xy*.07).r*gw.z+texture2D(tNoise,vRest.xz*.07).r*(1.-gw.z);
      float grit=smoothstep(.735,.79,gr)*smoothstep(.50,.62,where)*(1.-.8*smoothstep(-18.,-12.,vRest.z));
      skin*=1.-.55*grit;
      float low=smoothstep(2.6,.0,vRest.y);skin=mix(skin,vec3(.33,.165,.092),low*.42*(.5+.5*gFine));
      skin*=mix(.86,1.05,gFine);
      skin*=mix(vec3(1.),vec3(.36,.17,.12),vGroove);
      diffuseColor.rgb=skin;`,
    rough: 'roughnessFactor=clamp(.40+.22*(1.-gFine)+.16*vGroove+.14*gMottle,.30,.80);',
    normal: /* glsl */`{
        // pregas finas transversais ao antebraço, concentradas na dobra do punho
        vec3 side=normalize(cross(armAxis,vec3(-.2,.75,.62)));float along=dot(vRest,armAxis),across=dot(vRest,side);
        float wr=.30+.95*smoothstep(4.2,.6,abs(along-wristAt+.4));
        vec4 wk=texture2D(tWrinkle,vec2(along,across)/4.6);
        vec3 g=gGrad*2.5+(armAxis*(wk.r-.5)+side*(wk.g-.5))*wr*1.9;
        vec3 vg=normalize(normalMatrix*vec3(1.,0.,0.))*g.x+normalize(normalMatrix*vec3(0.,1.,0.))*g.y+normalize(normalMatrix*vec3(0.,0.,1.))*g.z;
        normal=normalize(normal-(vg-normal*dot(vg,normal))*.52);}`,
    physical: chunk => chunk
      // o terminador da luz avança mais no vermelho: a luz se espalha sob a pele
      .replace('vec3 irradiance = dotNL * directLight.color;', `vec3 wrapK=vec3(.42,.16,.08);float rawNL=dot(geometryNormal,directLight.direction);
        vec3 irradiance=pow(saturate((rawNL+wrapK)/(1.+wrapK)),vec3(1.25))*directLight.color;`),
    output: /* glsl */`{
        vec3 V=normalize(vViewPosition);float nf=dot(normal,fillDir);
        vec3 bounce=(vec3(1.30,.90,.62)*pow(saturate((nf+.30)/1.30),1.5)+vec3(.12,.085,.07))*vAO;
        outgoingLight*=mix(vec3(.30,.22,.19),vec3(1.),pow(vAO,1.15));
        outgoingLight+=diffuseColor.rgb*bounce*fillPower;
        vec3 H=normalize(fillDir+V);float sp=pow(saturate(dot(normal,H)),mix(70.,24.,roughnessFactor));
        outgoingLight+=vec3(1.,.86,.70)*sp*.05*fillPower*vAO*(1.-vGroove);
        // brilho do céu aberto acima da mão, quebrado pela trama da pele
        vec3 gloss=normalize(vec3(-.20,.70,.68));float gs=saturate(dot(normal,gloss));
        outgoingLight+=vec3(1.,.90,.78)*(pow(gs,70.)*.46*smoothstep(.15,.95,gFine+.6*gMottle-.25)+pow(gs,12.)*.040)*smoothstep(.45,.75,vTint.g)*(1.-.80*smoothstep(-17.,-11.,vRest.z))*vAO*(1.-.7*vGroove);
        float rim=pow(1.-saturate(dot(normal,V)),3.2);outgoingLight+=vec3(.42,.14,.055)*rim*.45*vAO*dappleAt(vPos);}`,
  });
}
export function nailMaterial(uniforms: SkinUniforms) {
  return patch(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .36, specularIntensity: .8, side: THREE.DoubleSide }), {
    key: 'nail', uniforms, varyingHead: 'attribute vec2 nailUV;varying vec2 vN;\n', vertex: 'vN=nailUV;',
    head: 'varying vec2 vN;uniform vec3 fillDir;uniform float fillPower;\n',
    color: /* glsl */`{
      float e=max(abs(vN.x),abs(vN.y)),ridge=texture2D(tNoise,vec2(vN.y*.11,vN.x*.01)).b;
      vec3 bed=mix(vec3(.47,.150,.100),vec3(.60,.235,.160),smoothstep(-.7,.7,vN.x)*.6+ridge*.4);
      float moon=1.-smoothstep(.18,.42,length(vec2((vN.x+1.02)*.8,vN.y*.75)));bed=mix(bed,vec3(.58,.30,.22),moon*.5);
      float tip=smoothstep(.84,.90,vN.x+.04*vN.y*vN.y);bed=mix(bed,vec3(.70,.50,.35),tip*.9);bed*=1.-.35*smoothstep(.05,.0,abs(vN.x+.04*vN.y*vN.y-.845));
      bed*=mix(vec3(1.),vec3(.42,.26,.20),smoothstep(.86,1.,e)*(1.-.75*tip));diffuseColor.rgb=bed;}`,
    normal: '{float r=texture2D(tNoise,vec2(vN.y*.12,vN.x*.01)).b;normal=bumpBy(normal,-vViewPosition,r*.0016);}',
    output: /* glsl */`{vec3 V=normalize(vViewPosition);float nf=dot(normal,fillDir);outgoingLight+=diffuseColor.rgb*vec3(1.30,.90,.64)*pow(saturate((nf+.25)/1.25),1.5)*fillPower;
      vec3 H=normalize(fillDir+V);outgoingLight+=vec3(1.,.90,.78)*pow(saturate(dot(normal,H)),42.)*.10*fillPower;float gs=saturate(dot(normal,normalize(vec3(-.12,.55,.80))));outgoingLight+=vec3(1.,.93,.86)*(pow(gs,110.)*.40+pow(gs,12.)*.02);}`,
  });
}
