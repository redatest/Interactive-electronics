const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={view:"overview",kind:"bjt",experiment:"switch",values:{vcc:12,rb:4.7,rbase:4700,rc:330,beta:120,vin:1.2,frequency:1000,duty:50,load:1000,cap:10,gate:5},scopeMode:"time"};
const labs={
 bjt:{title:"Transistor BJT",sub:"Étude des régimes de fonctionnement et de la polarisation d'un transistor bipolaire.",tabs:[["switch","Interrupteur"],["bias","Polarisation"],["amplifier","Émetteur commun"],["curves","Caractéristiques"],["follower","Suiveur"],["inductive","Charge inductive"]]},
 mosfet:{title:"MOSFET",sub:"Commande en tension, formation du canal et pertes de commutation.",tabs:[["switch","Commutation"],["regions","Régions"],["curves","Caractéristiques"],["pwm","Commande PWM"],["thermal","Thermique"]]},
 power:{title:"Électronique de puissance",sub:"Conversion d'énergie, commande PWM et analyse des convertisseurs.",tabs:[["hbridge","Pont en H"],["buck","Convertisseur Buck"],["boost","Convertisseur Boost"],["flyback","Flyback"]]},
 signals:{title:"Signaux & filtres",sub:"Génération de signaux et étude des réponses temporelles et fréquentielles.",tabs:[["generator","Générateur"],["rc","Filtre RC passe-bas"],["rlc","Circuit RLC"],["fourier","Analyse fréquentielle"]]},
 passives:{title:"Composants passifs",sub:"Comprendre les composants fondamentaux et leurs réponses transitoires.",tabs:[["divider","Diviseur chargé"],["rc","Charge RC"],["rl","Circuit RL"],["resonance","Résonance RLC"]]}
};
const defaults={vcc:12,rb:4.7,rbase:4700,rc:330,beta:120,vin:1.2,frequency:1000,duty:50,load:1000,cap:10,gate:5};
const controls={
 bjt:[["vcc","Alimentation VCC","V",3,24,.5],["rbase","Résistance de base RB","Ω",1000,100000,100],["rc","Résistance collecteur RC","Ω",100,2200,10],["beta","Gain en courant β","",20,300,5],["vin","Tension de commande","V",0,5,.05]],
 mosfet:[["vcc","Alimentation VDD","V",5,48,1],["gate","Tension grille VGS","V",0,12,.1],["load","Charge RD","Ω",10,1000,10],["frequency","Fréquence PWM","Hz",100,20000,100]],
 power:[["vcc","Tension d'entrée VIN","V",5,48,1],["duty","Rapport cyclique D","%",5,95,1],["frequency","Fréquence PWM","Hz",1000,50000,500],["load","Résistance de charge","Ω",5,200,1]],
 signals:[["vcc","Amplitude du signal","V",.2,10,.1],["frequency","Fréquence","Hz",10,10000,10],["cap","Capacité C","µF",.1,100, .1],["load","Résistance R","kΩ",.1,100,.1]],
 passives:[["vcc","Tension d'entrée","V",1,24,.5],["rb","Résistance R1","kΩ",.1,100,.1],["rc","Résistance R2","kΩ",.1,100,.1],["load","Charge RL","kΩ",.1,100,.1],["cap","Capacité C","µF",.1,100,.1]]
};
const fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):"—";
let scopeRAF=0,scopeLast=0,scopeTime=0,scopeRunning=true,activeProbe="";
function calculate(){return window.ElectronicsPhysics.solve(state.kind,state.experiment,state.values)}
function setView(view){
 if(state.view==="bench"&&view!=="bench")window.stopCircuitWorkbench?.();
 if(!labs[view]&&scopeRAF){cancelAnimationFrame(scopeRAF);scopeRAF=0;}
 state.view=view;$$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
 $("#overviewView").classList.toggle("hidden",view!=="overview");$("#labView").classList.toggle("hidden",!labs[view]);$("#genericView").classList.toggle("hidden",view==="overview"||!!labs[view]);
 $("#crumbCurrent").textContent=view==="overview"?"Vue générale":(labs[view]?.title||viewName(view));
 if(labs[view]){state.kind=view;state.experiment=labs[view].tabs[0][0];$("#labTitle").innerHTML=labs[view].title.replace(/(BJT|MOSFET|puissance|filtres|passifs)/i,"<em>$1</em>");$("#labSubtitle").textContent=labs[view].sub;renderLab()}
 else if(view!=="overview")renderGeneric(view);
 $("#sidebar").classList.remove("open");window.scrollTo({top:0,behavior:"smooth"});
}
function viewName(v){return ({instruments:"Instruments de mesure",troubleshoot:"Diagnostic de pannes",guided:"Parcours guidés",challenges:"Défis techniques",pcb:"Atelier PCB",spice:"Simulateur SPICE",bench:"Établi libre"})[v]||v}
function renderLab(){
 const l=labs[state.kind];$("#experimentTabs").innerHTML=l.tabs.map(([id,name])=>'<button class="experiment-tab '+(state.experiment===id?"active":"")+'" data-exp="'+id+'">'+name+'</button>').join("");
 $("#experimentTabs").querySelectorAll("button").forEach(b=>b.onclick=()=>{state.experiment=b.dataset.exp;renderLab()});
 const fields=controls[state.kind];$("#controlFields").innerHTML=fields.map(([id,label,unit,min,max,step])=>'<div class="control-group"><div class="control-head"><label for="c-'+id+'">'+label+'</label><output id="o-'+id+'">'+fmt(state.values[id],id==="frequency"?0:2)+' '+unit+'</output></div><input id="c-'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+state.values[id]+'"><div class="range-limits"><span>'+min+' '+unit+'</span><span>'+max+' '+unit+'</span></div></div>').join("");
 fields.forEach(([id,label,unit])=>$("#c-"+id).oninput=e=>{state.values[id]=+e.target.value;$("#o-"+id).textContent=fmt(state.values[id],id==="frequency"?0:2)+" "+unit;updateSimulation()});
 $("#defaultsBtn").onclick=()=>{Object.assign(state.values,defaults);renderLab();toast("Paramètres réinitialisés")};
 $("#resetBtn").onclick=()=>{Object.assign(state.values,defaults);renderLab();toast("Expérience réinitialisée")};
 $("#scopeMode").onchange=e=>{state.scopeMode=e.target.value;drawScope()};
 $("#taskTitle").textContent=state.kind==="bjt"?"Identifier le régime de fonctionnement":state.kind==="mosfet"?"Observer le canal MOSFET":state.kind==="power"?"Analyser le transfert d'énergie":"Étudier la réponse du circuit";
 $("#taskText").textContent=state.kind==="bjt"?"Faites varier le courant de base et observez la transition entre blocage, régime actif et saturation.":state.kind==="mosfet"?"Augmentez progressivement VGS et repérez la tension de seuil puis la région ohmique.":"Modifiez le rapport cyclique ou les paramètres du circuit et observez l'évolution de la sortie.";
 $("#circuitCaption").textContent=state.kind==="bjt"?"Montage transistor bipolaire · NPN":state.kind==="mosfet"?"Montage de commande · NMOS":state.kind==="power"?(state.experiment==="hbridge"?"Pont en H · commande bidirectionnelle":state.experiment.toUpperCase()+" · convertisseur DC-DC"):state.kind==="signals"?"Filtre analogique · réponse fréquentielle":"Réseau résistif · diviseur chargé";
 $("#circuitRef").textContent="REF. "+state.kind.toUpperCase()+"-"+state.experiment.toUpperCase();
 drawCircuit();wireBoardView();renderCharacteristics();updateSimulation();wireProbeControls();startScopeAnimation();
}
let boardView="pcb";
function drawSchematic(){
 const s=$("#circuitSvg");const keep=boardView;boardView="schematic";
 const oldTitle=$("#circuitTitle");if(oldTitle)oldTitle.textContent="Schéma électrique · norme IEC";
 const common='<defs><marker id="arr" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="#35e0bd"/></marker></defs>';
 const wire='stroke="#91a8b8" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"',comp='stroke="#62c7e8" stroke-width="2.2" fill="#12283a" stroke-linejoin="round"';let body='';
 if(state.kind==="bjt")body='<g '+wire+'><path d="M120 55V90H290M120 55H470V110M120 255H290V210M120 90V115M120 165V255M290 90V120M290 210V255H470V110"/></g><g '+comp+'><path d="M270 145H310V185H270Z M290 145L340 105M290 185L340 225 M108 115H132V165H108Z M458 145H482V205H458Z"/></g><g fill="#9eb3c2" font-size="12" font-family="monospace"><text x="95" y="42">VCC</text><text x="85" y="105">RB</text><text x="486" y="166">RC</text><text x="240" y="166">Q1 · NPN</text><text x="80" y="300">VIN</text><text x="455" y="285">GND</text></g>';
 else if(state.kind==="mosfet")body='<g '+wire+'><path d="M120 55V100H470V115M120 255H470V210M120 55V115M120 210V255"/></g><g '+comp+'><path d="M270 115V210M300 115V210M300 160H350M350 160V115M350 160V210"/></g><g fill="#9eb3c2" font-size="12" font-family="monospace"><text x="95" y="42">VDD</text><text x="230" y="148">G</text><text x="360" y="110">D</text><text x="360" y="222">S</text><text x="280" y="235">Q1 · NMOS</text><text x="455" y="285">GND</text></g>';
 else if(state.kind==="power")body='<g '+wire+'><path d="M100 65H600V260H100Z"/></g><g '+comp+'><path d="M270 95L300 130L270 165Z M420 95L390 130L420 165Z M340 180L370 210L340 240Z"/></g><g fill="#9eb3c2" font-size="12" font-family="monospace"><text x="75" y="45">VIN</text><text x="335" y="112">SW</text><text x="615" y="165">VOUT</text></g>';
 else body='<g '+wire+'><path d="M100 70H570V255H100Z"/></g><g '+comp+'><path d="M275 70V105L260 115L290 130L260 145L290 160L260 175L275 185V255 M430 70V110M415 110H445M415 120H445M430 120V255"/></g><g fill="#9eb3c2" font-size="12" font-family="monospace"><text x="75" y="48">VIN</text><text x="300" y="120">R1</text><text x="450" y="105">C</text><text x="585" y="165">VOUT</text></g>';
 s.innerHTML=common+body;boardView=keep;
}
function drawCircuit(){
 if(boardView==="schematic"){drawSchematic();return}
 const s=$("#circuitSvg");if(!s)return;
 const r=calculate(),v=state.values;
 const current=Math.abs(state.kind==="bjt"?(r.vals.ic||0):state.kind==="mosfet"?(r.vals.id||0):state.kind==="power"?(r.vals.i||0):(r.vals.i||0));
 const active=current>0.00001,hot=Math.min(1,current*12),voltage=state.kind==="bjt"?(r.vals.vc||0):state.kind==="mosfet"?(r.vals.vds||0):state.kind==="power"?(r.vals.vo||0):(r.vals.vo||0);
 const board=state.kind==="bjt"?"BJT · ÉTAGE DE COMMANDE":state.kind==="mosfet"?"MOSFET · INTERRUPTEUR":state.kind==="power"?"POWER · "+state.experiment.toUpperCase():"ANALOG · "+state.experiment.toUpperCase();
 $("#pcbBoardName").textContent="PCB · "+board;$("#pcbBoardStatus").textContent=active?"Pistes actives · "+fmt(current*1000,1)+" mA":"Circuit au repos";
 $("#circuitTitle").textContent="Carte électronique · vue composants";
 const resistor=(x,y,ref,val,rot=0)=>'<g transform="translate('+x+' '+y+') rotate('+rot+')"><rect x="-28" y="-8" width="56" height="16" rx="6" fill="#c8a477" stroke="#f2d7a6" stroke-width="1.4"/><path d="M-15 -7V7M-5 -7V7M5 -7V7M15 -7V7" stroke="#81512d" stroke-width="3"/><path d="M-28 0H-43M28 0H43" stroke="#d9c28c" stroke-width="3"/><text x="0" y="-15" text-anchor="middle" class="silk">'+ref+" · "+val+'</text></g>';
 const cap=(x,y,ref,val)=>'<g transform="translate('+x+' '+y+')"><ellipse cy="9" rx="17" ry="7" fill="#061c1b"/><rect x="-16" y="-17" width="32" height="26" rx="5" fill="url(#capBody)" stroke="#a9c4c0"/><ellipse cy="-17" rx="16" ry="5" fill="#b8c9c4" stroke="#e5ece6"/><path d="M-7 -20V-14" stroke="#f4f1db" stroke-width="3"/><path d="M-3 9V24M7 9V24" stroke="#d7c28e" stroke-width="2"/><text x="0" y="-27" text-anchor="middle" class="silk">'+ref+" · "+val+'</text></g>';
 const transistor=(x,y,ref,label,kind)=>'<g transform="translate('+x+' '+y+')"><ellipse cy="22" rx="25" ry="7" fill="#061715"/><path d="M-18 4Q-20 -13 -10 -18H10Q20 -13 18 4V18H-18Z" fill="url(#transBody)" stroke="#b5c4c0"/><path d="M0 -17V-5" stroke="#cbd5d1" stroke-width="2"/><path d="M-8 17V31M0 17V31M8 17V31" stroke="#d6c18a" stroke-width="2.5"/><text x="0" y="-26" text-anchor="middle" class="silk">'+ref+" · "+label+'</text><text x="0" y="45" text-anchor="middle" class="silk-mini">'+kind+'</text></g>';
 const pad=(x,y,label)=>'<g><circle cx="'+x+'" cy="'+y+'" r="7" fill="#d7b86e" stroke="#f6df9a" stroke-width="1.2"/><circle cx="'+x+'" cy="'+y+'" r="3" fill="#172a24"/><text x="'+x+'" y="'+(y+19)+'" text-anchor="middle" class="silk-mini">'+label+'</text></g>';
 const diode=(x,y,ref,label)=>'<g transform="translate('+x+' '+y+')"><path d="M-34 0H-12M12 0H34" stroke="#d8c18a" stroke-width="3"/><path d="M-12 -14L12 0L-12 14Z" fill="#d4d9d0" stroke="#f5f0d9" stroke-width="1.5"/><path d="M12 -15V15" stroke="#f5d68a" stroke-width="3"/><text x="0" y="-22" text-anchor="middle" class="silk">'+ref+' · '+label+'</text></g>';
 const inductor=(x,y,ref,label)=>'<g transform="translate('+x+' '+y+')"><path d="M-46 0H-28M28 0H46" stroke="#d8c18a" stroke-width="3"/><path d="M-28 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0" fill="none" stroke="#e4b66d" stroke-width="5"/><text x="0" y="-19" text-anchor="middle" class="silk">'+ref+' · '+label+'</text></g>';
 const transformer=(x,y,ref,label)=>'<g transform="translate('+x+' '+y+')"><path d="M-58 0H-35M35 0H58" stroke="#d8c18a" stroke-width="3"/><path d="M-35 -25q-22 0 -22 12t22 12q-22 0 -22 12t22 12M35 -25q22 0 22 12t-22 12q22 0 22 12t-22 12" fill="none" stroke="#e6b86e" stroke-width="5"/><path d="M-5 -31V31M5 -31V31" stroke="#d4d9d0" stroke-width="3"/><text x="0" y="-40" text-anchor="middle" class="silk">'+ref+' · '+label+'</text></g>';
 let tracks="",parts="",labels="";
 const track=(d,on=true)=>'<path d="'+d+'" class="pcb-track '+(on&&active?"track-live":"")+'" />';
 if(state.kind==="bjt"){
  tracks=track("M86 150H165V100H260V132",true)+track("M260 188V230H490V190",true)+track("M86 190H165V230H260",true)+track("M260 160H390V105H490",true);
  parts=resistor(200,100,"R1",fmt(v.rbase,0)+" Ω")+resistor(450,105,"RC",fmt(v.rc,0)+" Ω")+transistor(280,160,"Q1","BC547","NPN · TO-92");
  labels='<text x="85" y="125" class="silk">J1 · VCC '+fmt(v.vcc,1)+' V</text><text x="480" y="75" class="silk">J2 · SORTIE</text><text x="90" y="255" class="silk">J3 · VIN '+fmt(v.vin,2)+' V</text>';
  labels+=pad(86,150,"VCC")+pad(86,190,"GND")+pad(490,190,"OUT");
 }else if(state.kind==="mosfet"){
  tracks=track("M86 150H190V100H300V135",true)+track("M300 185V230H490V190",true)+track("M86 190H190V230H300",true)+track("M300 160H410V105H490",true);
  parts=resistor(205,100,"RG","100 Ω")+transistor(300,160,"Q1","IRLZ44N","N-MOS · TO-220");
  labels='<text x="85" y="125" class="silk">J1 · VDD '+fmt(v.vcc,1)+' V</text><text x="480" y="75" class="silk">J2 · DRAIN</text><text x="85" y="255" class="silk">J3 · GATE '+fmt(v.gate,1)+' V</text>'+pad(86,150,"VDD")+pad(86,190,"GND")+pad(490,190,"D");
 }else if(state.kind==="power"){
  const labelPower=state.experiment.toUpperCase();
  if(state.experiment==="hbridge"){
   tracks=track("M90 105H185V72H255",true)+track("M90 215H185V248H255",true)+track("M445 72H535V105H610",true)+track("M445 248H535V215H610",true)+track("M255 72V120H445V72",true)+track("M255 248V200H445V248",true)+track("M350 120V145M350 175V200",true);
   parts=transistor(255,72,"Q1","IRLZ44N","HIGH SIDE · A")+transistor(445,72,"Q2","IRLZ44N","HIGH SIDE · B")+transistor(255,248,"Q3","IRLZ44N","LOW SIDE · A")+transistor(445,248,"Q4","IRLZ44N","LOW SIDE · B")+resistor(350,160,"M1 · CHARGE",fmt(v.load,0)+" Ω");
   labels='<text x="76" y="88" class="silk">J1 · +VIN '+fmt(v.vcc,1)+' V</text><text x="76" y="238" class="silk">J2 · GND</text><text x="350" y="132" text-anchor="middle" class="silk">SORTIE A / B · '+fmt(voltage,2)+' V</text><text x="350" y="286" text-anchor="middle" class="silk">COMMANDE PWM · '+fmt(v.duty,0)+' % · DEAD-TIME À PRÉVOIR</text>'+pad(90,105,"VIN")+pad(90,215,"GND")+pad(610,105,"OUT A")+pad(610,215,"OUT B");
  }else if(state.experiment==="buck"){
   tracks=track("M85 115H160V80H245",true)+track("M285 115H350V80H425",true)+track("M465 80H570V115H610",true)+track("M350 80V150H420V205H570V215H610",true)+track("M85 215H180V250H350V205",true)+track("M350 150V205",true);
   parts=transistor(265,115,"Q1","IRLZ44N","MOSFET · COMMUTATION")+resistor(375,80,"L1 · INDUCTANCE","10 mH")+cap(500,205,"C1",fmt(v.cap,1)+" µF")+resistor(570,160,"RL",fmt(v.load,0)+" Ω")+diode(350,205,"D1","ROUE LIBRE");
   labels='<text x="75" y="91" class="silk">J1 · VIN '+fmt(v.vcc,1)+' V</text><text x="565" y="91" class="silk">J2 · VOUT '+fmt(voltage,2)+' V</text><text x="82" y="240" class="silk">PWM · '+fmt(v.duty,0)+' %</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(610,115,"OUT");
  }else if(state.experiment==="boost"){
   tracks=track("M85 115H180V80H260V115",true)+track("M180 80H390V115H480",true)+track("M300 115V205H410V245H560V215H610",true)+track("M85 215H180V245H300V205",true)+track("M480 115V160H560V115H610",true);
   parts=resistor(220,80,"L1","10 mH")+transistor(300,160,"Q1","IRLZ44N","SWITCH")+diode(435,115,"D1","BOOST")+cap(520,205,"C1",fmt(v.cap,1)+" µF")+resistor(570,160,"RL",fmt(v.load,0)+" Ω");
   labels='<text x="75" y="91" class="silk">J1 · VIN '+fmt(v.vcc,1)+' V</text><text x="565" y="91" class="silk">J2 · VOUT '+fmt(voltage,2)+' V</text><text x="75" y="240" class="silk">PWM · '+fmt(v.duty,0)+' %</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(610,115,"OUT");
  }else{
   tracks=track("M85 115H180V80H250V115",true)+track("M285 115H340V80H410V115",true)+track("M450 115H535V160H610",true)+track("M340 80V205H420V245H560V215H610",true)+track("M85 215H180V245H340V205",true);
   parts=transformer(265,115,"T1","Np:Ns = 2:1")+transistor(340,205,"Q1","MOSFET","PRIMARY SWITCH")+diode(470,115,"D1","FAST")+cap(550,205,"C1",fmt(v.cap,1)+" µF")+resistor(570,160,"RL",fmt(v.load,0)+" Ω");
   labels='<text x="75" y="91" class="silk">J1 · VIN '+fmt(v.vcc,1)+' V</text><text x="570" y="91" class="silk">J2 · VOUT '+fmt(voltage,2)+' V</text><text x="75" y="240" class="silk">PWM · '+fmt(v.duty,0)+' %</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(610,160,"OUT");
  }
  $("#pcbBoardName").textContent="PCB · "+labelPower+" · "+(state.experiment==="hbridge"?"PONT MOSFET":state.experiment==="buck"?"ABAISSEUR DC/DC":state.experiment==="boost"?"ÉLÉVATEUR DC/DC":"ISOLATION FLYBACK");
 }else{
  if(state.experiment==="divider"){
   tracks=track("M85 105H190V80H290",true)+track("M290 80V160H430V105H550",true)+track("M290 160V235H430V215H550",true)+track("M85 215H190V235H290",true);
   parts=resistor(240,80,"R1",fmt(v.rb,2)+" kΩ")+resistor(430,105,"R2",fmt(v.rc,2)+" kΩ")+resistor(430,215,"RL",fmt(v.load,2)+" kΩ");
   labels='<text x="75" y="85" class="silk">J1 · VIN '+fmt(v.vcc,1)+' V</text><text x="540" y="85" class="silk">J2 · VOUT '+fmt(voltage,2)+' V</text><text x="440" y="260" class="silk">CHARGE RL</text>'+pad(85,105,"VIN")+pad(85,215,"GND")+pad(550,160,"OUT");
  }else if(state.experiment==="rc"){
   tracks=track("M85 115H190V80H285V115H390V80H520",true)+track("M390 80V215H520V215H590",true)+track("M85 215H190V250H390V215",true);
   parts=resistor(240,80,"R1",fmt(v.rb,2)+" kΩ")+cap(390,160,"C1",fmt(v.cap,1)+" µF")+resistor(520,80,"RCH",fmt(v.load,2)+" kΩ");
   labels='<text x="75" y="92" class="silk">J1 · ÉCHELON '+fmt(v.vcc,1)+' V</text><text x="515" y="60" class="silk">J2 · VC '+fmt(voltage,2)+' V</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(590,215,"OUT");
  }else if(state.experiment==="rl"){
   tracks=track("M85 115H190V80H285V115H420V80H550",true)+track("M85 215H190V250H420V215H550",true);
   parts=resistor(240,80,"R1",fmt(v.rb,2)+" kΩ")+inductor(420,160,"L1","10 mH")+resistor(550,160,"R2",fmt(v.rc,2)+" kΩ");
   labels='<text x="75" y="92" class="silk">J1 · VIN '+fmt(v.vcc,1)+' V</text><text x="535" y="60" class="silk">J2 · VL '+fmt(voltage,2)+' V</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(550,215,"OUT");
  }else{
   tracks=track("M85 115H170V80H250V115H340V80H470V115H570",true)+track("M85 215H170V250H340V215H470V250H570V215",true)+track("M340 80V115M470 115V215",true);
   parts=resistor(210,80,"R1",fmt(v.rb,2)+" kΩ")+inductor(340,160,"L1","10 mH")+cap(470,160,"C1",fmt(v.cap,1)+" µF")+resistor(570,160,"R2",fmt(v.rc,2)+" kΩ");
   labels='<text x="75" y="92" class="silk">J1 · SOURCE '+fmt(v.vcc,1)+' V</text><text x="560" y="92" class="silk">J2 · RÉSONANCE '+fmt(voltage,2)+' V</text>'+pad(85,115,"VIN")+pad(85,215,"GND")+pad(570,215,"OUT");
  }
  $("#pcbBoardName").textContent="PCB · "+(state.experiment==="divider"?"DIVISEUR CHARGÉ":state.experiment==="rc"?"FILTRE / CHARGE RC":state.experiment==="rl"?"RÉSEAU RL":"RÉSONATEUR RLC");
 }else{
  tracks=track("M75 150H180V100H270V140",true)+track("M310 160H420V100H510",true)+track("M270 185V230H510V190",true)+track("M75 190H180V230H270",true);
  parts=resistor(220,100,"R1",fmt(v.rb,2)+" kΩ")+cap(440,160,"C1",fmt(v.cap,1)+" µF");
  labels='<text x="75" y="125" class="silk">J1 · SOURCE '+fmt(v.vcc,1)+' V</text><text x="500" y="75" class="silk">J2 · OUT '+fmt(voltage,2)+' V</text>'+pad(75,150,"VIN")+pad(75,190,"GND")+pad(510,190,"OUT");
 }
 const route='<defs><linearGradient id="boardMat" x2="0" y2="1"><stop stop-color="#287866"/><stop offset="1" stop-color="#10473f"/></linearGradient><linearGradient id="capBody" x2="1"><stop stop-color="#102a36"/><stop offset=".5" stop-color="#4e7180"/><stop offset="1" stop-color="#102a36"/></linearGradient><linearGradient id="transBody" x2="1"><stop stop-color="#101b1e"/><stop offset=".5" stop-color="#35464a"/><stop offset="1" stop-color="#101b1e"/></linearGradient><pattern id="pcbGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#c2d8b0" stroke-opacity=".07"/></pattern><filter id="boardShadow" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="8"/></filter></defs>';
 const liveDots=active?'<circle r="3.5" fill="#e4ff9b"><animateMotion dur="'+Math.max(.65,2.5/(1+current*10)).toFixed(2)+'s" repeatCount="indefinite" path="'+(state.kind==="bjt"?"M86 150H165V100H260V132":state.kind==="mosfet"?"M86 150H190V100H300V135": "M75 150H170V100H270V140")+'"/></circle>':"";
 s.innerHTML=route+'<rect x="48" y="38" width="604" height="270" rx="18" fill="#000" opacity=".42" filter="url(#boardShadow)"/><rect x="45" y="30" width="610" height="270" rx="16" fill="url(#boardMat)" stroke="#d3b56d" stroke-width="3"/><rect x="54" y="39" width="592" height="252" rx="10" fill="url(#pcbGrid)" stroke="#a5c4a0" stroke-opacity=".35"/><path d="M68 55H632V275H68Z" fill="none" stroke="#d5c58a" stroke-opacity=".55" stroke-dasharray="3 4"/>'+[["65","50"],["635","50"],["65","280"],["635","280"]].map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="8" fill="#0a2a25" stroke="#e2c77e" stroke-width="3"/>').join("")+tracks+parts+labels+liveDots+'<g class="pcb-silk-brand"><text x="350" y="286" text-anchor="middle">INTERACTIVE ELECTRONICS · '+state.kind.toUpperCase()+' BOARD</text></g>';
}
function wireBoardView(){
 document.querySelectorAll("[data-board-view]").forEach(b=>b.onclick=()=>{boardView=b.dataset.boardView;document.querySelectorAll("[data-board-view]").forEach(x=>x.classList.toggle("active",x===b));$("#circuitStage").classList.toggle("schematic-mode",boardView==="schematic");drawCircuit()});
}
function wireProbeControls(){
 const box=$("#probeToolbar");if(!box)return;
 box.querySelectorAll("[data-probe]").forEach(btn=>btn.onclick=()=>{
  activeProbe=btn.dataset.probe;
  box.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b===btn));
  refreshProbeReadout();
 });
 if(activeProbe)refreshProbeReadout();
}
function refreshProbeReadout(){
 const read=$("#probeReadout");if(!read||!activeProbe)return;
 const r=calculate(),p=activeProbe;let value=0,label="";
 if(p==="input"){value=state.values.vcc;label="Entrée / alimentation";}
 else if(p==="ground"){value=0;label="Masse de référence";}
 else {value=state.kind==="bjt"?(r.vals.vc??0):state.kind==="mosfet"?(r.vals.vds??0):state.kind==="power"?(r.vals.vo??0):(r.vals.vo??state.values.vcc*(r.vals.gain??1));label="Nœud de sortie / charge";}
 read.innerHTML='<b>'+fmt(value,4)+' V</b><span>'+label+'</span>';
}
function startScopeAnimation(){
 if(scopeRAF)cancelAnimationFrame(scopeRAF);
 scopeLast=0;
 const button=$("#scopeRun");
 if(button){button.textContent=scopeRunning?"Ⅱ PAUSE":"▶ REPRENDRE";button.onclick=()=>{scopeRunning=!scopeRunning;button.textContent=scopeRunning?"Ⅱ PAUSE":"▶ REPRENDRE";if(scopeRunning)startScopeAnimation();else if(scopeRAF)cancelAnimationFrame(scopeRAF)}}
 const tick=now=>{
  if(!scopeRunning){scopeRAF=0;return}
  if(!scopeLast)scopeLast=now;
  const dt=Math.min(.05,(now-scopeLast)/1000);scopeLast=now;scopeTime+=dt;
  drawScope();scopeRAF=requestAnimationFrame(tick);
 };
 if(scopeRunning)scopeRAF=requestAnimationFrame(tick);
}

function updateSimulation(){
 drawCircuit();
 const r=calculate();$("#meterGrid").innerHTML=r.meters.map(m=>'<div class="meter"><small>'+m[0]+'</small><b>'+m[1]+'</b><span>'+m[2]+'</span></div>').join("");
 $("#equationContent").innerHTML=r.formula.map(f=>'<div class="equation-item"><small>'+f[0]+'</small><b>'+f[1]+'</b><p>Résultat : '+f[2]+'</p></div>').join("");
 const insightTitle=state.kind==="bjt"?"Transistor bipolaire":state.kind==="mosfet"?"Canal MOSFET":state.kind==="power"?"Transfert d'énergie":"Réponse du circuit";
 const insightSvg=state.kind==="bjt"?'<svg viewBox="0 0 320 128" aria-label="Illustration du transistor NPN"><path d="M160 10V43M160 43L112 88M160 43L208 88M112 88V116M208 88V116M112 88H55M208 88H265" fill="none" stroke="#8ba7b8" stroke-width="3" stroke-linecap="round"/><path d="M160 43L160 78" stroke="#35e0bd" stroke-width="3"/><path d="M148 69l12 9 2-15" fill="none" stroke="#35e0bd" stroke-width="2"/><circle cx="160" cy="43" r="5" fill="#f5b85b"/><circle cx="112" cy="88" r="5" fill="#62c7e8"/><circle cx="208" cy="88" r="5" fill="#62c7e8"/><g fill="#a9bdca" font-size="10" font-family="monospace"><text x="170" y="18">COLLECTEUR</text><text x="8" y="82">BASE</text><text x="214" y="108">ÉMETTEUR</text></g><circle class="electron-dot" r="4" fill="#35e0bd"><animateMotion dur="2.2s" repeatCount="indefinite" path="M55 88H112L160 43V10"/></animateMotion></circle></svg>':state.kind==="mosfet"?'<svg viewBox="0 0 320 128"><path d="M100 20V108M220 20V108M170 20V108M100 64H170" stroke="#8ba7b8" stroke-width="4" fill="none"/><path d="M170 64H220" stroke="#35e0bd" stroke-width="3" stroke-dasharray="5 5"/><path d="M155 53l15 11-15 11" stroke="#35e0bd" fill="none" stroke-width="2"/><g fill="#a9bdca" font-size="10" font-family="monospace"><text x="82" y="14">G</text><text x="214" y="14">D</text><text x="214" y="122">S</text><text x="126" y="120">CANAL</text></g><circle class="electron-dot" r="4" fill="#35e0bd"><animateMotion dur="1.8s" repeatCount="indefinite" path="M170 64H220"/></animateMotion></circle></svg>':state.kind==="power"?'<svg viewBox="0 0 320 128"><path d="M40 28H280V100H40Z" fill="none" stroke="#8ba7b8" stroke-width="2"/><path d="M65 64H125L150 40L175 64H255" fill="none" stroke="#35e0bd" stroke-width="3"/><path d="M244 54l12 10-12 10" fill="none" stroke="#35e0bd" stroke-width="2"/><g fill="#a9bdca" font-size="10" font-family="monospace"><text x="40" y="18">VIN</text><text x="245" y="18">VOUT</text><text x="120" y="91">COMMUTATION</text></g><circle class="electron-dot" r="4" fill="#f5b85b"><animateMotion dur="2s" repeatCount="indefinite" path="M65 64H125L150 40L175 64H255"/></animateMotion></circle></svg>':'<svg viewBox="0 0 320 128"><path d="M30 64H90L105 42L125 86L145 42L165 86L185 64H290" fill="none" stroke="#35e0bd" stroke-width="3"/><path d="M30 98H290" stroke="#3a5265" stroke-width="1" stroke-dasharray="3 5"/><g fill="#a9bdca" font-size="10" font-family="monospace"><text x="30" y="22">ENTRÉE</text><text x="248" y="22">SORTIE</text></g><circle class="electron-dot" r="4" fill="#f5b85b"><animateMotion dur="2.4s" repeatCount="indefinite" path="M30 64H90L105 42L125 86L145 42L165 86L185 64H290"/></animateMotion></circle></svg>';
 $("#insightContent").innerHTML='<div class="insight-body"><div class="concept-illustration">'+insightSvg+'</div><span class="insight-state">'+r.state+'</span><h4>'+insightTitle+' · interprétation</h4><p>'+r.description+'</p><div class="insight-formula">'+(state.kind==="bjt"?"IC = β × IB":state.kind==="mosfet"?"ID = f(VGS, VDS)":state.kind==="power"?"P = V × I":"VOUT = f(R, C, f)")+'</div></div>';
 const a=state.kind==="bjt"?r.vals.vc:state.kind==="mosfet"?r.vals.vds:state.kind==="power"?r.vals.vo:(state.kind==="signals"?state.values.vcc*r.vals.gain:r.vals.vo);
 const b=state.kind==="bjt"?r.vals.ib*1000:state.kind==="mosfet"?state.values.gate:state.kind==="power"?state.values.duty:state.values.frequency;
 $("#readA").textContent=fmt(a)+" V";$("#readB").textContent=fmt(b,state.kind==="signals"?0:2)+(state.kind==="signals"?" Hz":state.kind==="power"?" %":" V");$("#readFreq").textContent=fmt(state.values.frequency,0)+" Hz";
 refreshProbeReadout();
 drawScope();
}
function drawScope(){
 const c=$("#scopeCanvas");if(!c)return;
 const ctx=c.getContext("2d"),w=c.width,h=c.height,v=state.values,model=calculate();
 ctx.clearRect(0,0,w,h);ctx.fillStyle="#091521";ctx.fillRect(0,0,w,h);
 ctx.strokeStyle="#21394b";ctx.lineWidth=1;
 for(let x=0;x<=w;x+=w/10){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
 for(let y=0;y<=h;y+=h/8){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
 const cycles=4,phase=x=>x/w*cycles*2*Math.PI+scopeTime*2*Math.PI*(v.frequency||1000)/1000,amp=Math.min(1,Math.max(.05,v.vcc/24));
 function inputAt(x){
  const t=phase(x),mode=state.kind==="power"?"pwm":state.kind==="mosfet"?"pwm":"sine";
  if(mode==="pwm"){const period=2*Math.PI, p=(t%period)/period;return p<v.duty/100?1:-.08}
  return Math.sin(t);
 }
 function outputAt(x){
  const t=phase(x),s=Math.sin(t);
  if(state.kind==="signals"){
   if(state.experiment==="generator")return s;
   if(state.experiment==="rlc"||state.experiment==="fourier"){const g=model.vals.gain||0,ph=(model.vals.phase||0)*Math.PI/180;return g*Math.sin(t+ph)}
   return (model.vals.gain||0)*Math.sin(t+(model.vals.phase||0)*Math.PI/180);
  }
  if(state.kind==="bjt"){const q=model.vals.vc??v.vcc;return clamp01(.48-(v.vin>.68?(v.vin-.68)/Math.max(1,v.rbase)*v.beta*v.rc/Math.max(1,v.vcc):0)*.4)+.15*s}
  if(state.kind==="mosfet")return inputAt(x)>.5?Math.max(-.85,1-(model.vals.id||0)*v.load/Math.max(1,v.vcc)):-.85;
  if(state.kind==="power")return state.experiment==="hbridge"?(inputAt(x)>0?1:-1):(inputAt(x)>0?1:0);
  return .5+((model.vals.vo||0)/Math.max(1,v.vcc)-.5)*.7+.12*s;
 }
 function trace(fn,color,scale,offset){
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
  for(let x=0;x<=w;x++){const y=offset-fn(x)*scale;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.stroke();
 }
 trace(inputAt,"#f5b85b",h*.27,h*.5);
 trace(outputAt,"#35e0bd",h*.27,h*.5);
 ctx.fillStyle="#7893a7";ctx.font="10px DM Mono";ctx.fillText("CH A / SORTIE",12,15);ctx.fillText("CH B / ENTRÉE",12,29);ctx.fillText("t →",w-28,h-7);
}
function clamp01(x){return Math.max(-1,Math.min(1,x))}
function renderCharacteristics(){
 const old=$("#characteristicsPanel");if(old)old.remove();
 if(!((state.kind==="bjt"||state.kind==="mosfet")&&state.experiment==="curves"))return;
 const panel=document.createElement("div");panel.id="characteristicsPanel";panel.className="panel";
 panel.innerHTML='<div class="panel-title"><div><span class="panel-icon">∿</span><b>Caractéristiques statiques</b></div><span class="live-calc">COURBES MODÈLE</span></div><div style="padding:14px"><canvas id="characteristicsCanvas" width="900" height="300" style="width:100%;height:auto;display:block;background:#0a1724;border:1px solid #243b4f;border-radius:4px"></canvas><p style="font-size:9px;color:var(--muted);line-height:1.7;margin:10px 2px 0" id="characteristicsNote"></p></div>';
 $("#circuitStage").closest(".panel").insertAdjacentElement("afterend",panel);
 const c=$("#characteristicsCanvas"),ctx=c.getContext("2d"),w=c.width,h=c.height;
 ctx.fillStyle="#0a1724";ctx.fillRect(0,0,w,h);ctx.strokeStyle="#243b4f";ctx.lineWidth=1;
 for(let x=70;x<w-20;x+=83){ctx.beginPath();ctx.moveTo(x,20);ctx.lineTo(x,h-45);ctx.stroke()}
 for(let y=25;y<h-40;y+=47){ctx.beginPath();ctx.moveTo(70,y);ctx.lineTo(w-20,y);ctx.stroke()}
 ctx.strokeStyle="#9db0c0";ctx.beginPath();ctx.moveTo(70,20);ctx.lineTo(70,h-45);ctx.lineTo(w-20,h-45);ctx.stroke();
 ctx.fillStyle="#9db0c0";ctx.font="12px DM Mono";ctx.fillText(state.kind==="bjt"?"IC (mA)":"ID (mA)",12,20);ctx.fillText(state.kind==="bjt"?"IB (mA)":"VDS (V)",w-90,h-12);
 if(state.kind==="bjt"){
  const maxI=Math.max(5,vScale(state.values.vcc/state.values.rc*1000));
  for(let n=1;n<=5;n++){ctx.strokeStyle="rgba(53,224,189,"+(.25+n*.09)+")";ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<=w-100;x++){const ib=x/(w-100)*.12,ic=Math.min(ib*state.values.beta,maxI);const px=70+x,py=h-45-ic/maxI*(h-80);x?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke()}
  ctx.fillText("Famille de transfert IB → IC · β="+state.values.beta,85,42);
  $("#characteristicsNote").textContent="Courbe de transfert simplifiée : IC = min(β·IB, (VCC−VCEsat)/RC). Les effets Early, la température et les dispersions du composant sont ignorés.";
 }else{
  const vth=2.2,k=.09;
  for(let n=1;n<=5;n++){const vg=vth+n*1.4,ov=vg-vth;ctx.strokeStyle="rgba(53,224,189,"+(.25+n*.09)+")";ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<=w-100;x++){const vds=x/(w-100)*state.values.vcc,id=vds<ov?k*(ov*vds-vds*vds/2):.5*k*ov*ov;const px=70+x,py=h-45-id/Math.max(.01,.5*k*9*9)*(h-80);x?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke()}
  ctx.fillText("Famille ID = f(VDS) · VGS progressif · VTH=2,2 V",85,42);
  $("#characteristicsNote").textContent="Modèle quadratique long-canal de premier ordre. Les courbes ne constituent pas les courbes constructeur d'un MOSFET donné.";
 }
}
function vScale(x){return Math.max(5,x)}
function renderGeneric(view){
 const title=viewName(view);$("#genericTitle").innerHTML=title.replace(" "," <em>");$("#genericSubtitle").textContent=({instruments:"Instruments virtuels connectés aux modèles de simulation du laboratoire.",troubleshoot:"Diagnostiquez des circuits défectueux en utilisant les instruments de mesure.",guided:"Des expériences progressives pour relier théorie, mesure et pratique.",challenges:"Mettez vos connaissances à l'épreuve sur des cas concrets.",pcb:"Espace de conception pédagogique et de visualisation des circuits.",bench:"Construisez un circuit réel, câblez ses composants et observez son point de fonctionnement calculé."})[view]||"";
 const root=$("#genericContent");
 if(view==="bench"){
 root.innerHTML=`<div class="bench-intro"><div><span class="bench-kicker">LIVE CIRCUIT WORKBENCH · DC SOLVER</span><h2>Construisez. <em>Connectez.</em> Mesurez.</h2><p>Déplacez les composants, reliez leurs bornes et lancez le calcul du point de fonctionnement. Les résultats proviennent du réseau électrique que vous avez construit.</p></div><div class="bench-live"><i></i> MNA · NEWTON-RAPHSON</div></div>
 <div class="circuit-workspace">
  <section class="bench-board-panel">
   <div class="bench-toolbar"><div class="bench-tool-group"><button id="addSupply" class="bench-add">＋ Alimentation</button><button id="addResistor" class="bench-add">＋ Résistance</button><button id="addLed" class="bench-add">＋ LED</button><button id="addGround" class="bench-add">＋ Masse</button></div><div class="bench-tool-group"><button id="presetBench" class="bench-utility">Circuit exemple</button><button id="removeWire" class="bench-utility">Annuler fil</button><button id="clearBench" class="bench-utility">Tout effacer</button></div></div>
   <div class="bench-canvas-wrap"><canvas id="circuitBoard" width="1000" height="600" aria-label="Plaque de montage interactive"></canvas></div>
   <div class="bench-board-footer"><span id="benchMessage">Cliquez sur une borne, puis sur une seconde borne pour créer un fil.</span><span>GRILLE 20 PX · DRAG & DROP</span></div>
  </section>
  <aside class="bench-side">
   <section class="bench-card"><div class="bench-card-head"><span>01 / INSPECTEUR</span><b>Composant sélectionné</b></div><div id="benchInspector"><p class="bench-muted">Sélectionnez un composant sur la plaque.</p></div></section>
   <section class="bench-card bench-solve-card"><div class="bench-card-head"><span>02 / SOLVEUR DC</span><b id="benchStatus" data-state="ok">PRÊT</b></div><div id="benchMeasurements" class="bench-measurements"></div><button id="solveBench" class="bench-solve">▶ Calculer le circuit</button></section>
   <section class="bench-card"><div class="bench-card-head"><span>03 / NETLIST</span><button id="benchNetlistToggle" class="bench-utility">Afficher / masquer</button></div><div id="benchNetlistWrap" class="hidden"><pre id="benchNetlist"></pre><button id="benchNetlistCopy" class="bench-utility">Copier la netlist</button></div><p class="bench-muted">Le solveur MNA calcule les tensions nodales et les courants des branches à partir des connexions physiques du montage.</p></section>
  </aside>
 </div>
 <div class="bench-footnote">Modèle actuel : sources DC indépendantes, résistances et diodes Shockley. Les fils relient les nœuds ; une masse explicite est nécessaire. Les modèles dynamiques (condensateurs, inductances et transitoires) seront ajoutés au moteur ensuite.</div>`;
 initCircuitWorkbench();
 } else if(view==="spice"){
 root.innerHTML=`<div class="spice-layout">
 <div class="panel spice-editor"><div class="panel-title"><div><span class="panel-icon">∑</span><b>Netlist SPICE · point de fonctionnement DC</b></div><span class="available">MNA + NEWTON</span></div>
 <div class="spice-pad"><label for="spiceNetlist">Netlist (une instruction par ligne)</label><textarea id="spiceNetlist" spellcheck="false">* Diviseur resistif 10 V
V1 in 0 10
R1 in out 1k
R2 out 0 1k
.op</textarea><div class="spice-actions"><button class="btn btn-primary" id="spiceRun">Exécuter .op</button><button class="btn btn-outline" id="spiceExample">Exemple diode</button><button class="btn btn-outline" id="spiceReset">Réinitialiser</button><button class="btn btn-outline" id="spiceTransient">Exemple RC · .tran</button></div><p class="spice-help">.op : R, V, I, D et modèles Shockley. .tran : R, C, L et sources DC indépendantes. Format : .tran pas durée. Suffixes SI : k, meg, m, u, n, p. Masse : 0 ou GND.</p></div></div>
 <div class="panel spice-results"><div class="panel-title"><div><span class="panel-icon">⌗</span><b>Résultats du solveur</b></div><span id="spiceStatus" class="spice-status">EN ATTENTE</span></div><div id="spiceOutput" class="spice-output"><p>Exécutez le point de fonctionnement pour calculer les tensions nodales et les courants de branche.</p></div></div>
 </div>
 <div class="panel spice-scope-note"><div class="eyebrow">PÉRIMÈTRE DU MOTEUR</div><div class="generic-grid"><div class="generic-card"><h3>Analyse nodale modifiée</h3><p>Assemblage MNA des conductances, sources indépendantes et sources de tension idéales.</p></div><div class="generic-card"><h3>Diode non linéaire</h3><p>Modèle exponentiel de Shockley résolu par Newton-Raphson avec limitation numérique.</p></div><div class="generic-card"><h3>Limites actuelles</h3><p>Analyse DC .op uniquement. Pas encore de transitoire .tran, AC .ac, modèles BJT/MOSFET ni sous-circuits.</p></div></div></div>`;
 const runTransient=function(){
 const out=$("#spiceOutput"),status=$("#spiceStatus");
 try{
  const r=ElectronicsTransient.solve($("#spiceNetlist").value);
  status.textContent="TRANSITOIRE · "+r.samples+" ÉCHANTILLONS";status.classList.add("ok");
  out.innerHTML='<h3>Réponse temporelle · backward Euler</h3><div class="tran-legend">'+Object.keys(r.traces).map(n=>'<span>'+n+'</span>').join("")+'</div><canvas id="tranPlot" width="1000" height="360" class="tran-plot"></canvas><p class="spice-foot">Pas = '+fmt(r.step*1000,4)+' ms · durée = '+fmt(r.stop*1000,3)+' ms · '+r.samples+' échantillons. Méthode implicite backward Euler.</p>';
  const c=$("#tranPlot"),ctx=c.getContext("2d"),w=c.width,h=c.height,p={l:65,r:24,t:24,b:48};
  const pts=Object.values(r.traces).flat(),vmin=Math.min(0,...pts.map(q=>q.v)),vmax=Math.max(1e-9,...pts.map(q=>q.v)),lo=vmin-(vmax-vmin)*.08,hi=vmax+(vmax-vmin)*.08;
  const X=t=>p.l+t/r.stop*(w-p.l-p.r),Y=v=>h-p.b-(v-lo)/(hi-lo)*(h-p.t-p.b);
  ctx.fillStyle="#091725";ctx.fillRect(0,0,w,h);ctx.strokeStyle="#294055";ctx.fillStyle="#8ba4b7";ctx.font="12px monospace";
  for(let k=0;k<=5;k++){let yy=p.t+k*(h-p.t-p.b)/5;ctx.beginPath();ctx.moveTo(p.l,yy);ctx.lineTo(w-p.r,yy);ctx.stroke();ctx.fillText((hi-k*(hi-lo)/5).toFixed(2)+" V",8,yy+4);let xx=p.l+k*(w-p.l-p.r)/5;ctx.beginPath();ctx.moveTo(xx,p.t);ctx.lineTo(xx,h-p.b);ctx.stroke();ctx.fillText((r.stop*k/5*1000).toFixed(2)+" ms",xx-20,h-17);}
  const colors=["#35e0bd","#f5b85b","#62c7e8","#a99af7","#f17c79"];
  Object.entries(r.traces).forEach(([name,series],i)=>{ctx.beginPath();ctx.strokeStyle=colors[i%colors.length];ctx.lineWidth=2.5;series.forEach((q,j)=>{const xx=X(q.t),yy=Y(q.v);if(j)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy)});ctx.stroke()});
  ctx.fillStyle="#dce8ef";ctx.fillText("Tension nodale (V)",p.l,15);
 }catch(e){status.textContent="ERREUR .TRAN";status.classList.remove("ok");out.innerHTML='<p class="spice-error">'+String(e.message||e).replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]))+'</p>';}
};
const run=()=>{const out=$("#spiceOutput"),status=$("#spiceStatus");try{const r=ElectronicsSpice.solve($("#spiceNetlist").value);status.textContent="CONVERGÉ · "+r.iterations+" ITÉRATIONS";status.classList.add("ok");out.innerHTML='<h3>Tensions nodales</h3><div class="spice-table">'+Object.entries(r.nodes).map(([n,v])=>'<div><b>'+n+'</b><span>'+fmt(v,6)+' V</span></div>').join("")+'</div><h3>Courants et puissances de branche</h3><div class="spice-table spice-branch"><div class="spice-head"><b>Composant</b><b>V (V)</b><b>I (A)</b><b>P (W)</b></div>'+r.branches.map(b=>'<div><b>'+b.name+'</b><span>'+fmt(b.voltage,6)+'</span><span>'+fmt(b.current,9)+'</span><span>'+fmt(b.power,9)+'</span></div>').join("")+'</div><p class="spice-foot">'+r.components+' composants · '+r.iterations+' itérations · solution DC convergée.</p>';}catch(e){status.textContent="ERREUR DE CALCUL";status.classList.remove("ok");out.innerHTML='<p class="spice-error">'+String(e.message||e).replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]))+'</p>';}};$("#spiceRun").onclick=run;$("#spiceExample").onclick=()=>{$("#spiceNetlist").value="* Redresseur simple avec diode\nV1 in 0 5\nR1 in out 1k\nD1 out 0 D\n.model D D(IS=1e-14 N=1)\n.op";run()};$("#spiceTransient").onclick=()=>{$("#spiceNetlist").value="* Charge RC — réponse à un échelon de 5 V\nV1 in 0 5\nR1 in out 1k\nC1 out 0 1u\n.tran 10u 5m";runTransient()};$("#spiceReset").onclick=()=>{$("#spiceNetlist").value="* Diviseur resistif 10 V\nV1 in 0 10\nR1 in out 1k\nR2 out 0 1k\n.op";$("#spiceOutput").innerHTML="<p>Netlist réinitialisée. Exécutez .op.</p>";$("#spiceStatus").textContent="EN ATTENTE";$("#spiceStatus").classList.remove("ok")};run();
 } else if(view==="instruments"){root.innerHTML='<div class="instrument-bench"><div class="panel"><div class="panel-title"><div><span class="panel-icon">∿</span><b>Oscilloscope numérique · 2 voies</b></div><span class="available">LIVE</span></div><div class="bench-screen"><canvas id="benchCanvas" width="900" height="300"></canvas></div></div><div class="panel bench-controls"><h3>Configuration de mesure</h3><p>Le générateur et l’oscilloscope partagent le même modèle de signal. Modifiez les paramètres pour observer leur effet.</p><label>Fréquence : <output id="benchFreq">1 000 Hz</output></label><input id="benchFreqInput" type="range" min="10" max="10000" value="'+state.values.frequency+'"><label>Amplitude : <output id="benchAmp">'+state.values.vcc+' V</output></label><input id="benchAmpInput" type="range" min=".2" max="10" step=".1" value="'+state.values.vcc+'"><div class="meter-grid" style="margin-top:18px"><div class="meter"><small>CH A · RMS</small><b id="benchRms">3.54 V</b></div><div class="meter"><small>PÉRIODE</small><b id="benchPeriod">1 ms</b></div></div></div></div><div class="panel" style="margin-top:15px;padding:18px"><div class="panel-title" style="padding:0 0 12px"><b>Multimètre numérique</b><span class="available">VIRTUAL DMM</span></div><div class="meter-grid"><div class="meter"><small>TENSION DC · MODÈLE</small><b id="dmmVoltage">— V</b></div><div class="meter"><small>COURANT DC · MODÈLE</small><b id="dmmCurrent">— mA</b></div><div class="meter"><small>RÉSISTANCE DE CHARGE</small><b id="dmmResistance">— Ω</b></div><div class="meter"><small>ÉTAT DU CIRCUIT</small><b id="dmmState">—</b></div></div></div>';drawBench();updateDmm();$("#benchFreqInput").oninput=e=>{state.values.frequency=+e.target.value;$("#benchFreq").textContent=fmt(state.values.frequency,0)+" Hz";drawBench();updateDmm()};$("#benchAmpInput").oninput=e=>{state.values.vcc=+e.target.value;$("#benchAmp").textContent=fmt(state.values.vcc)+" V";drawBench();updateDmm()};}
 else if(view==="troubleshoot"){root.innerHTML='<div class="diagnostic"><div class="panel"><div class="eyebrow">MISSION 01 · DÉPANNAGE</div><h3>La LED ne s’allume plus</h3><p style="color:var(--muted);font-size:10px;line-height:1.8">Un montage simple ne fonctionne plus. Le multimètre indique 12 V à l’alimentation mais aucun courant ne circule. Quelle vérification effectuez-vous en premier ?</p><div id="diagOptions"><button class="option" data-answer="wrong">Remplacer immédiatement la LED</button><button class="option" data-answer="right">Mesurer la continuité et vérifier la polarité</button><button class="option" data-answer="wrong">Augmenter la tension d’alimentation</button></div><div id="diagFeedback" style="font-size:10px;color:var(--mint);line-height:1.7"></div></div><div class="panel"><div class="eyebrow">PROCÉDURE DE DIAGNOSTIC</div><h3>Approche méthodique</h3><ol style="font-size:10px;color:var(--muted);line-height:2.2;padding-left:18px"><li>Inspection visuelle et contrôle de polarité.</li><li>Mesure de la tension aux bornes de la charge.</li><li>Mesure du courant et vérification de continuité.</li><li>Isolement du composant suspect.</li><li>Remplacement puis validation fonctionnelle.</li></ol><div class="insight-formula">RÈGLE : commencer par les mesures non invasives.</div></div></div>';$$(".option").forEach(b=>b.onclick=()=>{$$(".option").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");$("#diagFeedback").textContent=b.dataset.answer==="right"?"Correct. Vérifier la continuité, la polarité et le chemin du courant avant de remplacer un composant.":"Pas encore. Un diagnostic efficace commence par une mesure qui confirme ou élimine plusieurs causes."});}
 else if(view==="guided"){root.innerHTML='<div class="generic-grid">'+[['01','Comprendre le transistor BJT','Du composant physique au régime de commutation.','5 étapes · Débutant','bjt'],['02','Construire un amplificateur','Polarisation, point Q et gain en tension.','6 étapes · Intermédiaire','bjt'],['03','Piloter un moteur en PWM','MOSFET, diode de roue libre et pont en H.','5 étapes · Intermédiaire','power'],['04','Concevoir une alimentation Buck','Ondulation, inductance et filtrage de sortie.','7 étapes · Avancé','power'],['05','Analyser un filtre RC','Constante de temps et fréquence de coupure.','4 étapes · Débutant','signals'],['06','Diagnostiquer une carte','Mesures, hypothèses et validation.','5 étapes · Avancé','troubleshoot']].map(x=>'<div class="generic-card"><div class="generic-icon">'+x[0]+'</div><h3>'+x[1]+'</h3><p>'+x[2]+'</p><small style="color:var(--mint)">'+x[3]+'</small><br><button class="btn btn-outline" data-go="'+x[4]+'">Démarrer →</button></div>').join("")+'</div>';wireGoButtons();}
 else if(view==="challenges"){root.innerHTML='<div class="generic-grid">'+[['01','Obtenir 20 mA dans une LED','Dimensionner la résistance série pour une alimentation 12 V et une LED rouge.','R = (12 − 2) / 0,02 = 500 Ω'],['02','Éviter la saturation du BJT','Déterminer la résistance de base pour un courant collecteur imposé.','IB ≥ IC / β'],['03','Régler une sortie Buck à 5 V','Déterminer le rapport cyclique idéal pour VIN = 12 V.','D = VOUT / VIN = 41,7 %']].map(x=>'<div class="generic-card"><div class="module-kicker">DÉFI TECHNIQUE · '+x[0]+'</div><h3>'+x[1]+'</h3><p>'+x[2]+'</p><button class="btn btn-outline" data-reveal="'+x[0]+'">Afficher un indice →</button><p class="hidden" id="hint'+x[0]+'">'+x[3]+'</p></div>').join("")+'</div>';$$("[data-reveal]").forEach(b=>b.onclick=()=>{$("#hint"+b.dataset.reveal).classList.remove("hidden");b.textContent="Indice affiché"});}
 else if(view==="pcb"){
  root.innerHTML=`<div class="pcb-toolbar panel"><div class="pcb-tools"><label>Composant<select id="pcbPart"><option value="R">Résistance</option><option value="C">Condensateur</option><option value="D">Diode</option><option value="U">Circuit intégré</option><option value="J">Connecteur</option></select></label><button class="btn btn-primary" id="pcbPlace">Placer</button><button class="btn btn-outline" id="pcbRoute">Tracer une piste</button><button class="btn btn-outline" id="pcbSelect">Sélection</button><button class="btn btn-outline" id="pcbUndo">Annuler</button><button class="btn btn-outline" id="pcbClear">Effacer</button><button class="btn btn-outline" id="pcbExport">Exporter JSON</button></div><div class="pcb-status" id="pcbStatus">Outil : placement · grille 20 px · couche TOP</div></div><div class="panel pcb-board-panel"><div class="panel-title"><div><span class="panel-icon">▦</span><b>Carte électronique · éditeur 2D</b></div><span class="available">ÉDITION LOCALE</span></div><div class="pcb-canvas-wrap"><canvas id="pcbCanvas" width="1000" height="560" aria-label="Éditeur de circuit imprimé"></canvas></div><div class="pcb-legend"><span><i class="pcb-swatch pad"></i>Pastilles</span><span><i class="pcb-swatch track"></i>Pistes cuivre TOP</span><span><i class="pcb-swatch silk"></i>Sérigraphie</span><span id="pcbStats">0 composants · 0 pistes</span></div></div><div class="pcb-disclaimer">Prototype de placement 2D et de routage manuel sur grille. Pas encore de vérification DRC, d'autorouteur, de fabrication Gerber ni de visualisation 3D.</div>`;
  initPCB();
 } else {root.innerHTML='<div class="panel" style="padding:28px"><div class="eyebrow">PCB WORKBENCH · ROADMAP</div><h2>Atelier de conception de circuits imprimés</h2><p style="max-width:650px;color:var(--muted);line-height:1.9">Le module prépare la visualisation des composants, des empreintes et des pistes. La version actuelle se concentre sur les simulations électriques interactives et les outils de mesure. Les fonctionnalités de routage PCB assisté seront ajoutées dans une prochaine itération.</p><div class="generic-grid"><div class="generic-card"><div class="generic-icon">▦</div><h3>Placement</h3><p>Organisation des composants sur une carte virtuelle.</p></div><div class="generic-card"><div class="generic-icon">⌁</div><h3>Routage</h3><p>Visualisation des pistes et des connexions.</p></div><div class="generic-card"><div class="generic-icon">◉</div><h3>Inspection 3D</h3><p>Exploration de l’assemblage électronique.</p></div></div></div>';}
 wireGoButtons();
}

const pcbState={parts:[],tracks:[],tool:"place",part:"R",pending:null,history:[]};
function initPCB(){
 const canvas=$("#pcbCanvas");if(!canvas)return;
 const ctx=canvas.getContext("2d");
 function snap(n){return Math.round(n/20)*20}
 function record(){pcbState.history.push(JSON.stringify({parts:pcbState.parts,tracks:pcbState.tracks}));if(pcbState.history.length>40)pcbState.history.shift()}
 function status(t){$("#pcbStatus").textContent=t;$("#pcbStats").textContent=pcbState.parts.length+" composants · "+pcbState.tracks.length+" pistes"}
 function draw(){
  const w=canvas.width,h=canvas.height;ctx.fillStyle="#0a1724";ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="#1a3448";ctx.lineWidth=1;
  for(let x=20;x<w;x+=20){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
  for(let y=20;y<h;y+=20){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  ctx.fillStyle="#29495c";for(let x=20;x<w;x+=20)for(let y=20;y<h;y+=20){ctx.beginPath();ctx.arc(x,y,1.2,0,Math.PI*2);ctx.fill()}
  pcbState.tracks.forEach(t=>{ctx.strokeStyle=t.layer==="bottom"?"#e5a94f":"#35e0bd";ctx.lineWidth=6;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(t.x1,t.y1);ctx.lineTo(t.x2,t.y1);ctx.lineTo(t.x2,t.y2);ctx.stroke();[ [t.x1,t.y1],[t.x2,t.y2] ].forEach(p=>{ctx.fillStyle="#d6c18c";ctx.beginPath();ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fill()})});
  pcbState.parts.forEach((p,i)=>{
   ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle="#d8e3e9";ctx.fillStyle="#173246";ctx.lineWidth=2;
   if(p.type==="R"){ctx.fillRect(-24,-10,48,20);ctx.strokeRect(-24,-10,48,20);ctx.strokeStyle="#e0b66a";ctx.beginPath();ctx.moveTo(-38,0);ctx.lineTo(-24,0);ctx.moveTo(24,0);ctx.lineTo(38,0);ctx.stroke()}
   else if(p.type==="C"){ctx.beginPath();ctx.moveTo(-6,-18);ctx.lineTo(-6,18);ctx.moveTo(6,-18);ctx.lineTo(6,18);ctx.stroke();ctx.beginPath();ctx.moveTo(-24,0);ctx.lineTo(-6,0);ctx.moveTo(6,0);ctx.lineTo(24,0);ctx.stroke()}
   else if(p.type==="D"){ctx.beginPath();ctx.moveTo(-14,-13);ctx.lineTo(12,0);ctx.lineTo(-14,13);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(14,-14);ctx.lineTo(14,14);ctx.stroke()}
   else if(p.type==="U"){ctx.fillRect(-27,-23,54,46);ctx.strokeRect(-27,-23,54,46);for(let k=-16;k<=16;k+=8){ctx.beginPath();ctx.moveTo(-35,k);ctx.lineTo(-27,k);ctx.moveTo(27,k);ctx.lineTo(35,k);ctx.stroke()}}
   else {ctx.fillRect(-25,-15,50,30);ctx.strokeRect(-25,-15,50,30);ctx.beginPath();ctx.arc(-13,0,4,0,Math.PI*2);ctx.arc(13,0,4,0,Math.PI*2);ctx.stroke()}
   ctx.fillStyle="#f5c16b";ctx.font="12px DM Mono";ctx.textAlign="center";ctx.fillText(p.ref,0,35);
   ctx.fillStyle="#d7e1e7";ctx.beginPath();ctx.arc(-38,0,5,0,Math.PI*2);ctx.arc(38,0,5,0,Math.PI*2);ctx.fill();
   if(p.selected){ctx.strokeStyle="#35e0bd";ctx.setLineDash([5,4]);ctx.strokeRect(-45,-33,90,72)}
   ctx.restore();
  });
  if(pcbState.pending){ctx.strokeStyle="#f5b85b";ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(pcbState.pending.x,pcbState.pending.y,9,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
 }
 function point(e){const r=canvas.getBoundingClientRect();return{x:snap((e.clientX-r.left)*canvas.width/r.width),y:snap((e.clientY-r.top)*canvas.height/r.height)}}
 canvas.onclick=e=>{
  const p=point(e);
  if(pcbState.tool==="place"){record();pcbState.parts.push({type:pcbState.part,x:p.x,y:p.y,ref:pcbState.part+(pcbState.parts.filter(x=>x.type===pcbState.part).length+1),selected:false});status("Composant placé à "+p.x+", "+p.y);draw()}
  else if(pcbState.tool==="route"){if(!pcbState.pending){pcbState.pending=p;status("Point de départ défini. Cliquez sur le point d'arrivée.");draw()}else{record();pcbState.tracks.push({x1:pcbState.pending.x,y1:pcbState.pending.y,x2:p.x,y2:p.y,layer:"top"});pcbState.pending=null;status("Piste ajoutée · "+pcbState.tracks.length+" au total");draw()}}
  else {pcbState.parts.forEach(x=>x.selected=false);const hit=pcbState.parts.find(x=>Math.hypot(x.x-p.x,x.y-p.y)<48);if(hit)hit.selected=true;status(hit?"Sélection : "+hit.ref:"Aucun composant sélectionné");draw()}
 };
 $("#pcbPart").onchange=e=>pcbState.part=e.target.value;
 $("#pcbPlace").onclick=()=>{pcbState.tool="place";pcbState.pending=null;status("Outil : placement · cliquez sur la carte")};
 $("#pcbRoute").onclick=()=>{pcbState.tool="route";pcbState.pending=null;status("Outil : piste · deux clics définissent une liaison orthogonale")};
 $("#pcbSelect").onclick=()=>{pcbState.tool="select";pcbState.pending=null;status("Outil : sélection · cliquez sur un composant")};
 $("#pcbUndo").onclick=()=>{const last=pcbState.history.pop();if(last){const x=JSON.parse(last);pcbState.parts=x.parts;pcbState.tracks=x.tracks;draw();status("Dernière opération annulée")}else status("Aucune opération à annuler")};
 $("#pcbClear").onclick=()=>{record();pcbState.parts=[];pcbState.tracks=[];pcbState.pending=null;draw();status("Carte vidée")};
 $("#pcbExport").onclick=()=>{const data={format:"Interactive Electronics PCB layout",version:1,grid:20,units:"px",components:pcbState.parts,tracks:pcbState.tracks,warning:"Layout pédagogique non validé pour fabrication."};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="pcb-layout.json";a.click();URL.revokeObjectURL(url);status("Fichier JSON exporté")};
 draw();
}

function drawBench(){const c=$("#benchCanvas");if(!c)return;const ctx=c.getContext("2d"),w=c.width,h=c.height;ctx.fillStyle="#091521";ctx.fillRect(0,0,w,h);ctx.strokeStyle="#294156";for(let x=0;x<w;x+=90){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}for(let y=0;y<h;y+=50){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}ctx.strokeStyle="#35e0bd";ctx.lineWidth=2.5;ctx.beginPath();for(let x=0;x<w;x++){const y=h/2-Math.sin(x/w*2*Math.PI*4*state.values.frequency/1000)*state.values.vcc/10*h*.4;x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();$("#benchRms").textContent=fmt(state.values.vcc/Math.sqrt(2))+" V";$("#benchPeriod").textContent=fmt(1000/state.values.frequency,3)+" ms";}function updateDmm(){const m=calculate(),v=state.values;const voltage=m.vals?.vo??m.vals?.vc??m.vals?.vds??v.vcc;const current=m.vals?.i??m.vals?.ic??m.vals?.id??m.vals?.ib??0;$("#dmmVoltage").textContent=fmt(voltage,3)+" V";$("#dmmCurrent").textContent=fmt(current*1000,3)+" mA";$("#dmmResistance").textContent=fmt(v.load,1)+" Ω";$("#dmmState").textContent=m.state;}
function wireGoButtons(){$$("[data-go]").forEach(b=>b.onclick=()=>setView(b.dataset.go))}
$$(".nav-item").forEach(b=>b.onclick=()=>setView(b.dataset.view));wireGoButtons();
$("#themeToggle").onclick=()=>{document.body.classList.toggle("light");toast(document.body.classList.contains("light")?"Thème clair activé":"Thème sombre activé")};
$("#menuToggle").onclick=()=>$("#sidebar").classList.toggle("open");
window.addEventListener("resize",()=>{if(state.view!=="overview"&&labs[state.view])drawScope()});
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(window.__toast);window.__toast=setTimeout(()=>t.classList.remove("show"),2200)}
