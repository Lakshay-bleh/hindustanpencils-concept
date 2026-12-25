import * as T from 'three'
import {HR,NOISE,colourPencil} from './pencil.js'
const PI=Math.PI
const std=(color,roughness=.6,metalness=0,o={})=>new T.MeshStandardMaterial({color,roughness,metalness,...o})
const sh=g=>{g.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});return g}
const ext=(shape,depth,b=.05,seg=3)=>new T.ExtrudeGeometry(shape,{depth,bevelThickness:b,bevelSize:b,bevelSegments:seg,curveSegments:20})

/** Metal wedge sharpener. Pencil axis = +y through the origin, open side faces +z, tip end at y=0. */
export function sharpener(){
  const g=new T.Group(),W=.98,D=.62,H=2.7,s=new T.Shape(),r=HR*1.16
  // cross-section with a channel that opens towards the viewer
  s.moveTo(-W,-D);for(let i=0;i<=6;i++)s.lineTo(-W+(i%2?.05:0),-D+.1+i*.15);s.lineTo(-W,D);s.lineTo(-r,D);s.lineTo(-r,0);s.absarc(0,0,r,PI,2*PI,false);s.lineTo(r,D);s.lineTo(W,D)
  for(let i=6;i>=0;i--)s.lineTo(W-(i%2?.05:0),-D+.1+i*.15);s.lineTo(W,-D);s.closePath()
  const geo=ext(s,H,.045);geo.rotateX(-PI/2) // extrude along +y; shape y -> -z
  geo.rotateY(PI)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){const y=p.getY(i)/H,x=p.getX(i),pinch=1-.13*Math.sin(Math.min(1,Math.max(0,y))*PI);if(Math.abs(x)>r+.05)p.setX(i,x*pinch)}
  geo.computeVertexNormals()
  g.add(new T.Mesh(geo,std('#f2ebdc',.38)))
  // tapered floor of the hole, so it reads as a cone
  const blade=new T.Group(),bs=new T.Shape();bs.moveTo(-.44,0);bs.lineTo(.3,0);bs.lineTo(.3,2.3);bs.lineTo(-.44,2.3);bs.closePath()
  const hole=new T.Path();hole.absarc(.0,1.15,.13,0,2*PI,true);bs.holes.push(hole)
  blade.add(new T.Mesh(ext(bs,.035,.008,1),std('#f4f6fa',.3,.72)))
  const sc=new T.Mesh(new T.CylinderGeometry(.25,.25,.12,32).rotateX(PI/2),std('#e9b44b',.28,1));sc.position.set(0,1.15,.09);blade.add(sc)
  const sl=new T.Mesh(new T.BoxGeometry(.4,.055,.03),std('#3b2c10',.8));sl.position.set(0,1.15,.155);sl.rotation.z=.6;blade.add(sl)
  blade.position.set(.62,.2,D+.05);blade.rotation.z=.16;blade.rotation.y=-.04;g.add(blade);g.blade=blade
  return sh(g)
}

/** Shaving: a cone of wood unrolled into a curl, painted along its scalloped rim. */
export function shaving(seed=0){
  const N=230,M=9,geo=new T.BufferGeometry(),pos=new Float32Array((N+1)*(M+1)*3),uv=new Float32Array((N+1)*(M+1)*2),ix=[]
  for(let i=0;i<=N;i++)for(let j=0;j<=M;j++){const k=i*(M+1)+j;uv[k*2]=i/N;uv[k*2+1]=j/M;if(i<N&&j<M)ix.push(k,k+M+1,k+1,k+1,k+M+1,k+M+2)}
  geo.setIndex(ix);geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  const m=std('#fff',.82,0,{side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vU;').replace('#include <begin_vertex>','#include <begin_vertex>\nvU=uv;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec2 vU;${NOISE}`)
     .replace('#include <color_fragment>',`float sc=abs(sin(vU.x*30.));
      vec3 c=wood(vec3(vU.x*1.4,vU.y*5.,1.3+vU.x*.4));c=mix(c,vec3(1.,.86,.64),.25);
      float rim=smoothstep(.0,.02,vU.y-(.80+.12*sc)+(n3(vec3(vU.x*300.,1.,1.))-.5)*.03);
      vec3 pc=gl_FrontFacing?vec3(.012,.05,.55):vec3(.55,.42,.3);
      c=mix(c,pc,rim);c=mix(c,vec3(.12),smoothstep(.13,.02,vU.y)*.75);
      diffuseColor.rgb=c;`)}
  const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;o.frustumCulled=false
  const turns=2.9+seed*.35
  o.grow=(len,loose)=>{ // len 0..1 how much has come off, loose opens the curl
    let k=0;const A=turns*2*PI*len
    for(let i=0;i<=N;i++){const a=A*(1-i/N),q=a/(2*PI) // a=0 sits at the blade
      const R=(.3+.05*q)*(1+loose*.35),wob=Math.sin(a*2.3+seed*4)*.035
      const drift=q*(.34+loose*.3)
      for(let j=0;j<=M;j++){const v=j/M,sc=Math.abs(Math.sin(i/N*30)),w=v*(.98+(.05*sc))
        const fl=.62+Math.sin(a*1.7+seed)*.1,rr=R*.35+w*fl
        pos[k++]=(rr+wob*v)*Math.cos(a)-.0
        pos[k++]=(rr+wob*v)*Math.sin(a)
        pos[k++]=drift+w*.55+Math.sin(a*3.+seed)*.05*v}}
    geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();o.visible=len>.004}
  o.grow(.5,0);return o
}

function rulerTex(){
  const c=document.createElement('canvas');c.width=2048;c.height=256;const x=c.getContext('2d')
  x.fillStyle='#ffb514';x.fillRect(0,0,2048,256);x.fillStyle=x.strokeStyle='#1d1c1b';x.font='800 58px Anek,sans-serif';x.textAlign='center'
  for(let i=0;i<=150;i++){const X=50+i*13,h=i%10?i%5?42:62:86;x.fillRect(X-1.5,0,3,h);if(i%10==0)x.fillText(i/10,Math.min(1998,Math.max(24,X)),142)}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
const box=(w,h,d,r)=>{const s=new T.Shape(),a=w/2-r,b=h/2-r;s.absarc(a,b,r,0,PI/2);s.absarc(-a,b,r,PI/2,PI);s.absarc(-a,-b,r,PI,1.5*PI);s.absarc(a,-b,r,1.5*PI,2*PI);const g=ext(s,d,Math.min(r,.07),3);g.translate(0,0,Math.min(r,.07));return g}

export function desk(){ // every object lies flat on z=0, origin at its middle
  const o={}
  const pc=(c,s=.62)=>{const h=new T.Group(),p=colourPencil(c);p.scale.setScalar(s);p.position.y=-BODY_MID*s;h.add(p);h.r=HR*s;return h}
  const BODY_MID=4.7
  o.art=['#0d8a63','#ffb514','#f2ebdc','#1d1c1b'].map(c=>pc(c))
  o.eraser=new T.Group();{const a=new T.Mesh(box(2.3,1.25,.55,.14),std('#f6f1e6',.95)),b=new T.Mesh(box(1.5,1.31,.6,.05),std('#1b3fc4',.55));b.position.set(-.45,0,-.02);
    const w=new T.Mesh(box(.2,1.33,.62,.04),std('#ffb514',.55));w.position.set(.0,0,-.025);o.eraser.add(a,b,w);sh(o.eraser)}
  o.sharpener=new T.Group();{const s=sharpener();s.scale.setScalar(.78);s.position.set(0,-1.05,.5);o.sharpener.add(s)}
  o.scale=new T.Group();{const m=new T.Mesh(box(9.6,1.2,.1,.08),std('#ffb514',.4)),f=new T.Mesh(new T.PlaneGeometry(9.5,1.14),new T.MeshStandardMaterial({map:rulerTex(),roughness:.4}));f.position.z=.245;o.scale.add(m,f);sh(o.scale);f.castShadow=false}
  o.pen=new T.Group();{const L=(p,m)=>{const k=new T.Mesh(new T.LatheGeometry(p.map(q=>new T.Vector2(...q)),40),m);o.pen.add(k)}
    L([[0,-3.3],[.035,-3.28],[.05,-3.1],[.13,-2.85]],std('#e9b44b',.25,1));L([[.13,-2.85],[.24,-2.2],[.27,-1.9],[.27,1.2]],std('#f2ebdc',.3))
    L([[.3,.7],[.325,.72],[.325,3],[.29,3.12],[0,3.14]],std('#1d1c1b',.3));L([[.275,-1.7],[.29,-1.68],[.29,-1.1],[.275,-1.08]],std('#1d1c1b',.7))
    const c=new T.Mesh(box(.14,1.9,.05,.06),std('#e9b44b',.25,1));c.position.set(0,2,.36);o.pen.add(c);sh(o.pen);o.pen.r=.325}
  return o
}
