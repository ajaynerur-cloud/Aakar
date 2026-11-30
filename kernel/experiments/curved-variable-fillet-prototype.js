require('/tmp/pkg2/kernel/test/_earcut.js')();require('/tmp/pkg2/kernel/dist/aakar-kernel.js');const AK=globalThis.AakarKernel,K=AK.kernel,T=AK._t,V=AK.V;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=(a)=>Math.hypot(...a),unit=(a)=>mul(a,1/len(a));
const R=20,H=30,h=K.cylinder(R,H);
const faces=T.evaluate(h,T.RES_EXACT).body.faces;
const top=faces.find(f=>f.surf.kind==='plane'&&Math.abs(f.surf.o[2]-H)<1e-9), side=faces.find(f=>f.surf.kind==='cylinder');
console.log(faces.map(f=>f.surf.kind+(f.rev?'r':'')).join(),top.rev,side.rev);
// signed distance outward (positive outside material)
const sd=(f)=>(p)=>(f.rev?-1:1)*f.surf.f(p), gd=(f)=>(p)=>{const g=f.surf.grad(p);return f.rev?mul(g,-1):g};
const fA=sd(top),gA=gd(top),fB=sd(side),gB=gd(side);
console.log('check',fA([0,0,H+1]),fA([0,0,H-1]),fB([R+1,0,5]),fB([R-1,0,5]),gA([0,0,H]),gB([R,0,5]));
// ---- rolling ball station
function station(C,Tg,r,sgn){ // sgn=+1 convex (centre inside material)
  let c=sub(C,mul(add(gA(C),gB(C)),sgn*r*0.5)); // initial guess
  for(let it=0;it<30;it++){
    const F=[fA(c)+sgn*r,fB(c)+sgn*r,dot(sub(c,C),Tg)];
    if(Math.max(...F.map(Math.abs))<1e-13)break;
    const J=[gA(c),gB(c),Tg]; // solve J dc = -F
    const det=dot(J[0],cross(J[1],J[2]));
    const rhs=F.map(x=>-x);
    const dc=add(add(mul(cross(J[1],J[2]),rhs[0]),mul(cross(J[2],J[0]),rhs[1])),mul(cross(J[0],J[1]),rhs[2])).map(x=>x/det);
    c=add(c,dc);
  }
  const n1=gA(c),n2=gB(c); // directions from centre to contact: along +grad for convex? contact = c + sgn*r*n
  const T1=add(c,mul(n1,sgn*r)),T2=add(c,mul(n2,sgn*r));
  return {c,T1,T2,u1:mul(n1,sgn),u2:mul(n2,sgn)};
}
const slerp=(u1,u2,t)=>{const w=Math.acos(Math.max(-1,Math.min(1,dot(u1,u2))));if(w<1e-9)return u1;return add(mul(u1,Math.sin((1-t)*w)/Math.sin(w)),mul(u2,Math.sin(t*w)/Math.sin(w)))};
let LI=0.4,ET=0.15,EPS=0;function buildTool(N,Q,rOf,sgn,delta){
  const secs=[];
  for(let i=0;i<N;i++){const th=2*Math.PI*i/N,C=[R*Math.cos(th),R*Math.sin(th),H],Tg=[-Math.sin(th),Math.cos(th),0],r=rOf(th);
    const st=station(C,Tg,r,sgn);st.T1=add(st.T1,mul(gA(st.T1),EPS*r));st.T2=add(st.T2,mul(gB(st.T2),EPS*r));const nA=gA(st.T1),nB=gB(st.T2),O=add(C,mul(add(nA,nB),delta*2));
    const arc=[];for(let q=1;q<Q;q++){const u=slerp(st.u1,st.u2,q/Q);arc.push(add(st.c,mul(u,r)))}
    // polygon: T1 , T1+d nA, O, T2+d nB, T2, arc (from T2 back to T1 exclusive)
    const p1=unit(sub(st.u2,mul(st.u1,dot(st.u1,st.u2)))),p2=unit(sub(st.u1,mul(st.u2,dot(st.u1,st.u2))));
    const L1=add(add(st.T1,mul(p1,-LI*r)),mul(nA,ET*r)),L2=add(add(st.T2,mul(p2,-LI*r)),mul(nB,ET*r));
    secs.push([st.T1,L1,O,L2,st.T2,...arc.slice().reverse()]);}
  const soup=[],faces=[];
  const mkPl=(a,b,c)=>{const n=unit(cross(sub(b,a),sub(c,a)));const x=unit(sub(b,a));return new AK.Face(new AK.Plane({o:a,x,y:cross(n,x),z:n}),false,[])};
  const M=secs[0].length;
  const tri=(a,b,c)=>{if(len(cross(sub(b,a),sub(c,a)))<1e-14)return;soup.push({pts:[a,b,c],tag:mkPl(a,b,c)})};
  for(let i=0;i<N;i++){const A=secs[i],B=secs[(i+1)%N];for(let j=0;j<M;j++){const j2=(j+1)%M;tri(A[j],B[j],B[j2]);tri(A[j],B[j2],A[j2]);}}
  // end caps not needed for closed ring? ring closed -> torus-like solid. orientation: check signed volume
  return soup;
}
const sv=(soup)=>{let v=0;soup.forEach(({pts:[p,q,r]})=>{v+=dot(p,cross(q,r))/6});return v};
const soup=buildTool(48,8,()=>3,1,0.3);console.log('tool vol',sv(soup));
const flip=(s)=>s.map(t=>({pts:[t.pts[0],t.pts[2],t.pts[1]],tag:t.tag}));
function toolNode(s){return new T.Node('prim',{prim:{body:new AK.Body(s.map(t=>t.tag)),inside:()=>{throw new Error('x')},tess:()=>s}})}
for(const [N,Q,rr] of [[48,8,()=>3],[96,12,()=>3],[96,12,(th)=>2+1.5*(1+Math.cos(th))/2*2]]){
const s=flip(soup.length&&buildTool(N,Q,rr,1,0.3));
try{const node=K.cut(h,toolNode(s));const v=K.volume(node),v0=K.volume(h);console.log(N,Q,'removed',(v0-v).toFixed(3),'valid',K.validate(node).ok,'faces',K.faceLoops(node).length)}catch(e){console.log(N,Q,'ERR',e.message.slice(0,120))}}
// reference constant: roundEdge
try{const ref=K.roundEdge(h,{kind:'circle',center:[0,0,H],axis:[0,0,1],radius:R,nA:[0,0,1],nB:[1,0,0]},'fillet',3);console.log('roundEdge removed',(K.volume(h)-K.volume(ref)).toFixed(3))}catch(e){console.log('ref ERR',e.message.slice(0,100))}
console.log('--- sweep variable');
for(const [N,Q] of [[72,8],[80,10],[90,10],[100,12],[120,12],[64,8],[128,10],[75,9]]){const s=flip(buildTool(N,Q,(th)=>2+3*(1+Math.cos(th))/2,1,0.3));
try{const node=K.cut(h,toolNode(s));console.log(N,Q,'removed',(K.volume(h)-K.volume(node)).toFixed(3),K.validate(node).ok,K.faceLoops(node).length)}catch(e){console.log(N,Q,'ERR',e.message.slice(0,90))}}
{const s=flip(buildTool(96,12,(th)=>2+3*(1+Math.cos(th))/2,1,0.3));try{K.cut(h,toolNode(s));K.volume(K.cut(h,toolNode(s)))}catch(e){console.log('FULL:',e.message)}}
console.log('--- vary amplitude');
for(const amp of [1e-6,1e-4,1e-3,1e-2,0.1,0.5]){const s=flip(buildTool(96,12,(th)=>3+amp*Math.cos(th),1,0.3));try{const node=K.cut(h,toolNode(s));console.log(amp,'OK',(K.volume(h)-K.volume(node)).toFixed(3))}catch(e){console.log(amp,'ERR',e.message.slice(0,60))}}

console.log('--- lead sweep');
for(const [a,b] of [[0.4,0.15],[0.8,0.3],[0.2,0.05],[1.5,0.5],[0.4,0.6],[0.05,0.01]]){LI=a;ET=b;const s=flip(buildTool(96,12,(th)=>3+0.5*Math.cos(th),1,0.3));try{const node=K.cut(h,toolNode(s));console.log(a,b,'OK',(K.volume(h)-K.volume(node)).toFixed(3))}catch(e){console.log(a,b,'ERR',e.message.slice(0,50))}}

console.log('--- eps sweep');
LI=0.4;ET=0.15;for(const e of [0,1e-4,1e-3,3e-3,1e-2,3e-2]){EPS=e;const s=flip(buildTool(96,12,(th)=>3+0.5*Math.cos(th),1,0.3));try{const node=K.cut(h,toolNode(s));console.log(e,'OK',(K.volume(h)-K.volume(node)).toFixed(3),K.validate(node).ok)}catch(er){console.log(e,'ERR',er.message.slice(0,50))}}
console.log('--- watertight');
for(const amp of [0,1e-6,0.5]){EPS=0;const s=flip(buildTool(96,12,(th)=>3+amp*Math.cos(th),1,0.3));const key=(p)=>p.map(x=>x.toFixed(9)).join(',');const em=new Map();let minA=1e9;
s.forEach(t=>{const k=t.pts.map(key);for(let i=0;i<3;i++){const kk=k[i]+'>'+k[(i+1)%3];em.set(kk,(em.get(kk)||0)+1)}minA=Math.min(minA,len(cross(sub(t.pts[1],t.pts[0]),sub(t.pts[2],t.pts[0])))/2)});
let bad=0;for(const [k,c] of em){const [x,y]=k.split('>');if(c!==1||em.get(y+'>'+x)!==1)bad++}console.log(amp,'tris',s.length,'unmatched',bad,'minArea',minA.toExponential(2),'vol',sv(s).toFixed(3))}
console.log('--- small');
for(const [N,Q] of [[12,2],[12,4],[16,4],[24,6],[8,2],[6,2]]){EPS=0;const s=flip(buildTool(N,Q,(th)=>3+0.5*Math.cos(th),1,0.3));try{const node=K.cut(h,toolNode(s));console.log(N,Q,'OK',(K.volume(h)-K.volume(node)).toFixed(3),K.validate(node).ok)}catch(er){console.log(N,Q,'ERR',er.message.slice(0,90))}}
console.log('--- N sweep');
{const ev=T.evaluate(h,T.RES_EXACT);const cyl=ev.soup.filter(t=>t.tag===side);console.log('h cylinder tris',cyl.length);}
for(const N of [32,36,40,44,48,52,56,60,64]){EPS=0;const s=flip(buildTool(N,8,(th)=>3+0.5*Math.cos(th),1,0.3));try{const node=K.cut(h,toolNode(s));console.log(N,'OK',(K.volume(h)-K.volume(node)).toFixed(3),K.validate(node).ok)}catch(er){console.log(N,'ERR',er.message.slice(0,60))}}
