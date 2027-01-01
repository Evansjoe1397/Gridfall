// A long embroidered dragon drawn along a spine. Units are free; y runs down as in SVG.
export const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1]],mul:(a,k)=>[a[0]*k,a[1]*k],len:a=>Math.hypot(a[0],a[1]),unit:a=>{const l=Math.hypot(a[0],a[1])||1;return[a[0]/l,a[1]/l]},perp:a=>[-a[1],a[0]]};
const f=n=>n.toFixed(2),pt=p=>f(p[0])+' '+f(p[1]);
export const poly=p=>'M'+p.map(pt).join('L')+'Z';
export function curve(P,n){const p=[V.sub(V.mul(P[0],2),P[1]),...P,V.sub(V.mul(P.at(-1),2),P.at(-2))],o=[];for(let q=0;q<n;q++){const x=q/(n-1)*(p.length-3-1e-6),i=Math.floor(x),t=x-i,[a,b,c,d]=p.slice(i,i+4);o.push([0,1].map(k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))))}return o}
function even(P,step){const o=[P[0]];let left=step;for(let i=1;i<P.length;i++){let a=P[i-1],b=P[i],L=V.len(V.sub(b,a));while(L>=left){const q=V.add(a,V.mul(V.unit(V.sub(b,a)),left));o.push(q);a=q;L=V.len(V.sub(b,a));left=step}left-=L}return o}
export function taper(P,r){ // polygon around a path with radius function r(t)
  const n=P.length,T=P.map((p,i)=>V.unit(V.sub(P[Math.min(i+1,n-1)],P[Math.max(i-1,0)])));const L=[],R=[];P.forEach((p,i)=>{const w=r(i/(n-1)),q=V.perp(T[i]);L.push(V.add(p,V.mul(q,w)));R.push(V.add(p,V.mul(q,-w)))});return poly([...L,...R.reverse()])}
export const lock=(P,w)=>taper(curve(P,22),t=>w*Math.sin(Math.min(1,t*2.2+.12)*Math.PI/2)*(1-t)**.75);
export function dragon(o){
  const {spine,R,tone,belly=1,legs=[],mane=1,finStep=1.0,headScale=1.15,headTurn=0,id='d',jaw=1}=o,c=tone,out=c.line,lw=R*(o.stroke??.13);
  const P=even(curve(spine,400),R*.12),n=P.length,T=P.map((p,i)=>V.unit(V.sub(P[Math.min(i+2,n-1)],P[Math.max(i-2,0)])));
  const rad=t=>R*(t<.10?.70+3*t:t<.45?1:Math.max(.05,1-((t-.45)/.55)**1.55));
  const at=(i,k)=>V.add(P[i],V.mul(V.perp(T[i]),k*rad(i/(n-1))*belly)); // k>0 is the belly side
  const side=(a,b,k)=>{const q=[];for(let i=a;i<=b;i++)q.push(at(i,k));return q};
  let g='';const S=(d,fill,w=lw,extra='')=>`<path d="${d}" fill="${fill}" stroke="${out}" stroke-width="${f(w)}" stroke-linejoin="round" ${extra}/>`;
  const limb=(L,behind)=>{const i=Math.round(L.at*(n-1)),z=L.size??1,a=at(i,L.root??.35),t=T[i],q=V.mul(V.perp(t),belly),D=(x,y)=>V.add(V.mul(t,-x*(L.flip??1)*R*z),V.mul(q,y*R*z));const e=V.add(a,D(-.9,1.35)),h=V.add(e,D(1.35,.85));let s='';
    for(const[k,w]of[[[-.9,.1],.34],[[-1.25,.55],.28],[[-.8,-.35],.24]])s+=S(lock([e,V.add(e,D(k[0]*.7,k[1]*.6)),V.add(e,D(k[0]*1.5,k[1]*1.1-.25))],w*R*z),c.mane,lw*.7);
    const rd=(a,b)=>u=>R*z*(a+(b-a)*u)*Math.sqrt(Math.max(.02,1-Math.max(0,1-u*5)**2))*Math.sqrt(Math.max(.02,1-Math.max(0,u*6-5)**2));s+=S(taper(curve([V.add(e,V.mul(V.unit(V.sub(e,h)),R*z*.22)),V.add(V.mul(V.add(e,h),.5),D(.10,.16)),h],26),rd(.40,.22)),c.fill)+S(taper(curve([a,V.add(V.mul(V.add(a,e),.5),D(-.22,.05)),V.add(e,V.mul(V.unit(V.sub(e,a)),R*z*.2))],26),rd(.70,.36)),c.fill);for(const u of[.3,.5,.7]){const m=V.add(V.mul(a,1-u),V.mul(e,u));s+=`<path d="M${pt(V.add(m,D(-.22,0)))}Q${pt(V.add(m,D(0,.25)))} ${pt(V.add(m,D(.22,0)))}" fill="none" stroke="${out}" stroke-width="${f(lw*.55)}"/>`}
    for(const ang of[-.75,-.2,.35,.95,2.9]){const d=V.unit(V.sub(h,e)),r=[d[0]*Math.cos(ang)-d[1]*Math.sin(ang),d[0]*Math.sin(ang)+d[1]*Math.cos(ang)],m=V.add(h,V.mul(r,R*z*.55)),bend=V.mul(V.perp(r),R*z*(ang>0?-.16:.16));s+=S(taper(curve([h,V.add(m,bend),V.add(h,V.mul(r,R*z*(ang>2?.75:1.05)))],9),u=>R*z*(.20*(1-u)**.7)),c.claw,lw*.7)}
    s+=S(`M${f(h[0]-R*z*.24)} ${f(h[1])}a${f(R*z*.24)} ${f(R*z*.24)} 0 1 0 ${f(R*z*.48)} 0a${f(R*z*.24)} ${f(R*z*.24)} 0 1 0 ${f(-R*z*.48)} 0Z`,c.fill,lw*.7);return s};
  for(const L of legs.filter(l=>l.behind))g+=limb(L);
  // Back fin: a row of flames.
  const step=Math.max(2,Math.round(R*.62*finStep/(R*.12)));
  for(let i=Math.round(n*.05);i<n*.97;i+=step){const r=rad(i/(n-1)),b=at(i,-.72),t=T[i],o2=V.mul(V.perp(t),-belly);g+=S(lock([V.add(b,V.mul(t,-r*.30)),V.add(b,V.add(V.mul(o2,r*.62),V.mul(t,r*.10))),V.add(b,V.add(V.mul(o2,r*(i/step%2?1.15:1.45)),V.mul(t,r*1.05)))],r*.42),c.mane,lw*.7)}
  // Tail tuft.
  const e=P.at(-1),te=T.at(-1),pe=V.perp(te);for(const[a,b,w]of[[2.6,0,.42],[2.1,1.0,.34],[2.1,-1.0,.34],[1.2,1.3,.26],[1.2,-1.3,.26]])g+=S(lock([V.add(e,V.mul(te,-R*.5)),V.add(e,V.add(V.mul(te,R*a*.5),V.mul(pe,R*b*.75))),V.add(e,V.add(V.mul(te,R*a),V.mul(pe,R*b*.55)))],R*w),c.mane,lw*.7);
  // Body, scales and belly plates.
  const body=poly([...side(0,n-1,1),...side(0,n-1,-1).reverse()]);
  g+=S(body,c.fill,lw*1.25);g+=`<clipPath id="${id}b"><path d="${body}"/></clipPath><g clip-path="url(#${id}b)">`;
  for(let row=0,i=n-3;i>0;row++){const r=rad(i/(n-1)),st=Math.max(1,Math.round(r*.40/(R*.12)));for(let k=-2;k<=2;k++){const x=(k+(row%2?.5:0))*.42-.28;if(x>.42||x<-1.15)continue;const p=at(i,x),t=T[i],q=V.mul(V.perp(t),belly),w=r*.235,h=r*.50;const A=V.add(p,V.mul(q,-w)),B=V.add(p,V.mul(q,w)),C=V.add(p,V.mul(t,h)),h1=V.add(A,V.mul(t,h*.75)),h2=V.add(B,V.mul(t,h*.75));
      g+=`<path d="M${pt(A)}C${pt(h1)} ${pt(C)} ${pt(C)}C${pt(C)} ${pt(h2)} ${pt(B)}Z" fill="${x<-.55?c.dark:k%2?c.fill:c.light}" stroke="${out}" stroke-width="${f(lw*.55)}"/>`}i-=st}
  g+=`<path d="${poly([...side(0,n-1,.42),...side(0,n-1,1.2).reverse()])}" fill="${c.belly}" stroke="${out}" stroke-width="${f(lw*.8)}"/>`;
  for(let i=2;i<n-2;){const r=rad(i/(n-1));const a=at(i,.42),b=at(Math.min(n-1,i+Math.round(r*.18/(R*.12))),1.05);g+=`<path d="M${pt(a)}L${pt(b)}" stroke="${out}" stroke-width="${f(lw*.6)}"/>`;i+=Math.max(1,Math.round(r*.34/(R*.12)))}
  g+=`<path d="M${side(0,n-1,-.62).map(pt).join('L')}" fill="none" stroke="${c.light}" stroke-width="${f(R*.10)}" opacity=".55"/></g>`;
  for(const L of legs.filter(l=>!l.behind))g+=limb(L);
  // Head: drawn facing +x with y up, then turned to follow the neck.
  const H=R*headScale,d=V.mul(T[0],-1),ang=Math.atan2(d[1],d[0])*180/Math.PI+headTurn,flip=o.headFlip??-belly;
  const h=(s,fill,w=.11,x='')=>`<path d="${s}" fill="${fill}" stroke="${out}" stroke-width="${w*(o.stroke?o.stroke/.13:1)}" stroke-linejoin="round" ${x}/>`;
  const tp=(P,r)=>taper(curve(P,20),r);
  let q='';
  for(const[a,w]of[[[[-.5,.25],[-1.6,.95],[-2.9,.75]],.34],[[[-.6,.05],[-1.7,.35],[-3.1,-.1]],.36],[[[-.6,-.2],[-1.5,-.25],[-2.8,-.95]],.34],[[[-.5,-.35],[-1.1,-.85],[-2.0,-1.75]],.30],[[[-.2,-.5],[-.55,-1.15],[-1.1,-2.05]],.24]])q+=h(lock(a,w*mane),c.mane,.08);
  const horn=(x,y,k)=>h(tp([[x,y],[x-.55,y+.62*k],[x-1.35,y+.95*k],[x-2.25,y+.75*k]],t=>.15*(1-t)**.7+.012),c.claw,.09)+h(tp([[x-.62,y+.66*k],[x-.85,y+1.15*k],[x-1.35,y+1.45*k]],t=>.085*(1-t)+.012),c.claw,.08);
  q+=horn(-.10,.72,1.25);
  q+=h('M-.15 -.38C-.02 -.2 .5 -.05 1.5 .1L1.25 -.45C.8 -.55 .2 -.5 -.15 -.38Z',c.mouth,.06);
  q+=h(tp([[.1,-.42],[.75,-.30],[1.35,-.22],[1.95,-.42],[2.3,-.15]],t=>.12*(1-t*.85)),c.tongue,.05);
  const ja=`translate(-.2 -.38) rotate(${-10*jaw}) translate(.2 .38)`;
  q+=`<g transform="${ja}">`+h(lock([[.9,-.78],[.85,-1.3],[.35,-1.95]],.2),c.mane,.07)+h(lock([[.55,-.78],[.4,-1.25],[-.15,-1.75]],.18),c.mane,.07)+[.45,.75,1.05].map(x=>h(`M${x-.09} -.46L${x} -.22L${x+.09} -.45Z`,c.tooth,.04)).join('')+h('M1.18 -.45L1.34 -.08L1.42 -.48Z',c.tooth,.04)+h('M-.25 -.36C.1 -.47 .6 -.52 1.05 -.44C1.3 -.38 1.5 -.44 1.46 -.62C1.40 -.86 .9 -.90 .4 -.86C-.1 -.82 -.60 -.74 -.78 -.40Z',c.belly)+'</g>';
  q+=h('M-.95 .10C-.95 .70 -.45 1.00 .02 .84C.18 .78 .28 .60 .50 .50C.78 .38 1.05 .38 1.22 .52C1.42 .72 1.85 .70 1.96 .40C2.02 .18 1.88 .00 1.66 .00C1.3 -.01 .9 -.04 .5 -.12C.2 -.18 0 -.25 -.15 -.40C-.5 -.52 -.98 -.40 -.95 .10Z',c.fill);
  q+=[.55,.85,1.15].map(x=>h(`M${x-.08} -.08L${x} -.30L${x+.09} -.05Z`,c.tooth,.04)).join('')+h('M1.50 .01L1.62 -.40L1.76 .01Z',c.tooth,.04);
  q+=h('M.02 .84C-.25 .98 -.1 .55 .25 .50C.45 .47 .55 .46 .62 .44C.50 .62 .25 .80 .02 .84Z',c.light,.07); // brow
  q+=h('M-.12 .40C.05 .56 .28 .52 .42 .36C.25 .22 .02 .22 -.12 .40Z',c.eye,.07)+`<ellipse cx=".17" cy=".38" rx=".055" ry=".12" fill="${out}"/>`;
  q+=`<path d="M1.62 .42C1.72 .50 1.84 .42 1.78 .30" fill="none" stroke="${out}" stroke-width=".08"/><path d="M.7 .28C.9 .20 1.2 .22 1.4 .30M.55 .08C.9 .05 1.2 .10 1.5 .12M-.55 .3C-.6 .05 -.45 -.15 -.3 -.2M-.72 .25C-.78 0 -.65 -.2 -.5 -.28" fill="none" stroke="${out}" stroke-width=".06"/><path d="M-.6 .66C-.4 .82 -.2 .84 -.02 .76M1.3 .50C1.45 .60 1.65 .60 1.78 .52" fill="none" stroke="${c.light}" stroke-width=".08"/>`;
  q+=horn(-.28,.66,1)+h(lock([[-.35,.05],[-1.0,.05],[-1.75,.45]],.24),c.mane,.07)+h(lock([[-.35,-.1],[-.95,-.25],[-1.7,-.2]],.22),c.mane,.07);
  q+=h(tp([[1.72,.20],[2.3,.75],[2.1,1.5],[2.75,2.05]],t=>.085*(1-t)+.012),c.mane,.05)+h(tp([[1.55,.06],[2.25,-.15],[2.75,-.95],[3.4,-.85]],t=>.085*(1-t)+.012),c.mane,.05);
  const p0=P[0];g+=`<g transform="translate(${pt(p0)}) rotate(${f(ang)}) scale(${f(H)} ${f(H*-flip)}) translate(.55 -.05)">${q}</g>`;
  return g}
export const flame=(x,y,s,tone,k=1)=>{const L=(P,w,c)=>`<path d="${lock(P.map(p=>[x+p[0]*s*k,y-p[1]*s]),w*s)}" fill="${c}" stroke="${tone.line}" stroke-width="${f(s*.035)}"/>`;return L([[0,0],[-.25,.6],[.05,1.1],[-.1,1.7]],.26,tone.mane)+L([[.15,0],[.35,.45],[.2,.85],[.45,1.2]],.18,tone.mane)+L([[-.15,0],[-.45,.35],[-.35,.7],[-.6,1.0]],.16,tone.mane)+L([[0,0],[-.1,.45],[.05,.9]],.14,tone.light)};
export const GOLDEN={fill:'#dda036',light:'#ffdf8a',dark:'#b8741f',belly:'#ffe9b0',line:'#4a1206',mane:'#f2b53f',claw:'#fff2cf',mouth:'#5d0c0c',tongue:'#e2452b',tooth:'#fffaf0',eye:'#63e0c8'};
