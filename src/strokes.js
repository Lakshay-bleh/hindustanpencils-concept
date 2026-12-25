// Single-stroke lettering, drawn for this page. Unit height, y up.
const arc=(cx,cy,rx,ry,a0,a1,n=14)=>Array.from({length:n+1},(_,i)=>{const a=(a0+(a1-a0)*i/n)*Math.PI/180;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a)]})
const L=(...p)=>p
const G={
 P:[.62,L([0,0],[0,1]),[[0,1],...arc(.32,.74,.28,.26,90,-90),[0,.48]]],
 I:[.04,L([.02,1],[.02,0])],
 C:[.7,arc(.38,.5,.37,.5,48,312,22)],
 K:[.66,L([0,1],[0,0]),L([.62,1],[.02,.42]),L([.2,.6],[.66,0])],
 M:[.9,L([0,0],[.06,1],[.45,.28],[.84,1],[.9,0])],
 E:[.54,L([.54,1],[0,1],[0,0],[.56,0]),L([0,.52],[.46,.52])],
 U:[.7,[[0,1],...arc(.35,.34,.35,.34,180,360),[.7,1]]],
 W:[1.02,L([0,1],[.24,0],[.51,.78],[.78,0],[1.02,1])],
 R:[.64,L([0,0],[0,1]),[[0,1],...arc(.32,.75,.27,.25,90,-90),[0,.5]],L([.26,.5],[.64,0])],
 T:[.66,L([0,1],[.66,1]),L([.33,1],[.33,0])],
 S:[.6,[...arc(.31,.75,.27,.25,40,270),...arc(.3,.26,.29,.26,90,-145)]],
 O:[.78,arc(.39,.5,.39,.5,95,460,28)],
 N:[.72,L([0,0],[0,1],[.72,0],[.72,1])],
 H:[.68,L([0,1],[0,0]),L([.68,1],[.68,0]),L([0,.52],[.68,.52])],
 B:[.62,L([0,1],[0,0]),[[0,1],...arc(.28,.77,.25,.23,90,-90),[0,.54]],[[.2,.54],...arc(.3,.27,.31,.27,90,-90),[0,0]]],
 2:[.62,[...arc(.3,.71,.29,.29,165,-25),[0,0],[.64,0]]],
 4:[.7,L([.5,0],[.5,1],[0,.3],[.7,.3])],
 6:[.62,[[.5,1],...arc(.31,.31,.31,.31,140,500,26)]],
 8:[.62,[...arc(.31,.76,.24,.24,-90,270,22),...arc(.31,.27,.31,.27,90,-270,24)]],
}
const GAP=.27
const widthOf=w=>[...w].reduce((s,c)=>s+(c==' '?.38:G[c][0]+GAP),-GAP)
/** lines: [{t,h,x,y}] baseline-left; returns dense centreline samples {x,y,k,h,brk,nx,ny} */
export function layout(lines){
  const out=[];let k=0,id=0
  for(const l of lines){let x=l.x;for(const c of l.t){if(c==' '){x+=.38*l.h;continue}
    const[g,...st]=G[c];id++
    for(const s of st){let first=true,px,py
      for(let i=0;i<s.length-1;i++){const[ax,ay]=s[i],[bx,by]=s[i+1],len=Math.hypot(bx-ax,by-ay);if(len<1e-4)continue
        const n=Math.max(1,Math.round(len/.02))
        for(let j=first?0:1;j<=n;j++){const f=j/n,X=x+(ax+(bx-ax)*f)*l.h,Y=l.y+(ay+(by-ay)*f)*l.h
          k+=first?.3*l.h:Math.hypot(X-px,Y-py);out.push({x:X,y:Y,k,id,h:l.h,brk:first,tx:(bx-ax)/len,ty:(by-ay)/len});first=false;px=X;py=Y}}}
    x+=(g+GAP)*l.h}}
  out.forEach(p=>p.k/=k);return out
}
export function fit(words,W,x,top,gap){ // justify every line to the same width, like a poster
  let y=top;return words.map(t=>{const h=W/widthOf(t);y-=h;const l={t,h,x,y};y-=gap;return l})
}
let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647
/** Hand hatching: slanted lines clipped to the fat shape of each letter. Segments [[x,y,k],[x,y,k]], in drawing order. */
export function scribble(pts,amp=.1){
  sd=7;const out=[],letters=[];let cur
  for(const p of pts){if(!cur||cur.id!==p.id){cur=[];cur.id=p.id;letters.push(cur)}cur.push(p)}
  for(const l of letters){const h=l[0].h,R=amp*h
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const p of l){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)}
    const cx=(x0+x1)/2,cy=(y0+y1)/2,rad=Math.hypot(x1-x0,y1-y0)/2+R
    for(const[ang,gap]of[[.86,.026],[.98,.031],[2.0,.06]]){const c=Math.cos(ang),s=Math.sin(ang),st=.016*h
      for(let v=-rad;v<rad;v+=gap*h*(.75+rnd()*.5)){let a=null,k=0,lx,ly;const skew=(rnd()-.5)*.05
        for(let u=-rad;u<=rad+st;u+=st){const x=cx+c*u-(s)*(v+skew*u),y=cy+s*u+c*(v+skew*u)
          let d=1e9,q;if(u<=rad)for(const p of l){const e=(p.x-x)**2+(p.y-y)**2;if(e<d){d=e;q=p}}
          const inside=d<R*R*(.92+rnd()*.16)
          if(inside){if(!a){const j=rnd()*.03*h;a=[x-c*j,y-s*j];k=q.k}lx=x;ly=y}
          else if(a){const j=rnd()*.03*h;out.push([[a[0],a[1],k+ang*.0],[lx+c*j,ly+s*j,k]]);a=null}}}}}
  return out
}
