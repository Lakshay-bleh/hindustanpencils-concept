import * as T from 'three'
import WORDS from './words.json'
import {makePencil,HR,LEN,NOISE} from './pencil.js'
import {layout,fit,scribble} from './strokes.js'
import {sharpener,shaving,desk} from './props.js'

const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],root=document.documentElement
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,seg=(x,a,b)=>clamp((x-a)/(b-a)),ease=t=>t*t*(3-2*t),out=t=>1-(1-t)**3,rad=Math.PI/180
const Y='#ffb514',R='#f23d1d',B='#1b3fc4',P='#f2ebdc',K='#1d1c1b'
const still=matchMedia('(prefers-reduced-motion: reduce)').matches||/[?&]still/.test(location.search)
let gl;if(!still)try{gl=new T.WebGLRenderer({canvas:$('#gl'),antialias:false,depth:false,alpha:true,powerPreference:'high-performance'})}catch(e){}
if(gl)root.classList.add('live'),Promise.race([Promise.all([document.fonts.load('800 40px Anek'),document.fonts.load('500 17px Anek')]),new Promise(r=>setTimeout(r,1500))]).then(start)

function start(){
const coarse=matchMedia('(pointer: coarse)').matches
let dprCap=coarse?1.6:1.75
/* Draw into our own multisampled buffer and copy it across: the browser's built-in one drops draws on some NVIDIA + OpenGL setups. */
const buf=new T.WebGLRenderTarget(4,4,{samples:4,colorSpace:T.SRGBColorSpace,internalFormat:'RGBA8'});buf.isXRRenderTarget=true // = tone map and encode as if this were the screen
const copyS=new T.Scene(),copyM=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{t:{value:buf.texture}},blending:T.NoBlending,depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;varying vec2 q;void main(){gl_FragColor=texture2D(t,q);}'}));copyM.frustumCulled=false;copyS.add(copyM)
const present=()=>{gl.setRenderTarget(buf);gl.render(scene,cam);gl.setRenderTarget(null);gl.render(copyS,cam)}
gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.toneMapping=T.NeutralToneMapping;gl.toneMappingExposure=1.02;gl.setClearColor(0,0)
const scene=new T.Scene(),VH=10,FOV=26,DIST=VH/2/Math.tan(FOV/2*rad),cam=new T.PerspectiveCamera(FOV,1,4,60)
let W=16,portrait=false,w=1,h=1

/* light: one big window, one warm bounce */
{const s=new T.Scene(),q=(c,i,x,y,z,sx,sy)=>{const m=new T.Mesh(new T.PlaneGeometry(sx,sy),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}
 s.background=new T.Color('#8d8479');q('#fff',9,-6,7,5,5,7);q('#fff',5,8,3,4,1.4,9);q('#fff',1.5,1,-1,9,12,7);q('#ffe2b8',2.2,0,-8,3,12,4);q('#fff',3,0,9,-3,10,3)
 const pm=new T.PMREMGenerator(gl);scene.environment=pm.fromScene(s,.03).texture;scene.environmentIntensity=.62;pm.dispose()}
const sun=new T.DirectionalLight('#fff6e6',2.5);sun.position.set(-7,10,15);sun.castShadow=true
sun.shadow.mapSize.setScalar(coarse?1024:2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=3.5;scene.add(sun,sun.target)

/* every change of scene is coloured in: one hatch mask shared by the wall and all wall lettering */
const U={res:{value:new T.Vector2()},wipe:{value:0},a:{value:new T.Color()},b:{value:new T.Color()},hole:{value:0}}
const MASK=/*glsl*/`uniform vec2 uRes;uniform float uWipe;
float hs(float n){return fract(sin(n*91.7)*4375.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=i.x+i.y*57.;return mix(mix(hs(a),hs(a+1.),f.x),mix(hs(a+57.),hs(a+58.),f.x),f.y);}
float lay(vec2 p,float ang,float sz,float t){
 vec2 d=vec2(cos(ang),sin(ang)),e=vec2(-d.y,d.x);float asp=uRes.x/uRes.y;
 float ex=abs(e.x)*asp+abs(e.y),ax=abs(d.x)*asp+abs(d.y);
 vec2 c=p-vec2(asp,1.)*.5;float v=dot(c,e)/ex+.5,u=dot(c,d)/ax+.5;
 v+=(ns(vec2(u*5.,1.))-.5)*.02;float n=ceil(ex/sz),r=floor(v*n),f=fract(v*n);
 if(mod(r,2.)>.5)u=1.-u;
 float head=(t*(n+5.)-(n-r))/4.;            // strokes run one after another, top to bottom
 float edge=ns(vec2(u*26.,r*7.))*.16;
 return step(u*.96+.02+edge*.1,head)*step(edge,f+.04)*step(f,1.02-edge*.9);}
float mask(){ if(uWipe<=0.)return 0.;if(uWipe>=1.)return 1.;
 vec2 p=gl_FragCoord.xy/uRes.y;
 return max(max(lay(p,.62,.085,uWipe*1.45),lay(p,.5,.07,uWipe*1.45-.24)),lay(p,.72,.12,uWipe*1.7-.7));}`
const raw=o=>new T.ShaderMaterial({transparent:true,depthWrite:false,...o})
const bg=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,blending:T.NoBlending,uniforms:{uRes:U.res,uWipe:U.wipe,a:U.a,b:U.b,hole:U.hole},
 vertexShader:'void main(){gl_Position=vec4(position.xy,1.,1.);}',
 fragmentShader:MASK+`uniform vec3 a,b;uniform float hole;void main(){float m=mask();float al=mix(1.-hole,1.,m);vec3 c=mix(a,b,m);gl_FragColor=linearToOutputTexel(vec4(c,1.));gl_FragColor=vec4(gl_FragColor.rgb*al,al);}`}))
bg.frustumCulled=false;bg.renderOrder=-10;scene.add(bg)
const table=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({color:'#2a0d02',opacity:.36}));table.receiveShadow=true;table.position.z=.02;table.renderOrder=5;scene.add(table)

/* poster lettering that is condensed as it moves */
function wallWord(txt,color,idx){
  const d=WORDS[txt],pa=[],pb=[],ix=[]
  d.a.forEach((cs,g)=>{const mk=f=>{const r=[];for(let i=0;i<f.length;i+=2)r.push(new T.Vector2(f[i],f[i+1]));return r}
    const A=cs.map(mk),Bm=d.b[g].map(mk),ar=A.map(T.ShapeUtils.area),big=Math.sign(ar.reduce((m,x)=>Math.abs(x)>Math.abs(m)?x:m,0))
    A.forEach((o,i)=>{if(Math.sign(ar[i])!=big)return
      const hs=A.map((_,j)=>j).filter(j=>Math.sign(ar[j])!=big&&A[j][0].x>Math.min(...o.map(p=>p.x))&&A[j][0].x<Math.max(...o.map(p=>p.x)))
      const base=pa.length/3,all=[i,...hs],f=T.ShapeUtils.triangulateShape(o.slice(),hs.map(j=>A[j].slice()))
      all.forEach(j=>A[j].forEach((p,n)=>{pa.push(p.x,p.y,0);pb.push(Bm[j][n].x,Bm[j][n].y)}))
      f.forEach(t=>ix.push(base+t[0],base+t[1],base+t[2]))})})
  const geo=new T.BufferGeometry();geo.setIndex(ix);geo.setAttribute('position',new T.Float32BufferAttribute(pa,3));geo.setAttribute('pb',new T.Float32BufferAttribute(pb,2))
  const m=raw({side:T.DoubleSide,uniforms:{uRes:U.res,uWipe:U.wipe,c:{value:new T.Color(color)},k:{value:0},inn:{value:0}},
   vertexShader:'attribute vec2 pb;uniform float k;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(mix(position.xy,pb,k),0.,1.);}',
   fragmentShader:MASK+'uniform vec3 c;uniform float inn;void main(){float m=mask();if(inn>.5?m<.5:m>.5)discard;gl_FragColor=linearToOutputTexel(vec4(c,1.));}'})
  const o=new T.Mesh(geo,m);o.frustumCulled=false;o.renderOrder=1;o.idx=idx;scene.add(o)
  o.put=(cx,cy,width,k,sq=1)=>{m.uniforms.k.value=k;const s=width/lerp(d.wa,d.wb,k);o.scale.set(s,s*sq,1);o.position.set(cx-width/2,cy-s*sq/2,.005);return s*sq}
  return o
}
const words=[wallWord('SHARPEN',Y,1),wallWord('ME',Y,1),wallWord('TAKE ME',R,2),wallWord('APART',R,2),wallWord('BOXMATES',P,4)]

/* graphite lettering */
const GRAIN=`float gr(vec2 p){return ns(p)*.55+ns(p*2.3+9.)*.45;}`
function graphite(idx,order=2){
  const m=raw({side:T.DoubleSide,uniforms:{uRes:U.res,uWipe:U.wipe,to:{value:0},inn:{value:0}},
   vertexShader:'attribute vec2 kv;varying vec2 q;varying vec2 w;void main(){q=kv;w=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:MASK+GRAIN+`uniform float to,inn;varying vec2 q;varying vec2 w;void main(){if(q.x>to)discard;float m=mask();if(inn>.5?m<.5:m>.5)discard;
    float g=gr(w*34.);float e=1.-smoothstep(.45,1.,abs(q.y)+(g-.5)*.7);gl_FragColor=vec4(.085,.08,.09,e*smoothstep(.16,.52,g+.12)*.86);}`})
  const o=new T.Mesh(new T.BufferGeometry(),m);o.frustumCulled=false;o.renderOrder=order;o.idx=idx;o.position.z=.01;scene.add(o)
  o.set=(lines,wd)=>{const p=[],kv=[],ix=[];let b=0
    for(const l of lines){l.forEach((a,i)=>{const n=l[Math.min(i+1,l.length-1)],q=l[Math.max(0,i-1)];let x=n[0]-q[0],y=n[1]-q[1];const L=Math.hypot(x,y)||1;x/=L;y/=L
      // zigzag corners: use the incoming direction so the ribbon keeps its width
      p.push(a[0]-y*wd,a[1]+x*wd,0,a[0]+y*wd,a[1]-x*wd,0);kv.push(a[2],-1,a[2],1);if(i){const c=b+i*2;ix.push(c-2,c-1,c,c,c-1,c+1)}});b+=l.length*2}
    o.geometry.dispose();const g=o.geometry=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('kv',new T.Float32BufferAttribute(kv,2));g.setIndex(b>65000?new T.Uint32BufferAttribute(ix,1):ix)}
  return o
}
const hero=graphite(0),bye=graphite(6),mark=graphite(5,6);mark.position.z=.03
let heroPts,byePts,markPts=null

/* the paper you can draw on: deposit (r) and softness (g) */
const GR=[['4H',.43,.0,.036],['2H',.49,.1,.04],['H',.54,.22,.045],['HB',.6,.36,.05],['2B',.7,.52,.062],['4B',.82,.68,.078],['6B',.92,.84,.085],['8B',1,1,.095]]
let grade=3,rt=null
const inkS=new T.Scene(),inkC=new T.OrthographicCamera(-1,1,1,-1,-1,1),inkG=new T.BufferGeometry(),IM=2400
const ip=new Float32Array(IM*4*3),iu=new Float32Array(IM*4*2),ii=[];for(let i=0;i<IM;i++)ii.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3)
inkG.setAttribute('position',new T.BufferAttribute(ip,3));inkG.setAttribute('uv',new T.BufferAttribute(iu,2));inkG.setIndex(ii)
const inkM=raw({depthTest:false,side:T.DoubleSide,uniforms:{v:{value:new T.Vector3()}},vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 v;varying vec2 q;void main(){float e=1.-smoothstep(.35,1.,abs(q.x));gl_FragColor=vec4(v.x,v.y,0.,e*v.z);}'})
const inkMesh=new T.Mesh(inkG,inkM);inkMesh.frustumCulled=false;inkS.add(inkMesh)
function ink(segs,wd,D,S,a){ // segs: [x0,y0,x1,y1] in wall units
  if(!segs.length||!rt)return
  for(let o=0;o<segs.length;o+=IM){const n=Math.min(IM,segs.length-o)
    for(let i=0;i<n;i++){let[x0,y0,x1,y1]=segs[o+i],x=x1-x0,y=y1-y0;const L=Math.hypot(x,y)||1e-3;x*=wd/L;y*=wd/L;x0-=x*.5;y0-=y*.5;x1+=x*.5;y1+=y*.5
      ip.set([x0-y,y0+x,0,x0+y,y0-x,0,x1-y,y1+x,0,x1+y,y1-x,0],i*12);iu.set([-1,0,1,0,-1,1,1,1],i*8)}
    inkG.attributes.position.needsUpdate=inkG.attributes.uv.needsUpdate=true;inkG.setDrawRange(0,n*6);inkM.uniforms.v.value.set(D,S,a)
    const ac=gl.autoClear;gl.autoClear=false;gl.setRenderTarget(rt);gl.render(inkS,inkC);gl.setRenderTarget(null);gl.autoClear=ac}
}
const wipeInk=()=>{gl.setRenderTarget(rt);gl.clear();gl.setRenderTarget(null)}
const sheet=new T.Mesh(new T.PlaneGeometry(1,1),raw({uniforms:{uRes:U.res,uWipe:U.wipe,t:{value:null},inn:{value:0},sz:{value:new T.Vector2()}},
 vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:MASK+GRAIN+`uniform sampler2D t;uniform float inn;uniform vec2 sz;varying vec2 q;void main(){float m=mask();if(inn>.5?m<.5:m>.5)discard;
  vec4 d=texture2D(t,q);float s=d.g/max(d.r,.02);vec2 w=q*sz;
  float g=mix(gr(w*46.),gr(w*27.),s);float soft=mix(.10,.24,s);
  float c=smoothstep(g-soft,g+soft,d.r*mix(.74,1.12,s));float al=c*mix(.42,.96,smoothstep(.25,1.,d.r));
  float sheen=(ns(w*3.)-.5)*.05*s;gl_FragColor=vec4(vec3(.10,.10,.115)+sheen,al);}`}))
sheet.renderOrder=2;sheet.position.z=.008;scene.add(sheet)

/* actors */
const pen=makePencil();scene.add(pen)
const shp=sharpener();scene.add(shp)
const shav=[0,1,2].map(shaving);shav.forEach(o=>scene.add(o))
const D=desk(),mates=[D.scale,D.eraser,D.sharpener,D.pen,...D.art];mates.forEach(o=>{o.off=new T.Vector3();o.vel=new T.Vector3();scene.add(o)})

/* layout that depends on the window */
let gradeLines=null,heroEnd,byeEnd
function size(){
  w=innerWidth;h=$('.stage').clientHeight||innerHeight
  const d=Math.min(devicePixelRatio||1,dprCap);gl.setPixelRatio(d);gl.setSize(w,h,false);buf.setSize(gl.domElement.width,gl.domElement.height);U.res.value.set(gl.domElement.width,gl.domElement.height)
  $('#gl').style.height=h+'px'
  cam.aspect=w/h;cam.updateProjectionMatrix();W=VH*w/h;portrait=w/h<.85
  const m=portrait?.42:.75,inn=W-2*m
  let l
  if(portrait){l=fit(['PICK','ME','UP'],inn,-inn/2,0,.42);const tot=-l[2].y,sc=Math.min(1,6.9/tot);l.forEach(q=>{q.h*=sc;q.x*=1;q.y=q.y*sc+3.55})}
  else{l=fit(['ME UP'],inn,-inn/2,0,0);const H=Math.min(l[0].h,3.2);l=[{t:'PICK',h:H,x:-inn/2+.2,y:.53},{t:'ME UP',h:H,x:-inn/2+.2,y:-.31-H}]}
  heroPts=layout(l);hero.set((scribble(heroPts)),.034*Math.sqrt(l[0].h/2));heroEnd=heroPts.at(-1)
  if(portrait){l=fit(['WRITE','SOON'],inn,-inn/2,2.9,.4)}
  else{l=fit(['WRITE SOON'],inn,-inn/2,2.7,.4)}
  byePts=layout(l);bye.set((scribble(byePts)),.034*Math.sqrt(l[0].h/2));byeEnd=byePts.at(-1);byeEnd.line=l.at(-1).y
  sheet.scale.set(W,VH,1);sheet.material.uniforms.sz.value.set(W,VH)
  const rw=Math.round(Math.min(1800,w*d)),rh=Math.round(rw*h/w);if(!rt||Math.abs(rt.width-rw)>2||Math.abs(rt.height-rh)>140){rt?.dispose();rt=new T.WebGLRenderTarget(rw,rh,{depthBuffer:false});sheet.material.uniforms.t.value=rt.texture;wrote=-1}
  Object.assign(inkC,{left:-W/2,right:W/2,top:VH/2,bottom:-VH/2});inkC.updateProjectionMatrix()
  const c=sun.shadow.camera,sx=Math.max(4,W/2+2.5);Object.assign(c,{left:-sx,right:sx,top:8,bottom:-8,near:2,far:40});c.updateProjectionMatrix()
  markPts=null;measure();dirty=6
}

/* scroll -> one number, s: scene index + progress */
const secs=$$('main section');let tops=[],lens=[],ends=0
secs.forEach((e,i)=>{e.style.height=`calc(${e.dataset.h} * 100lvh)`;if(i<secs.length-1)e.style.marginBottom='-100lvh'})
function measure(){tops=secs.map(e=>e.getBoundingClientRect().top+scrollY);lens=secs.map(e=>e.offsetHeight-h)}
const sAt=y=>{let i=0;while(i<tops.length-1&&y>=tops[i+1])i++;return i+clamp((y-tops[i])/lens[i])}
const goto=(i,t)=>scrollTo({top:tops[i]+lens[i]*t})
let s=0,target=0,dirty=6,wrote=-1

/* pencil poses [at, tipx, tipy, tipz, lean, tilt, roll, scale] */
function poses(){
  const e=heroEnd,x=portrait
  return x?[
   [0,e.x,e.y,.02,-24,24,0,.95],[.45,.2,-1.6,1,-14,16,140,.95],[.98,-.15,-2.7,1.5,-9,14,230,1.12],[1.12,-.15,-2.7,1.5,-9,14,260,1.12],[1.62,-.15,-2.7,1.5,-9,14,1340,1.12],[1.74,-.15,-1.2,1.8,-9,14,1380,1.15],
   [1.86,-.45,-1.9,2,-14,8,1420,2.3],[1.97,-.45,-1.9,2,-14,8,1430,2.3],[2.16,0,-3.5,1.5,0,0,1530,.66],[2.46,0,-2.95,1.5,0,0,1530,.5],[2.7,0,-2.95,1.5,0,0,1530,.5],[2.86,0,-3.5,1.5,0,0,1530,.66],[3.1,.9,-.9,.02,-28,36,1660,.6],[3.88,.9,-.9,.02,-28,36,1660,.6],
   [4.12,-2.6,2.4,.3,-100,0,1700,.5],[4.4,-1.75,-3.5,.21,-82,0,2280,.36],[4.85,-1.75,-3.5,.21,-82,0,2280,.36],[5.1,1.2,3.0,1.2,-35,30,2420,.5],[5.88,1.6,-4.0,.6,-30,30,2480,.5],[6.08,-1.8,2.5,.02,-30,32,2500,.7],[7,-1.8,-3,.02,-30,32,2500,.7]
  ]:[
   [0,e.x,e.y,.02,-27,17,0,1.42],[.45,-1.5,-2.2,1,-58,14,150,1.5],[.98,-2.1,-2.3,1.6,-66,13,260,1.75],[1.12,-2.1,-2.3,1.6,-66,13,290,1.75],[1.62,-2.1,-2.3,1.6,-66,13,1370,1.75],[1.74,-1,-.9,2,-57,12,1400,1.8],
   [1.86,-3.6,-1.5,2.4,-66,8,1430,3.3],[1.97,-3.4,-1.45,2.4,-66,8,1440,3.3],[2.16,-4.95,.45,1.5,-86,0,1530,.86],[2.86,-4.95,.45,1.5,-86,0,1530,.86],[3.1,3.6,-1.2,.02,-34,34,1640,1.05],[3.88,3.6,-1.2,.02,-34,34,1640,1.05],
   [4.12,-7,4.6,.4,-96,0,1700,.9],[4.42,-5.2,-3.25,.36,-85,0,2360,.82],[4.85,-5.2,-3.25,.36,-85,0,2360,.82],[5.1,5.2,3.4,1.2,-40,30,2480,.8],[5.88,5.6,-3.4,.6,-34,30,2520,.8],[6.08,-6.4,2.5,.02,-36,32,2540,1.0],[7,-6.4,-2,.02,-36,32,2540,1.0]
  ]
}
let KF=[];const pose=[0,0,0,0,0,0,1],tmp=[]
function poseAt(v){let i=0;while(i<KF.length-2&&v>=KF[i+1][0])i++;const a=KF[i],b=KF[i+1],lin=v>1.12&&v<1.62,t=lin?seg(v,a[0],b[0]):ease(seg(v,a[0],b[0]));for(let j=0;j<7;j++)pose[j]=lerp(a[j+1],b[j+1],t)}
const mix=(p,k)=>{for(let j=0;j<7;j++)pose[j]=lerp(pose[j],p[j],k)}
const along=(pts,k)=>{let a=0,b=pts.length-1;while(a<b){const m=(a+b)>>1;pts[m].k<k?a=m+1:b=m}return pts[a]}
const q1=new T.Quaternion(),q2=new T.Quaternion(),X=new T.Vector3(1,0,0),Yv=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),v3=new T.Vector3()
function place(o,p){o.position.set(p[0],p[1],p[2]);o.quaternion.setFromAxisAngle(Z,p[3]*rad).multiply(q1.setFromAxisAngle(X,p[4]*rad)).multiply(q2.setFromAxisAngle(Yv,p[5]*rad));o.scale.setScalar(p[6])}

/* pointer */
const ptr={x:0,y:0,sx:0,sy:0,wx:0,wy:0,down:false,draw:0,over:false,lx:0,ly:0}
addEventListener('pointermove',e=>{ptr.x=e.clientX/w*2-1;ptr.y=1-e.clientY/h*2;ptr.fresh=true;dirty=Math.max(dirty,40)},{passive:true})
const pad=$('#pad'),toWall=e=>{ptr.wx=(e.clientX/w-.5)*W;ptr.wy=(.5-e.clientY/h)*VH}
pad.addEventListener('pointerdown',e=>{toWall(e);ptr.down=true;ptr.over=true;ptr.lx=ptr.wx;ptr.ly=ptr.wy;pad.setPointerCapture(e.pointerId);job=null;dot();dirty=60})
pad.addEventListener('pointermove',e=>{for(const c of e.getCoalescedEvents?.()??[e]){toWall(c);ptr.over=true;if(ptr.down)trace()}dirty=60})
const up=()=>{ptr.down=false;if(coarse)ptr.over=false};pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);pad.addEventListener('pointerleave',()=>{if(!ptr.down)ptr.over=false})
const queue=[]
function dot(){queue.push([ptr.wx,ptr.wy,ptr.wx+.02,ptr.wy+.02])}
function trace(){const d=Math.hypot(ptr.wx-ptr.lx,ptr.wy-ptr.ly);if(d<.012)return;queue.push([ptr.lx,ptr.ly,ptr.wx,ptr.wy]);ptr.lx=ptr.wx;ptr.ly=ptr.wy}

/* grade buttons */
const box=$('#gradeBtns');let job=null
GR.forEach(([n,d],i)=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-pressed',i==grade);const c=Math.round(lerp(150,24,d*d));b.style.background=`rgb(${c},${c},${c})`;b.onclick=()=>pick(i);box.append(b)})
function pick(i){grade=i;[...box.children].forEach((b,j)=>b.setAttribute('aria-pressed',j==i));pen.stamp(GR[i][0]);writeGrade(true);dirty=300}
function writeGrade(clear){
  if(clear)wipeInk()
  const t=GR[grade][0],m=portrait?.5:1,l=portrait?fit([t],W-2*m,-W/2+m,0,0):[{t,h:5.4,x:-W/2+m,y:0}]
  l[0].h=Math.min(l[0].h,portrait?3.6:5.4);l[0].y=portrait?.2:-1.45
  const pts=layout(l);job={k:0,w:l[0].h*(portrait?.62:.36),pts,lines:(scribble(pts)),i:0,dur:1.5};job.lines.sort((a,b)=>a[1][2]-b[1][2]);wrote=1
}
$('#rub').onclick=()=>{const n=portrait?9:8,p=[];for(let i=0;i<=n;i++)p.push([(i%2?1:-1)*W*.5,lerp(4.4,portrait?-2.6:-3.4,i/n)]);job={rub:true,k:0,p,last:p[0],dur:1.7};dirty=300}
$('#save').onclick=()=>{pen.visible=false;present();const c=document.createElement('canvas'),g=gl.domElement;c.width=g.width;c.height=g.height;const x=c.getContext('2d');x.drawImage(g,0,0);pen.visible=true
  x.fillStyle=K;const f=Math.max(14,c.width/90);x.font=`600 ${f}px Anek,sans-serif`;x.fillText(`Drawn with a ${GR[grade][0]} in an unofficial concept by Lakshay Jain, not affiliated with Hindustan Pencils`,f*1.5,c.height-f*1.5,c.width-f*3)
  c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='my-pencil-drawing.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)});dirty=6}

/* DOM actors */
const timed=$$('[data-in]').map(e=>({e,i:secs.indexOf(e.closest('section')),a:+e.dataset.in,b:+e.dataset.out}))
const show=(e,o)=>{o=clamp(o);if(e._o===o)return;e._o=o;e.style.opacity=o;e.style.visibility=o>.01?'visible':'hidden'}
const project=(obj,x,y,z)=>{v3.set(x,y,z);obj.localToWorld(v3).project(cam);return[(v3.x*.5+.5)*w,(.5-v3.y*.5)*h]}
const partEls=Object.fromEntries($$('.parts li').map(e=>[e.dataset.p,e])),mateEls=Object.fromEntries($$('.mates li').map(e=>[e.dataset.m,e]))
const at=(e,x,y,ax=0,ay=.5)=>{const W0=e.offsetWidth,H0=e.offsetHeight;x=clamp(x-ax*W0,10,w-W0-10);y=clamp(y-ay*H0,portrait?76:84,h-H0-12);e.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`}
const paper=$('#fake .paper')
$('.jump').onclick=e=>{e.preventDefault();goto(5,.75);history.replaceState(0,'','#fake')}
$('.name').onclick=e=>{e.preventDefault();goto(0,0)}

/* marks on the notice: ring round "fraud", line under "completely automated" */
function marks(){
  const top=paper.getBoundingClientRect(),f=r=>[(r.left/w-.5)*W,(.5-r.top/h)*VH,(r.right/w-.5)*W,(.5-r.bottom/h)*VH]
  const a=f($('#fraud').getBoundingClientRect()),rs=[...$('#auto').getClientRects()].map(f),pts=[]
  const cx=(a[0]+a[2])/2,cy=(a[1]+a[3])/2,rx=(a[2]-a[0])/2+.22,ry=(a[1]-a[3])/2+.02
  for(let i=0;i<=80;i++){const t=(200+i/80*560)*rad,g=1+i/80*.09;pts.push([cx+rx*g*Math.cos(t),cy+ry*g*Math.sin(t),i/80*.5])}
  const ls=[pts];rs.forEach((b,n)=>{const l=[];for(let i=0;i<=30;i++)l.push([lerp(b[0],b[2],i/30),b[3]+.0+Math.sin(i*.5)*.03,.5+(n+i/30)/rs.length*.5]);ls.push(l)})
  mark.set(ls,portrait?.035:.05);markPts=ls.flat().map(p=>({x:p[0],y:p[1],k:p[2]}));markPts.top=top.top
}

const SC=[Y,R,Y,P,R,B,Y].map(c=>new T.Color(c))
let intro=0,t0=0,last=0,slow=0,frames=0,wasIn=-1
const stat=window.__stat={n:0,s:0}

function frame(now){
  requestAnimationFrame(frame)
  const dt=Math.min(.05,(now-last)/1000||.016),real=now-last;last=now
  target=sAt(scrollY)
  if(document.hidden)return
  if(Math.abs(target-s)>.00005||job||intro<1||dirty>0){dirty--}else return
  s+=(target-s)*(1-Math.exp(-dt*(window.__snap?1e4:8)));if(Math.abs(target-s)<.0001)s=target
  if(intro<1)intro=Math.min(1,Math.max(intro+dt/3.1,s*4))
  ptr.sx+=(ptr.x-ptr.sx)*(1-Math.exp(-dt*7));ptr.sy+=(ptr.y-ptr.sy)*(1-Math.exp(-dt*7))
  draw(dt);stat.n++;stat.s=s
  // drop resolution before dropping frames
  if(real<400){slow=lerp(slow,Math.min(real,100),.05);if((++frames>90||frames>25&&slow>40)&&slow>24&&dprCap>1){dprCap=Math.max(1,dprCap-(slow>40?.5:.25));frames=0;slow=16;size()}}
}

function draw(dt){
  const i=Math.min(6,Math.floor(s)),t=s-i
  /* wall */
  let from=i,wp=0
  if(t>.8&&i<6){wp=lerp(0,.75,seg(t,.8,1))}else if(t<.07&&i>0){from=i-1;wp=lerp(.75,1,seg(t,0,.07))}
  const to=Math.min(6,from+1);U.wipe.value=wp;U.a.value.copy(SC[from]);U.b.value.copy(SC[to])
  if(wp>=1){U.wipe.value=0;U.a.value.copy(SC[to]);from=to}
  const wiping=U.wipe.value>0
  U.hole.value=from==5?1:0
  const vis=o=>{const a=o.idx==from,b=wiping&&o.idx==to;o.visible=a||b;o.material.uniforms.inn.value=b?1:0;return o.visible}
  words.forEach(vis);vis(hero);vis(bye);vis(mark);sheet.idx=3;vis(sheet)

  /* camera */
  const desk3=ease(seg(s,4.0,4.3))*(1-ease(seg(s,4.86,5.02))),tl=desk3*(portrait?16:27)*rad
  cam.position.set(ptr.sx*.35,-Math.sin(tl)*DIST+ptr.sy*.25,Math.cos(tl)*DIST);cam.up.set(0,1,0);cam.lookAt(0,0,0)
  if((s>2.95&&s<4)||s>5&&s<6){cam.position.set(0,0,DIST);cam.lookAt(0,0,0)}

  /* pencil: scripted pose first, then whatever it is busy with */
  poseAt(s)
  const calm=1-seg(s,.05,.4)
  if(calm>0){
    pose[3]+=ptr.sx*-9*calm;pose[4]+=ptr.sy*-8*calm;pose[5]+=ptr.sx*70*calm
    hero.material.uniforms.to.value=intro
    if(intro<1){const k=ease(intro)*.15+intro*.85,p=along(heroPts,k);hero.material.uniforms.to.value=k
      mix([p.x,p.y,.02,KF[0][4]+Math.sin(k*170)*2.2,KF[0][5],k*300-300,pose[6]],1)}
  }else hero.material.uniforms.to.value=1

  /* 2 sharpen */
  const sp=seg(s,1.12,1.62);pen.setSharp(s<1.12?0:s>1.62?1:ease(sp))
  {const m=s>1.5?ease(seg(s,1.6,1.86)):0
   if(words[0].visible){const ww=W-(portrait?.7:1.3)
    if(portrait){const hh=words[0].put(0,2.75,ww,m,lerp(1,1.35,m));words[1].put(0,lerp(-1.2,-1.7,m),ww,m,lerp(1,.95,m))}
    else{words[0].put(0,lerp(2.3,1.7,m),ww,m,lerp(1.15,1.18,m));words[1].put(-W/2+.65+lerp(2.6,1.7,m),lerp(-2.4,-3.3,m),lerp(5.2,3.4,m),m,1)}}}
  const slide=(1-out(seg(s,.86,1.1)))+ease(seg(s,1.63,1.78));shp.visible=s>.86&&s<1.79
  if(shp.visible){const ps=pose.slice();ps[5]=0;place(shp,ps);v3.set(0,-1,0).applyQuaternion(shp.quaternion).multiplyScalar(slide*11);shp.position.add(v3);shp.position.addScaledVector(v3.set(0,-1,0).applyQuaternion(shp.quaternion),.12*pose[6]);shp.blade.position.z=.67+Math.sin(sp*90)*.012*(sp>0&&sp<1)}
  shav.forEach((o,n)=>{const a=1.13+n*.165,g=seg(s,a,a+.165),f=seg(s,a+.165,a+.165+.24)
    if(g<=0||f>=1){o.visible=false;return}
    o.grow(out(g)*.98,f);const sc=pose[6]*(portrait?.8:.72)
    v3.set(.15,1.0,.75);const base=v3.applyQuaternion(shp.quaternion).multiplyScalar(pose[6]).add(shp.position)
    o.position.copy(base);o.position.x+=(portrait?.5:1.5)*f*(n%2?1:-.4);o.position.y-=f*f*(portrait?9:10)-f*.6;o.position.z+=Math.sin(f*3)*1.2
    o.rotation.set(-.35+f*.5+n*.12,.5+f*.9*(n%2?-1:1),-.7+f*2.6*(n%2?-1:1));o.scale.setScalar(sc)})

  /* 3 take apart */
  const e=ease(seg(s,2.2,2.46))*(1-ease(seg(s,2.7,2.86)))
  const tw=e*(seg(s,2.4,2.76)-.5);pen.explode(e,portrait?{gap:1.62,y:[.6,.2,-.6,1.4,-.2,1.75,2.7]}:{gap:1.66,y:[-1.5,1.0,.5,1.6,-.4,1.75,3.0]})
  for(const[k,a]of[['woodA',1.1],['woodB',-1.1],['core',4],['ferrule',5],['eraser',5]])pen.parts[k].rotation.y+=tw*a
  pen.parts.ferrule.rotation.z=0
  if(words[2].visible){const m=ease(seg(s,2.16,2.46))*(1-ease(seg(s,2.7,2.86))),ww=W-(portrait?.7:1.3)
    if(portrait){words[2].put(0,lerp(1.45,5.7,m),ww,1-m*.75,lerp(1.6,1,m));words[3].put(0,lerp(-1.75,-4.4,m),ww,1-m*.75,lerp(1.45,1,m))}
    else{words[2].put(0,lerp(2.1,4.4,m),ww,1-m*.7,lerp(.96,.8,m));words[3].put(0,lerp(-2.15,-4.6,m),ww,1-m*.7,lerp(.78,.66,m))}}

  /* 4 paper */
  const onPad=s>3.1&&s<3.86;if(onPad!==pad._on){pad._on=onPad;pad.classList.toggle('on',onPad)}
  if(s>3.04&&s<3.9&&wrote<0)writeGrade(true)
  if(s<2.9||s>4.2){if(wrote>0&&s<2.9)wrote=-1}
  let busy=null
  if(rt&&s>3&&s<4){const[,Dk,S,wd]=GR[grade]
    if(queue.length)ink(queue.splice(0),wd*(portrait?.62:1)*.8,Dk,S,.8)
    if(job){job.k=Math.min(1,job.k+dt/job.dur)
      if(job.rub){const f=job.k*(job.p.length-1),n=Math.min(job.p.length-2,Math.floor(f)),a=job.p[n],b=job.p[n+1],x=lerp(a[0],b[0],f-n),y=lerp(a[1],b[1],f-n)
        const sg=[];if(n!==job.n&&job.n!=null)sg.push([...job.last,...a],[...a,x,y]);else sg.push([...job.last,x,y]);job.n=n;job.last=[x,y]
        ink(sg,portrait?.75:1,0,0,.93);busy=[x,y,1]}
      else{const k=job.k,sg=[];while(job.i<job.lines.length&&job.lines[job.i][1][2]<=k){const[a,b]=job.lines[job.i++];sg.push([a[0],a[1],b[0],b[1]])}
        ink(sg,wd*job.w,Dk,S,.6);const p=along(job.pts,k);busy=[p.x,p.y,0]}
      if(job.k>=1){job=null;dirty=60}}
    const wt=Math.max(0,1-Math.abs(s-3.48)/.42*1)>0?1:0
    const goal=busy?[busy[0],busy[1],.02]:ptr.over?[ptr.wx,ptr.wy,ptr.down?.02:.35]:[pose[0],pose[1],.02]
    const q=draw.p||(draw.p=[pose[0],pose[1],.02,0]);const kk=1-Math.exp(-dt*(busy||ptr.down?40:12));for(let n=0;n<3;n++)q[n]+=(goal[n]-q[n])*kk;q[3]+=((busy&&busy[2]?1:0)-q[3])*(1-Math.exp(-dt*11))
    const near=seg(s,3.04,3.1)*(1-seg(s,3.86,3.94))
    if(near>0&&wt){const ln=pose[3]+(busy&&!busy[2]?Math.sin(job?.k*190)*3:0)+(ptr.down?(ptr.wx-q[0])*6:0)
      const fl=ease(q[3]);const lean=ln+180*fl
      const T0=[q[0],q[1],q[2],lean,lerp(pose[4],-pose[4],fl),pose[5],pose[6]]
      if(fl>.001){ // turned round: the eraser end has to land where the tip was
        const Lh=LEN*pose[6]*fl,a=lean*rad,b=T0[4]*rad;T0[0]+=Math.sin(a)*Math.cos(b)*Lh;T0[1]-=Math.cos(a)*Math.cos(b)*Lh;T0[2]-=Math.sin(b)*Lh}
      mix(T0,near)}
  }

  /* 5 boxmates */
  if(words[4].visible){const m=ease(seg(s,4.05,4.4));if(portrait)words[4].put(0,3.35,W-.6,m,lerp(1,2.1,m));else words[4].put(0,lerp(1.2,3.05,m),W-1.2,m,lerp(1,1.15,m))}
  matesStep(dt)

  /* 6 the notice */
  {const n=5;const a=seg(s,5.02,5.24),inS=s>5.0&&s<6.3
   if(inS){const ph=paper.offsetHeight,vh=secs[n].firstElementChild.clientHeight,free=vh-54-ph,c=0
     const end=free<0?lerp(-free/2+4,free/2-4,seg(s,5.45,5.7)):0
     paper.style.transform=`translateY(${((1-out(a))*vh*1.05+c+end).toFixed(1)}px) rotate(${((1-out(a))*7-.9).toFixed(2)}deg)`;paper.style.visibility='visible'
     draw.pan=end;if(a>=1&&(!markPts)){marks();markPts.pan=end}
     if(markPts&&a<1)markPts=null
   }else paper.style.visibility='hidden'
   const k=seg(s,5.27,5.6);mark.visible=mark.visible&&!!markPts&&k>0&&a>=1;mark.material.uniforms.to.value=k
   if(markPts){const my=mark.position.y=(markPts.pan-draw.pan)*VH/h
     const p=along(markPts,k),ww=ease(seg(s,5.2,5.27))*(1-ease(seg(s,5.61,5.72)));mix([p.x,p.y+my,.03,pose[3]+Math.sin(k*60)*2,pose[4],pose[5],pose[6]],ww)}}

  /* 7 write soon */
  if(s>5.95){const k=seg(s,6.1,6.62),dy=portrait?0:-1.9*(1-ease(seg(s,6.64,6.88)));bye.position.y=dy;bye.material.uniforms.to.value=k;const p=along(byePts,k)
    mix([p.x,p.y+dy,.02,pose[3]+Math.sin(k*150)*2.4,pose[4],pose[5]+k*260,pose[6]],ease(seg(s,6.02,6.1)))
    const b=ease(seg(s,6.66,6.92));if(b>0)mix(portrait?[-1.75,-2.35,.3,-83,0,3300,.37]:[-W/2+.8,-2.05,.6,-88.5,0,3300,(W-1.6)/LEN],b)
  }else bye.material.uniforms.to.value=0
  place(pen,pose);pen.updateMatrixWorld(true)

  /* captions */
  show($('.n-hero'),seg(intro,.75,1)*(1-seg(s,.08,.22)))
  for(const q of timed){const l=s-q.i;show(q.e,seg(l,q.a,q.a+.06)*(1-seg(l,q.b-.06,q.b)))}
  {const o=seg(e,.8,1);for(const k in partEls)show(partEls[k],o)
   if(o>0){const G=pen.parts,g=(p,y,x=0)=>project(G[p],x,y,0)
    if(portrait){const f=(k,p,y,dx,dy,ax,ay)=>{const c=g(p,y);at(partEls[k],c[0]+dx,c[1]+dy,ax,ay)}
      f('coat','coatB',9.45,-16,-12,0,1);f('wood','woodA',.1,16,12,0,0);f('core','core',.1,-10,0,1,.7);f('ferrule','ferrule',9.75,24,0,0,.5);f('eraser','eraser',10.4,24,0,0,.5)}
    else{const f=(k,p,y,ax)=>{const c=g(p,y);at(partEls[k],c[0]+(ax?-18:18),c[1],ax)}
      f('coat','coatA',9.45,0);f('wood','woodA',.1,1);f('core','core',.1,1)
      let c=g('ferrule',9.7);at(partEls.ferrule,c[0],c[1]+44,.3,0);c=g('eraser',10.4);at(partEls.eraser,c[0],c[1]-40,.3,1)}}}
  present()
}

/* desk: scripted drops, plus a nudge from the pointer */
const ray=new T.Raycaster(),flat=new T.Plane(new T.Vector3(0,0,1),0),hit=new T.Vector3()
const drop=t=>{t=clamp(t);const n=7.56,d=2.75;if(t<1/d)return 1-n*t*t;if(t<2/d){t-=1.5/d;return 1-(n*t*t+.75)}if(t<2.5/d){t-=2.25/d;return 1-(n*t*t+.9375)}t-=2.625/d;return 1-(n*t*t+.984375)}
function matesStep(dt){
  const on=s>3.98&&s<5.03;mates.forEach(o=>o.visible=on);for(const k in mateEls)if(!on)show(mateEls[k],0);if(!on)return
  const go=ease(seg(s,4.84,5.0)),x=portrait
  // [x,y,rot, start, kind]
  const L=x?{scale:[-.1,-1.6,8,4.18,.42],eraser:[1.35,.75,-18,4.3,.62],sharpener:[-1.45,.55,24,4.36,.62],pen:[.25,.35,-14,4.24,.48],art:[-1.0,-2.6,84,4.12,.5]}
          :{scale:[-1.9,-1.55,5,4.18,.92],eraser:[2.1,.7,-17,4.32,1.05],sharpener:[-6.0,.35,22,4.38,1.05],pen:[-2.0,.45,-64,4.26,.92],art:[5.75,-1.35,-8,4.12,.98]}
  if(ptr.fresh&&!coarse||ptr.fresh){ray.setFromCamera(v3.set(ptr.x,ptr.y,0),cam);if(ray.ray.intersectPlane(flat,hit)){const mx=clamp(hit.x-(draw.hx??hit.x),-.6,.6),my=clamp(hit.y-(draw.hy??hit.y),-.6,.6);draw.hx=hit.x;draw.hy=hit.y
    if(s>4.6)mates.forEach(o=>{if(!o.home)return;const d=Math.hypot(o.position.x-hit.x,o.position.y-hit.y);if(d<1.5){o.vel.x+=mx*9*(1-d/1.5);o.vel.y+=my*9*(1-d/1.5);o.vel.z+=(mx-my)*3*(1-d/1.5)}})}ptr.fresh=false}
  const put=(o,l,y0,roll)=>{const t=seg(s,l[3],l[3]+.3),sc=l[4];o.home=true
    o.off.addScaledVector(o.vel,dt);o.vel.addScaledVector(o.off,-dt*26);o.vel.multiplyScalar(Math.exp(-dt*4.5));if(o.vel.lengthSq()>1e-5||o.off.lengthSq()>1e-5)dirty=Math.max(dirty,4)
    const z=drop(t)*9*(t<1);o.scale.setScalar(sc);o.visible=t>0
    o.position.set(l[0]+o.off.x,l[1]+o.off.y-go*0+go*(x?9:14)*(l[1]>0?1:-1)*0+go*l[0]*.0,(y0||.02)*1+z)
    o.position.x+=go*(l[0]<0?-1:1)*(x?5:13)
    o.rotation.set(0,0,l[2]*rad+o.off.z+(1-t)*1.3*(l[0]<0?1:-1));if(roll!=null){o.rotation.z=l[2]*rad+o.off.z*.4;o.children[0].rotation.y=0}
    if(z>.02)o.rotation.x=z*.09}
  put(D.scale,L.scale,.02);put(D.eraser,L.eraser,.02);put(D.sharpener,L.sharpener,.02)
  put(D.pen,L.pen,.36*L.pen[4])
  D.art.forEach((o,n)=>{const l=L.art.slice(),t=out(seg(s,4.1+n*.035,4.42+n*.045)),r=o.r*l[4],sp=r*2.25;const dx=(n-1.5)*sp
    const a=l[2]*rad,ux=Math.cos(a),uy=Math.sin(a),far=(1-t)*(x?-6:11);o.scale.setScalar(l[4])
    o.off.addScaledVector(o.vel,dt);o.vel.addScaledVector(o.off,-dt*26);o.vel.multiplyScalar(Math.exp(-dt*4.5));if(o.vel.lengthSq()>1e-5||o.off.lengthSq()>1e-5)dirty=Math.max(dirty,4);o.home=true
    const m=dx+far+go*(x?-7:12)+o.off.x*ux+o.off.y*uy
    o.position.set(l[0]+ux*m,l[1]+uy*m+(n%2?.18:-.1)*l[4],r*.96);o.rotation.set(0,0,a+(n-1.5)*.02);o.children[0].rotation.y=m/r*1})
  const lab=(k,o,px,py,ax,st)=>{v3.set(o.position.x+px,o.position.y+py,.3).project(cam);show(mateEls[k],seg(s,st,st+.05)*(1-seg(s,4.82,4.87)));at(mateEls[k],(v3.x*.5+.5)*w,(.5-v3.y*.5)*h,ax,.5)}
  if(x){lab('scale',D.scale,1.5,-.42,.5,4.46);lab('eraser',D.eraser,0,-.8,.5,4.58);lab('sharpener',D.sharpener,0,-1.05,.5,4.64);lab('pen',D.pen,.65,-1.15,.5,4.52);lab('art',D.art[2],1.75,-.1,.5,4.46);lab('pencils',pen,.75,-.42,.5,4.46)}
  else{lab('scale',D.scale,5.45,.4,.5,4.46);lab('eraser',D.eraser,-.7,-1.1,.5,4.58);lab('sharpener',D.sharpener,.4,-1.5,.5,4.64);lab('pen',D.pen,1.2,-.35,.5,4.52);lab('art',D.art[1],.5,-3.7,.5,4.46);lab('pencils',pen,4.6,-.55,.5,4.46)}
}

size();KF=poses();const re=()=>{size();KF=poses()}
let lw=innerWidth;addEventListener('resize',()=>{if(coarse&&innerWidth==lw)return;lw=innerWidth;re()})
addEventListener('scroll',()=>{const x=Math.max(0,scrollY-tops[6]-lens[6]);if(x!==draw.x){draw.x=x;gl.domElement.style.transform=x?`translateY(${-x}px)`:''}dirty=Math.max(dirty,8)},{passive:true})
gl.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();root.classList.remove('live');secs.forEach(q=>q.style.cssText='');$$('[style]').forEach(q=>q.removeAttribute('style'))})
if(location.hash=='#fake')goto(5,.75);else if(scrollY>10)intro=1
window.__go=v=>{const i=Math.min(6,Math.floor(v));goto(i,v-i)}
requestAnimationFrame(frame)
}
