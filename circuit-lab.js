/* Interactive circuit workbench: editable graph + DC solve through the SPICE MNA engine. */
(function(){
"use strict";
const $=s=>document.querySelector(s);
const canvas=()=>$("#circuitBoard");
const W=1000,H=600,grid=20;
let parts=[],wires=[],selected=null,pending=null,drag=null,raf=0,last=0,phase=0,solution=null,message="Circuit prêt";
let serial=0;
const specs={
 V:{label:"Alimentation DC",pins:2,defaults:{value:9},unit:"V"},
 R:{label:"Résistance",pins:2,defaults:{value:330},unit:"Ω"},
 D:{label:"Diode LED",pins:2,defaults:{value:0},unit:"",model:"LED"},
 G:{label:"Masse",pins:1,defaults:{value:0},unit:""}
};
function add(type,x,y){
 const p={id:++serial,type,x,y,angle:0,value:specs[type].defaults.value};
 parts.push(p);selected=p.id;message=specs[type].label+" ajouté";draw();inspect();solve();
}
function pin(p,i){
 const a=p.angle*Math.PI/180,dx=(i===0?-38:38),dy=0;
 return{x:p.x+dx*Math.cos(a)-dy*Math.sin(a),y:p.y+dx*Math.sin(a)+dy*Math.cos(a)};
}
function nearest(x,y,max=15){
 for(let i=parts.length-1;i>=0;i--){const p=parts[i];for(let k=0;k<specs[p.type].pins;k++){const q=pin(p,k);if(Math.hypot(q.x-x,q.y-y)<max)return{p,k,...q}}}return null;
}
function hitPart(x,y){for(let i=parts.length-1;i>=0;i--){const p=parts[i];if(Math.abs(x-p.x)<45&&Math.abs(y-p.y)<30)return p;}return null;}
function unionFind(){
 const parent=new Map(),find=x=>{if(!parent.has(x))parent.set(x,x);if(parent.get(x)!==x)parent.set(x,find(parent.get(x)));return parent.get(x)},join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(a,b)};
 const key=(id,k)=>id+":"+k;
 parts.forEach(p=>{for(let k=0;k<specs[p.type].pins;k++)find(key(p.id,k))});
 wires.forEach(w=>join(key(w.a.id,w.a.pin),key(w.b.id,w.b.pin)));
 const ground=parts.find(p=>p.type==="G");const g=ground?find(key(ground.id,0)):null;
 return{find,key,g};
}
function buildNetlist(){
 const uf=unionFind(),nodes=new Map();let n=0;
 const node=(p,k)=>{const root=uf.find(uf.key(p.id,k));if(root===uf.g)return"0";if(!nodes.has(root))nodes.set(root,"N"+(++n));return nodes.get(root)};
 const lines=["* Interactive Electronics Lab — generated circuit"];
 parts.forEach(p=>{
  if(p.type==="G")return;
  const a=node(p,0),b=node(p,1);
  if(p.type==="V")lines.push("V"+p.id+" "+a+" "+b+" "+p.value);
  if(p.type==="R")lines.push("R"+p.id+" "+a+" "+b+" "+p.value);
  if(p.type==="D")lines.push("D"+p.id+" "+a+" "+b+" LED");
 });
 if(parts.some(p=>p.type==="D"))lines.push(".model LED D(IS=1e-14 N=2)");
 lines.push(".op");return lines.join("\n");
}
function solve(){
 const status=$("#benchStatus"),out=$("#benchMeasurements");
 if(!status||!out)return;
 try{
  if(!parts.length)throw new Error("Ajoutez des composants pour commencer.");
  const netlist=buildNetlist(),res=window.ElectronicsSpice.solve(netlist);
  solution={res,netlist};status.textContent="POINT DE FONCTIONNEMENT CONVERGÉ";status.dataset.state="ok";
  out.innerHTML='<div><small>TENSIONS NODALES</small><b>'+Object.entries(res.nodes).filter(([n])=>n!=="GND").map(([n,v])=>n+" "+v.toFixed(3)+" V").join(" · ")+'</b></div><div><small>COURANTS DES COMPOSANTS</small><b>'+res.branches.map(b=>b.name+" "+(b.current*1000).toFixed(3)+" mA").join(" · ")+'</b></div>';
  message="Calcul DC convergé · "+res.components+" composants · "+res.iterations+" itérations";
 }catch(e){solution=null;status.textContent="CIRCUIT NON RÉSOLU";status.dataset.state="error";out.innerHTML='<div class="bench-error">'+String(e.message||e).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]))+'</div>';message="Vérifiez les connexions et la référence de masse";}
 $("#benchNetlist").textContent=buildNetlist();$("#benchMessage").textContent=message;draw();
}
function inspect(){
 const p=parts.find(x=>x.id===selected),box=$("#benchInspector");
 if(!box)return;
 if(!p){box.innerHTML='<p class="bench-muted">Sélectionnez un composant sur la plaque.</p>';return;}
 box.innerHTML='<div class="bench-selected"><span>'+p.type+p.id+'</span><b>'+specs[p.type].label+'</b></div>'+
 (p.type==="G"?'':'<label class="bench-field">Valeur <div><input id="partValue" type="number" min="'+(p.type==="V"?0.1:0.01)+'" step="'+(p.type==="V"?"0.1":"1")+'" value="'+p.value+'"><span>'+specs[p.type].unit+'</span></div></label>')+
 '<div class="bench-inspector-actions"><button id="rotatePart">Rotation 90°</button><button id="deletePart">Supprimer</button></div>';
 const input=$("#partValue");if(input)input.onchange=()=>{p.value=Math.max(.001,Number(input.value)||.001);solve();};
 $("#rotatePart").onclick=()=>{p.angle=(p.angle+90)%360;draw();};
 $("#deletePart").onclick=()=>{parts=parts.filter(x=>x.id!==p.id);wires=wires.filter(w=>w.a.id!==p.id&&w.b.id!==p.id);selected=null;pending=null;inspect();solve();};
}
function draw(){
 const c=canvas();if(!c)return;const ctx=c.getContext("2d");ctx.clearRect(0,0,W,H);
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#102334");bg.addColorStop(1,"#091521");ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle="rgba(135,180,198,.09)";ctx.lineWidth=1;
 for(let x=20;x<W;x+=grid){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
 for(let y=20;y<H;y+=grid){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
 // Breadboard rails and contact fields
 ctx.fillStyle="#122b3d";ctx.fillRect(24,28,W-48,38);ctx.fillRect(24,H-66,W-48,38);
 ctx.fillStyle="#e6a85c";ctx.font="11px monospace";ctx.fillText("+  VCC RAIL",38,52);ctx.fillStyle="#6caec2";ctx.fillText("−  GND RAIL",38,H-42);
 ctx.fillStyle="rgba(214,226,231,.22)";for(let x=160;x<W-40;x+=20){for(let y=95;y< H-95;y+=20){ctx.beginPath();ctx.arc(x,y,1.5,0,Math.PI*2);ctx.fill()}}
 wires.forEach(w=>{
  const a=pin(parts.find(p=>p.id===w.a.id),w.a.pin),b=pin(parts.find(p=>p.id===w.b.id),w.b.pin);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x+(b.x-a.x)*.5,a.y);ctx.lineTo(a.x+(b.x-a.x)*.5,b.y);ctx.lineTo(b.x,b.y);
  ctx.strokeStyle="#d5a45e";ctx.lineWidth=4;ctx.lineJoin="round";ctx.stroke();
  if(solution&&solution.res.branches.some(b=>Math.abs(b.current)>1e-7)){ctx.save();ctx.setLineDash([5,10]);ctx.lineDashOffset=-phase*24;ctx.strokeStyle="#55e4c4";ctx.lineWidth=2;ctx.stroke();ctx.restore()}
 });
 parts.forEach(p=>{
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle*Math.PI/180);
  const branch=solution?.res.branches.find(b=>b.name===(p.type==="V"?"V":p.type==="R"?"R":"D")+p.id);const ledOn=p.type==="D"&&branch&&branch.current>0.001;const hot=p.type==="R"&&branch&&branch.power>0.1;ctx.shadowColor=ledOn?"#ffd36c":hot?"#f29d55":p.id===selected?"#45e2c2":"transparent";ctx.shadowBlur=ledOn?26:hot?17:p.id===selected?20:0;
  ctx.fillStyle="#172f42";ctx.strokeStyle=p.id===selected?"#52e5c7":"#6c91a6";ctx.lineWidth=2;
  if(p.type==="R"){ctx.beginPath();ctx.roundRect(-25,-14,50,28,5);ctx.fill();ctx.stroke();ctx.strokeStyle="#dcae62";for(let x=-14;x<=14;x+=9){ctx.beginPath();ctx.moveTo(x,-11);ctx.lineTo(x,11);ctx.stroke()}}
  if(p.type==="V"){ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle="#f2bd70";ctx.font="bold 19px sans-serif";ctx.textAlign="center";ctx.fillText("＋",-29,5);ctx.fillText("−",29,5)}
  if(p.type==="D"){if(ledOn){ctx.beginPath();ctx.arc(0,0,25,0,Math.PI*2);ctx.fillStyle="rgba(255,205,92,.16)";ctx.fill()}ctx.beginPath();ctx.moveTo(-14,-12);ctx.lineTo(9,0);ctx.lineTo(-14,12);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(12,-14);ctx.lineTo(12,14);ctx.strokeStyle="#f3bd70";ctx.stroke();ctx.fillStyle="#f3bd70";ctx.font="10px monospace";ctx.textAlign="center";ctx.fillText("LED",0,29)}
  if(p.type==="G"){ctx.strokeStyle="#58d7bd";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(0,0);ctx.moveTo(-16,0);ctx.lineTo(16,0);ctx.moveTo(-10,7);ctx.lineTo(10,7);ctx.moveTo(-4,14);ctx.lineTo(4,14);ctx.stroke()}
  ctx.restore();
  for(let k=0;k<specs[p.type].pins;k++){const q=pin(p,k);ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.fillStyle=p.type==="G"?"#57d8bd":"#f0b967";ctx.fill();ctx.strokeStyle="#091521";ctx.lineWidth=2;ctx.stroke()}
  ctx.fillStyle="#c7d7df";ctx.font="11px monospace";ctx.textAlign="center";ctx.fillText(p.type+p.id,p.x,p.y+43);
  if(p.type!=="G"){ctx.fillStyle="#8ca8b9";ctx.font="10px monospace";ctx.fillText(p.value+(p.type==="V"?" V":p.type==="R"?" Ω":""),p.x,p.y+56)}
 });
 if(pending){const p=parts.find(x=>x.id===pending.id),q=p&&pin(p,pending.pin);if(q){ctx.beginPath();ctx.arc(q.x,q.y,13+Math.sin(phase*5)*2,0,Math.PI*2);ctx.strokeStyle="#f0b967";ctx.lineWidth=2;ctx.stroke()}}
}
function point(e){const r=canvas().getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}
function start(){
 if(raf)cancelAnimationFrame(raf);raf=0;last=0;
 const c=canvas();if(!c)return;
 c.onpointerdown=e=>{
  const q=point(e),terminal=nearest(q.x,q.y);
  if(terminal){if(!pending){pending={id:terminal.p.id,pin:terminal.k};message="Sélectionnez la seconde borne";}else if(pending.id!==terminal.p.id||pending.pin!==terminal.k){wires.push({a:{id:pending.id,pin:pending.pin},b:{id:terminal.p.id,pin:terminal.k}});pending=null;solve()}else pending=null;draw();$("#benchMessage").textContent=message;return}
  const p=hitPart(q.x,q.y);if(p){selected=p.id;drag={id:p.id,dx:q.x-p.x,dy:q.y-p.y};c.setPointerCapture(e.pointerId);inspect();draw()}else{selected=null;inspect();draw()}
 };
 c.onpointermove=e=>{if(!drag)return;const q=point(e),p=parts.find(x=>x.id===drag.id);if(p){p.x=Math.max(55,Math.min(W-55,Math.round((q.x-drag.dx)/grid)*grid));p.y=Math.max(85,Math.min(H-85,Math.round((q.y-drag.dy)/grid)*grid));draw()}};
 c.onpointerup=()=>{if(drag){drag=null;solve()}};
 $("#addSupply").onclick=()=>add("V",150,180);$("#addResistor").onclick=()=>add("R",350,180);$("#addLed").onclick=()=>add("D",560,180);$("#addGround").onclick=()=>add("G",760,380);
 $("#clearBench").onclick=()=>{parts=[];wires=[];selected=null;pending=null;solution=null;serial=0;inspect();solve()};
 $("#solveBench").onclick=solve;
 $("#removeWire").onclick=()=>{if(wires.length)wires.pop();pending=null;solve()};
 $("#presetBench").onclick=()=>{
  parts=[];wires=[];serial=0;
  const v={id:++serial,type:"V",x:150,y:200,angle:0,value:9},r={id:++serial,type:"R",x:390,y:160,angle:0,value:330},d={id:++serial,type:"D",x:650,y:160,angle:0,value:0},g={id:++serial,type:"G",x:190,y:390,angle:0,value:0};
  parts=[v,r,d,g];wires=[{a:{id:v.id,pin:0},b:{id:r.id,pin:0}},{a:{id:r.id,pin:1},b:{id:d.id,pin:0}},{a:{id:d.id,pin:1},b:{id:v.id,pin:1}},{a:{id:v.id,pin:1},b:{id:g.id,pin:0}}];
  selected=r.id;inspect();solve();
 };
 $("#benchNetlistToggle").onclick=()=>$("#benchNetlistWrap").classList.toggle("hidden");
 $("#benchNetlistCopy").onclick=()=>navigator.clipboard?.writeText($("#benchNetlist").textContent);
 $("#benchMessage").textContent=message;
 $("#presetBench").click();
 const tick=now=>{if(!last)last=now;phase+=(now-last)/1000;last=now;if(solution){draw()}raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick);
}
window.initCircuitWorkbench=start;
window.stopCircuitWorkbench=function(){if(raf)cancelAnimationFrame(raf);raf=0;};
})();