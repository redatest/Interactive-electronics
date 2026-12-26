/* Linear transient solver: backward-Euler MNA for R, C, L and DC V/I sources. */
(function(){
"use strict";
function value(s){
 const m=String(s).trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[tgkmunpf])?$/i);
 if(!m)throw Error("Valeur numérique invalide : "+s);
 const u=(m[2]||"").toLowerCase(),scale={t:1e12,g:1e9,meg:1e6,k:1e3,m:1e-3,u:1e-6,n:1e-9,p:1e-12,f:1e-15,"":1};
 return Number(m[1])*scale[u];
}
function parse(src){
 let step=null,stop=null;const elements=[];
 for(const raw of src.split(/\r?\n/)){
  const line=raw.trim();if(!line||line.startsWith("*"))continue;
  if(/^\.tran\s/i.test(line)){const t=line.split(/\s+/);step=value(t[1]);stop=value(t[2]);continue;}
  if(line.startsWith("."))continue;
  const t=line.split(/\s+/),type=t[0][0].toUpperCase();
  if(!["R","C","L","V","I"].includes(type))continue;
  if(t.length<4)throw Error("Syntaxe incomplète : "+line);
  const e={name:t[0],type,a:t[1],b:t[2],value:value(t[3])};
  if(e.value<=0&&type!=="I"&&type!=="V")throw Error(type+" doit être positif : "+e.name);
  elements.push(e);
 }
 if(!step||!stop||step<=0||stop<=0||stop/step>4000)throw Error("Ajoutez .tran pas durée (maximum 4000 pas).");
 if(!elements.some(e=>e.type==="V"||e.type==="I"))throw Error("Une source indépendante est nécessaire.");
 if(!elements.some(e=>e.type==="C"||e.type==="L"))throw Error("Ajoutez au moins un condensateur C ou une inductance L.");
 return{step,stop,elements};
}
function gaussian(A,b){
 const n=b.length,M=A.map((r,i)=>r.slice().concat(b[i]));
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
  if(Math.abs(M[p][c])<1e-20)throw Error("Matrice singulière : circuit flottant ou topologie non définie.");
  [M[c],M[p]]=[M[p],M[c]];const d=M[c][c];for(let j=c;j<=n;j++)M[c][j]/=d;
  for(let r=0;r<n;r++)if(r!==c){const q=M[r][c];for(let j=c;j<=n;j++)M[r][j]-=q*M[c][j];}
 }return M.map(r=>r[n]);
}
function solve(src){
 const {step,stop,elements}=parse(src),nodes=[...new Set(elements.flatMap(e=>[e.a,e.b]).filter(n=>!/^0$|^gnd$/i.test(n)))].sort();
 const ni=Object.fromEntries(nodes.map((n,i)=>[n,i])),vs=elements.filter(e=>e.type==="V"),ls=elements.filter(e=>e.type==="L");
 const size=nodes.length+vs.length+ls.length;if(!size)throw Error("Circuit vide.");
 const vIndex=Object.fromEntries(vs.map((e,i)=>[e.name,nodes.length+i]));
 const lIndex=Object.fromEntries(ls.map((e,i)=>[e.name,nodes.length+vs.length+i]));
 const ix=n=>/^0$|^gnd$/i.test(n)?-1:ni[n],count=Math.floor(stop/step),traces=Object.fromEntries(nodes.map(n=>[n,[]]));
 const branchTraces=Object.fromEntries(elements.map(e=>[e.name,[]]));
 let x=Array(size).fill(0);
 for(let k=0;k<=count;k++){
  const t=k*step;
  if(k===0){nodes.forEach(n=>traces[n].push({t,v:0}));elements.forEach(e=>branchTraces[e.name].push({t,v:0,current:0}));continue;}
  const A=Array.from({length:size},()=>Array(size).fill(0)),b=Array(size).fill(0);
  const stampG=(a,c,g)=>{const p=ix(a),q=ix(c);if(p>=0)A[p][p]+=g;if(q>=0)A[q][q]+=g;if(p>=0&&q>=0){A[p][q]-=g;A[q][p]-=g;}};
  const stampI=(a,c,i)=>{const p=ix(a),q=ix(c);if(p>=0)b[p]-=i;if(q>=0)b[q]+=i;};
  for(const e of elements){
   const p=ix(e.a),q=ix(e.b);
   if(e.type==="R")stampG(e.a,e.b,1/e.value);
   if(e.type==="I")stampI(e.a,e.b,e.value);
   if(e.type==="V"){const z=vIndex[e.name];if(p>=0){A[p][z]++;A[z][p]++;}if(q>=0){A[q][z]--;A[z][q]--;}b[z]+=e.value;}
   if(e.type==="C"){const g=e.value/step;stampG(e.a,e.b,g);const vp=p<0?0:x[p],vq=q<0?0:x[q];stampI(e.a,e.b,-g*(vp-vq));}
   if(e.type==="L"){const z=lIndex[e.name],g=e.value/step;if(p>=0){A[p][z]++;A[z][p]++;}if(q>=0){A[q][z]--;A[z][q]--;}A[z][z]-=g;b[z]-=g*x[z];}
  }
  x=gaussian(A,b);
  const voltage=n=>ix(n)<0?0:x[ix(n)];
  nodes.forEach(n=>traces[n].push({t,v:voltage(n)}));
  elements.forEach(e=>{let current=0;const v=voltage(e.a)-voltage(e.b);
   if(e.type==="R")current=v/e.value;else if(e.type==="C"){const prev=branchTraces[e.name].at(-1)?.v||0;current=e.value/step*(v-prev)}else if(e.type==="V")current=x[vIndex[e.name]];else if(e.type==="L")current=x[lIndex[e.name]];else current=e.value;
   branchTraces[e.name].push({t,v,current});
  });
 }
 return{step,stop,nodes,traces,branches:branchTraces,samples:count+1,method:"Backward Euler"};
}
window.ElectronicsTransient={solve,parse};
})();