"""Bakes the wall lettering (two width masters, same topology, so it can morph) and subsets text fonts.
Fonts: Anek Latin / Anek Devanagari by Ek Type (SIL OFL 1.1). Needs fonttools + brotli."""
import json,sys,os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools import subset
R=os.path.join(os.path.dirname(__file__),'..');N=R+'/node_modules/@fontsource-variable/'
LAT=N+'anek-latin/files/anek-latin-latin-standard-normal.woff2'
DEV=N+'anek-devanagari/files/anek-devanagari-devanagari-wght-normal.woff2'
WORDS=['SHARPEN','ME','TAKE ME','APART','BOXMATES']
def outlines(font,text):
    cm=font.getBestCmap();gs=font.getGlyphSet();x=0;out=[]
    for ch in text:
        n=cm[ord(ch)];pen=DecomposingRecordingPen(gs);gs[n].draw(pen);cs=[];c=None
        for op,a in pen.value:
            if op=='moveTo':c=[a[0]]
            elif op=='lineTo':c.append(a[0])
            elif op=='qCurveTo':
                pts=list(a);off=pts[:-1];end=pts[-1];p0=c[-1]
                for i,q in enumerate(off):
                    e=end if i==len(off)-1 else ((q[0]+off[i+1][0])/2,(q[1]+off[i+1][1])/2)
                    for t in (.25,.5,.75,1):c.append(((1-t)**2*p0[0]+2*t*(1-t)*q[0]+t*t*e[0],(1-t)**2*p0[1]+2*t*(1-t)*q[1]+t*t*e[1]))
                    p0=e
            elif op=='closePath':cs.append(c)
        out.append([[ [p[0]+x,p[1]] for p in c] for c in cs]);x+=gs[n].width
    return out,x
ms=[instantiateVariableFont(TTFont(LAT),{'wght':800,'wdth':w}) for w in (125,75)]
cap=ms[0]['OS/2'].sCapHeight or 700
res={}
for w in WORDS:
    (a,wa),(b,wb)=outlines(ms[0],w),outlines(ms[1],w)
    f=lambda g:[[ [round(v/cap,3) for p in c for v in p] for c in cs] for cs in g]
    res[w]={'a':f(a),'b':f(b),'wa':round(wa/cap,3),'wb':round(wb/cap,3)}
json.dump(res,open(R+'/src/words.json','w'),separators=(',',':'))
def sub(src,out,text,ax=None):
    f=TTFont(src)
    if ax:f=instantiateVariableFont(f,ax)
    o=subset.Options();o.flavor='woff2';o.layout_features=['*'];s=subset.Subsetter(o);s.populate(text=text);s.subset(f);f.flavor='woff2';f.save(out)
sub(LAT,R+'/src/fonts/anek-latin.woff2',''.join(map(chr,range(32,127)))+'–—‘’“”·→×₹')
sub(DEV,R+'/src/fonts/anek-devanagari.woff2',open(R+'/src/index.html',encoding='utf8').read())
