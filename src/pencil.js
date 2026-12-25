import * as T from 'three'
export const HR=.42,CORE=.135,BODY=9.4,LEN=10.95
const PI=Math.PI
export const hexR=t=>{const m=PI/3,k=((t+m/2)%m+m)%m-m/2;return Math.min(HR/Math.cos(k),HR*1.115)}
export const NOISE=/*glsl*/`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 wood(vec3 p){
 float w=n3(vec3(p.x*2.,p.y*.35,p.z*2.));
 float ring=sin((length(p.xz+vec2(1.7,.6))+w*.16)*46.);
 float fib=n3(vec3(p.x*42.,p.y*1.6,p.z*42.));
 float pore=smoothstep(.76,.9,n3(vec3(p.x*70.,p.y*3.5,p.z*70.)));
 vec3 c=mix(vec3(.79,.50,.27),vec3(.93,.71,.45),smoothstep(-.9,.7,ring)*.55+fib*.45);
 return c*(1.-pore*.32);}
`
export const sharp={tan:{value:.62},blunt:{value:.15}}
const coneR=y=>sharp.tan.value*y+sharp.blunt.value*Math.sqrt(Math.min(1,Math.max(0,y*5)))

function stampTex(txt){
  const c=document.createElement('canvas');c.width=1024;c.height=128
  const x=c.getContext('2d');const t=new T.CanvasTexture(c);t.anisotropy=8
  t.draw=s=>{x.fillStyle='#000';x.fillRect(0,0,1024,128);x.fillStyle='#fff';x.font='800 92px Anek,sans-serif';x.textBaseline='middle';x.textAlign='left';x.fillText('ONE PENCIL',10,72);x.textAlign='right';x.fillText(s,1010,72);t.needsUpdate=true}
  t.draw(txt);return t
}
const PAINT={value:new T.Color('#1b3fc4')}
// kind: 0 paint, 1 wood outside, 2 wood cut face, 3 graphite
function mat(kind,stamp,color){
  const m=new T.MeshPhysicalMaterial({roughness:[.32,.78,.8,.42][kind],metalness:0,clearcoat:kind?0:.6,clearcoatRoughness:.22,side:kind==0?T.DoubleSide:T.FrontSide})
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{uTan:sharp.tan,uBl:sharp.blunt,uPaint:color?{value:new T.Color(color)}:PAINT,uSt:{value:stamp||null}})
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
#define HR ${HR}
varying vec3 vO;uniform float uTan,uBl;uniform vec3 uPaint;uniform sampler2D uSt;uniform mat3 normalMatrix;
${NOISE}
float hexr(float t){float k=mod(t+PI/6.,PI/3.)-PI/6.;return min(HR/cos(k),HR*1.115);}
float coner(float y){return uTan*y+uBl*sqrt(clamp(y*5.,0.,1.));}`)
    .replace('#include <color_fragment>',`
 float th=atan(vO.z,vO.x),hr=hexr(th),cr=coner(vO.y)+(n3(vec3(th*9.,vO.y*3.,2.))-.5)*.022;
 float onCone=smoothstep(-.004,.004,hr-coner(vO.y));float foil=0.;
 ${kind==0?`if(cr<hr)discard;
  vec3 col=uPaint;
  float fk=floor((th-PI/6.)/(PI/3.)+.0001);float fc=(fk+.5)*PI/3.+PI/6.;
  vec2 q=vec2((vO.y-4.6)/3.6,.5+dot(vO.xz,vec2(-sin(fc),cos(fc)))/(HR*.92)*.5*1.55);
  ${stamp?`if(mod(fk+12.,2.)<.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)foil=texture2D(uSt,q).r;`:''}
  col=mix(col,vec3(.98,.80,.36),foil);
  ${color?'':`col=mix(col,vec3(.93,.88,.78),step(8.42,vO.y));col=mix(col,vec3(.93,.10,.03),step(8.62,vO.y));`}
  if(!gl_FrontFacing)col=mix(col,vec3(.8,.62,.42),.75);`
 :kind==1?`vec3 col=wood(vO);if(cr<${CORE})discard;col*=mix(1.,.82,smoothstep(.05,0.,cr-${CORE}));`
 :kind==2?`vec3 col=wood(vO);`
 :`float gn=n3(vO*vec3(60.,9.,60.));vec3 col=vec3(.075,.074,.082)*(.75+gn*.7);`}
 diffuseColor.rgb=col;`)
    .replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness;${kind==0?'roughnessFactor=mix(roughnessFactor,.25,foil);':''}`)
    .replace('#include <metalnessmap_fragment>',`float metalnessFactor=metalness;${kind==0?'metalnessFactor=foil*.7;':''}`)
    .replace('#include <normal_fragment_begin>',kind==2?`float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;`:`
 float faceDirection=gl_FrontFacing?1.:-1.;
 vec3 rad=vec3(cos(th),0.,sin(th));
 float fa=floor(th/(PI/3.)+.5)*PI/3.;float dk=(th-fa)/(PI/6.);
 vec3 nh=normalize(mix(vec3(cos(fa),0.,sin(fa)),rad,smoothstep(.72,1.,abs(dk))));
 vec3 nc=normalize(rad+vec3(0.,-uTan-uBl*2.*smoothstep(.12,0.,vO.y),0.));
 vec3 no=mix(${kind==3?'rad':'nh'},nc,onCone${kind==3?`*0.+step(coner(vO.y),${CORE})`:''});
 ${kind==1?'no+=(n3(vO*vec3(50.,2.,50.))-.5)*.16;':kind==3?'no+=(n3(vO*vec3(40.,30.,40.))-.5)*.25;':''}
 vec3 normal=normalize(normalMatrix*normalize(no))*faceDirection;vec3 nonPerturbedNormal=normal;`)
    .replace('#include <clearcoat_normal_fragment_begin>','#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=normal;\n#endif')
  }
  m.customProgramCacheKey=()=>'pk'+kind+(stamp?'s':'')+(color?'c':'')
  return m
}
const YS=[];for(let i=0;i<=70;i++)YS.push(Math.pow(i/70,1.5)*3);YS.push(5,7.5,BODY)
function tube(t0,t1,nt,r){
  const g=new T.BufferGeometry(),ny=YS.length,p=new Float32Array(ny*(nt+1)*3),ix=[]
  for(let j=0;j<ny-1;j++)for(let i=0;i<nt;i++){const a=j*(nt+1)+i,b=a+nt+1;ix.push(a,b,a+1,b,b+1,a+1)}
  g.setIndex(ix);g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(p.length).fill(.577),3))
  g.refresh=()=>{let k=0;for(const y of YS)for(let i=0;i<=nt;i++){const t=t0+(t1-t0)*i/nt,q=r(t,y);p[k++]=q*Math.cos(t);p[k++]=y;p[k++]=q*Math.sin(t)}g.attributes.position.needsUpdate=true}
  g.refresh();g.boundingSphere=new T.Sphere(new T.Vector3(0,5,0),7);return g
}
function cutFace(sgn){ // the flat inside of one casing half, with its groove
  const pos=[],nor=[],ix=[],U=[[-1,0],[-.5,0]];for(let i=0;i<=10;i++)U.push([null,i/10]);U.push([.5,0],[1,0])
  const n=U.length
  YS.forEach((y,j)=>{const R=Math.min(hexR(0),coneR(y)),c=Math.min(CORE,R)
    U.forEach(([u,f],i)=>{let x,z=0,nx=0,nz=-sgn
      if(u===null){const a=PI-f*PI;x=c*Math.cos(a);z=sgn*c*Math.sin(a);nx=-Math.cos(a);nz=-sgn*Math.sin(a)}
      else x=Math.abs(u)==1?u*R:Math.sign(u)*c
      pos.push(x,y,z);nor.push(nx,0,nz)
      if(j&&i){const a=(j-1)*n+i-1,b=j*n+i-1;sgn>0?ix.push(a,b,a+1,b,b+1,a+1):ix.push(a,a+1,b,b,a+1,b+1)}})})
  const g=new T.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));return g
}
const lathe=(pts,n=48)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),n)
export function eraserEnd(){
  const fr=[[.40,9.3],[.445,9.32]];for(let i=0;i<=44;i++){const y=9.36+i*.017;fr.push([.445+(i>4&&i<17||i>25&&i<38?.022*Math.sin((i-5)*1.05):0),y])}fr.push([.41,10.13])
  const ferrule=new T.Mesh(lathe(fr),new T.MeshStandardMaterial({color:'#e9b44b',metalness:1,roughness:.26,side:T.DoubleSide}))
  const er=[[0,9.75],[.39,9.75],[.395,10.7]];for(let i=0;i<=8;i++){const a=i/8*PI/2;er.push([.395-.16+.16*Math.cos(a),10.74+.16*Math.sin(a)])}er.push([0,10.93])
  const eraser=new T.Mesh(lathe(er),new T.MeshStandardMaterial({color:'#f3937f',roughness:.92}))
  return{ferrule,eraser}
}
export function makePencil(){
  const g=new T.Group(),stamp=stampTex('HB'),geos=[]
  const add=(geo,m,par)=>{const o=new T.Mesh(geo,m);o.castShadow=true;o.receiveShadow=true;par.add(o);if(geo.refresh)geos.push(geo);return o}
  const parts={coatA:new T.Group(),coatB:new T.Group(),woodA:new T.Group(),woodB:new T.Group(),core:new T.Group(),ferrule:new T.Group(),eraser:new T.Group()}
  Object.values(parts).forEach(p=>g.add(p))
  const coatM=mat(0,stamp),woodM=mat(1),cutM=mat(2),coreM=mat(3)
  const rc=(t,y)=>hexR(t)+.007,rw=(t,y)=>Math.min(hexR(t),coneR(y)),rk=(t,y)=>Math.min(CORE,coneR(y))+.001
  add(tube(0,PI,48,rc),coatM,parts.coatA);add(tube(PI,2*PI,48,rc),coatM,parts.coatB)
  add(tube(0,PI,48,rw),woodM,parts.woodA);add(tube(PI,2*PI,48,rw),woodM,parts.woodB)
  add(tube(0,2*PI,32,rk),coreM,parts.core)
  sharp.tan.value=.21;sharp.blunt.value=.012
  const cuts=[add(cutFace(1),cutM,parts.woodA),add(cutFace(-1),cutM,parts.woodB)]
  const e=eraserEnd();for(const k of['ferrule','eraser']){e[k].castShadow=e[k].receiveShadow=true;parts[k].add(e[k])}
  // coat has no depth-side discard, so keep the tip out of its shadow
  parts.coatA.children[0].castShadow=parts.coatB.children[0].castShadow=false
  let last=-1
  g.setSharp=k=>{if(Math.abs(k-last)<.002)return;last=k
    const ang=T.MathUtils.lerp(34,11.8,k)*PI/180;sharp.tan.value=Math.tan(ang);sharp.blunt.value=T.MathUtils.lerp(.15,.012,k);geos.forEach(q=>q.refresh())}
  g.explode=(e,L)=>{
    cuts.forEach(c=>c.visible=e>.001)
    const set=(p,z,y,r)=>{p.position.set(0,y*e,z*e);p.rotation.y=r*e}
    const S=L.gap
    set(parts.coatA,2*S,L.y[0],-.5);set(parts.woodA,S,L.y[1],1.15);set(parts.core,0,L.y[2],0);set(parts.woodB,-S,L.y[3],-1.15);set(parts.coatB,-2*S,L.y[4],.5)
    set(parts.ferrule,0,L.y[5],0);set(parts.eraser,0,L.y[6],0)
  }
  g.stamp=stamp.draw;g.parts=parts;return g
}
export function colourPencil(color){ // simple sharpened friend for the desk
  const g=new T.Group(),m=mat(0,null,color)
  const a=new T.Mesh(tube(0,2*PI,96,(t,y)=>hexR(t)+.007),m),b=new T.Mesh(tube(0,2*PI,48,(t,y)=>Math.min(hexR(t),coneR(y))),mat(1))
  const c=new T.Mesh(tube(0,2*PI,24,(t,y)=>Math.min(CORE,coneR(y))+.001),new T.MeshStandardMaterial({color,roughness:.8}));c.geometry.computeVertexNormals()
  const cap=new T.Mesh(new T.CircleGeometry(HR*1.05,24).rotateX(-PI/2).translate(0,BODY,0),new T.MeshStandardMaterial({color,roughness:.5}))
  b.castShadow=b.receiveShadow=a.receiveShadow=true;g.add(a,b,c,cap);return g
}
