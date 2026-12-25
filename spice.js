/* Educational SPICE-like DC operating-point solver.
 * Supported: R, independent V/I sources, D diodes, .model D(...), .op.
 * SI units internally. Not a complete SPICE implementation.
 */
(function(){
"use strict";
const VT=0.025852;
function valueOf(raw){
 const s=String(raw).trim().replace(/,$/,"");
 const m=s.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[tgkmunpf])?$/i);
 if(!m)throw new Error("Valeur invalide : "+raw);
 const n=Number(m[1]),u=(m[2]||"").toLowerCase();
 const scale={t:1e12,g:1e9,meg:1e6,k:1e3,m:1e-3,u:1e-6,n:1e-9,p:1e-12,f:1e-15,"":1}[u];
 return n*scale;
}
function parse(netlist){
 const elements=[],models={D:{is:1e-14,n:1}};
 for(const original of netlist.split(/\r?\n/)){
  const line=original.replace(/;.*/,"").trim();
  if(!line||line.startsWith("*"))continue;
  if(line.toLowerCase().startsWith(".model")){
   const m=line.match(/^\.model\s+(\S+)\s+D\s*\((.*)\)/i);
   if(!m)throw new Error("Modèle non pris en charge : "+line);
   const model={is:1e-14,n:1};
   for(const p of m[2].split(/[ ,]+/)){const kv=p.match(/^(IS|N)\s*=\s*(.+)$/i);if(kv)model[kv[1].toLowerCase()]=valueOf(kv[2]);}
   models[m[1].toUpperCase()]=model;continue;
  }
  if(line.startsWith(".")){if(!/^\.op$/i.test(line))throw new Error("Directive non prise en charge : "+line);continue;}
  const t=line.split(/\s+/),name=t[0],type=name[0].toUpperCase();
  if(!["R","V","I","D"].includes(type))throw new Error("Composant non pris en charge : "+name);
  if(t.length<4)throw new Error("Syntaxe incomplète : "+line);
  const e={name,n1:t[1],n2:t[2],type};
  if(type==="D"){e.model=(t[3]||"D").toUpperCase();}
  else {const raw=t.slice(3).filter(x=>!/^DC$/i.test(x))[0];if(!raw)throw new Error("Valeur manquante : "+name);e.value=valueOf(raw);if(type==="R"&&e.value<=0)throw new Error("La résistance doit être positive : "+name);}
  elements.push(e);
 }
 if(!elements.length)throw new Error("Aucun composant détecté.");
 return {elements,models};
}
function gaussian(A,b){
 const n=b.length,M=A.map((r,i)=>r.slice().concat(b[i]));
 for(let c=0;c<n;c++){
  let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
  if(Math.abs(M[p][c])<1e-18)throw new Error("Matrice singulière : vérifiez les références de masse et les nœuds flottants.");
  [M[c],M[p]]=[M[p],M[c]];
  const d=M[c][c];for(let j=c;j<=n;j++)M[c][j]/=d;
  for(let r=0;r<n;r++)if(r!==c){const q=M[r][c];if(q)for(let j=c;j<=n;j++)M[r][j]-=q*M[c][j];}
 }
 return M.map(r=>r[n]);
}
function solve(netlist){
 const {elements,models}=parse(netlist),nodes=[...new Set(elements.flatMap(e=>[e.n1,e.n2]).filter(n=>!/^0$|^gnd$/i.test(n)))].sort();
 const ni=Object.fromEntries(nodes.map((n,i)=>[n,i])),vs=elements.filter(e=>e.type==="V"),size=nodes.length+vs.length;
 if(!size)throw new Error("Circuit vide.");
 const vi=Object.fromEntries(vs.map((e,i)=>[e.name,nodes.length+i]));
 const nodeIndex=n=>/^0$|^gnd$/i.test(n)?-1:ni[n];
 let x=Array(size).fill(0),iterations=0;
 for(;iterations<100;iterations++){
  const A=Array.from({length:size},()=>Array(size).fill(0)),b=Array(size).fill(0);
  const stampG=(a,c,g)=>{const i=nodeIndex(a),j=nodeIndex(c);if(i>=0)A[i][i]+=g;if(j>=0)A[j][j]+=g;if(i>=0&&j>=0){A[i][j]-=g;A[j][i]-=g;}};
  const stampI=(a,c,i)=>{const p=nodeIndex(a),q=nodeIndex(c);if(p>=0)b[p]-=i;if(q>=0)b[q]+=i;};
  const voltage=n=>nodeIndex(n)<0?0:x[nodeIndex(n)];
  for(const e of elements){
   if(e.type==="R")stampG(e.n1,e.n2,1/e.value);
   if(e.type==="I")stampI(e.n1,e.n2,e.value);
   if(e.type==="V"){const k=vi[e.name],p=nodeIndex(e.n1),q=nodeIndex(e.n2);if(p>=0){A[p][k]+=1;A[k][p]+=1;}if(q>=0){A[q][k]-=1;A[k][q]-=1;}b[k]+=e.value;}
   if(e.type==="D"){
    const model=models[e.model],vd=voltage(e.n1)-voltage(e.n2),arg=Math.max(-40,Math.min(40,vd/(model.n*VT)));
    const ev=Math.exp(arg),id=model.is*(ev-1),g=Math.max(1e-12,model.is*ev/(model.n*VT));
    stampG(e.n1,e.n2,g);stampI(e.n1,e.n2,id-g*vd);
   }
  }
  const raw=gaussian(A,b);let alpha=1,delta=0;
  for(let i=0;i<nodes.length;i++)delta=Math.max(delta,Math.abs(raw[i]-x[i]));
  if(delta>0.5)alpha=0.5/delta;
  const next=x.map((v,i)=>v+alpha*(raw[i]-v));let err=0;
  for(let i=0;i<size;i++)err=Math.max(err,Math.abs(next[i]-x[i]));
  x=next;if(err<1e-9)break;
 }
 if(iterations===100)throw new Error("La convergence Newton-Raphson n'a pas été atteinte. Vérifiez le circuit ou simplifiez le point de fonctionnement.");
 const voltage=n=>nodeIndex(n)<0?0:x[nodeIndex(n)];
 const voltages=Object.fromEntries([["0",0],["GND",0],...nodes.map(n=>[n,x[ni[n]]])]);
 const branches=elements.map(e=>{
  const v=voltage(e.n1)-voltage(e.n2),model=e.type==="D"?models[e.model]:null;
  const current=e.type==="R"?v/e.value:e.type==="V"?x[vi[e.name]]:e.type==="I"?e.value:model.is*(Math.exp(Math.max(-40,Math.min(40,v/(model.n*VT))))-1);
  return {name:e.name,type:e.type,voltage:v,current,power:v*current};
 });
 return {nodes:voltages,branches,iterations:iterations+1,converged:true,components:elements.length};
}
window.ElectronicsSpice={solve,parse,valueOf};
})();