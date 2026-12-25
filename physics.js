/* Interactive Electronics — deterministic educational circuit models.
 * SI units internally. These are transparent first-order models, not SPICE.
 */
(function(){
"use strict";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const f=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):"—";
const result=(meters,state,description,formula,vals)=>({meters,state,description,formula,vals});
function solve(kind,exp,v){
 if(kind==="bjt"){
  const vbe=v.vin>=.55?.68:0, ib=Math.max(0,(v.vin-vbe)/v.rbase), icActive=ib*v.beta;
  const icLimit=Math.max(0,(v.vcc-.2)/v.rc), ic=Math.min(icActive,icLimit);
  const vce=v.vcc-ic*v.rc, p=vce*ic;
  const region=ib<=0?"BLOCAGE":icActive>=icLimit?"SATURATION":"ACTIF";
  let title=region==="ACTIF"?"Régime actif":region==="SATURATION"?"Saturation":"Blocage";
  let extra="";
  if(exp==="follower"){extra=" En suiveur d'émetteur, la sortie suit la base avec un décalage d'environ VBE ; le gain en tension est proche de l'unité.";}
  if(exp==="amplifier"){extra=" Le gain petit-signal dépend de la résistance de charge et de la résistance dynamique d'émetteur ; ce calcul DC ne remplace pas une analyse AC.";}
  if(exp==="inductive"){extra=" Une charge inductive exige une diode de roue libre ou un écrêteur : l'énergie magnétique peut produire une surtension à la coupure.";}
  return result([["VBE",f(vbe)+" V","Jonction base-émetteur"],["IB",f(ib*1000,3)+" mA","Courant de base"],["IC",f(ic*1000,3)+" mA","Courant collecteur"],["VCE",f(vce,3)+" V","Tension collecteur-émetteur"]],title,"Modèle DC à VBE constant (0,68 V), β constant et saturation limitée à VCE(sat)=0,2 V."+extra,[["COURANT DE BASE","IB = max(0, (VIN − VBE) / RB)",f(ib*1000,3)+" mA"],["COURANT ACTIF","IC = β · IB",f(icActive*1000,3)+" mA"],["LIMITE DE CHARGE","IC,max = (VCC − 0,2) / RC",f(icLimit*1000,3)+" mA"],["DISSIPATION","P = VCE · IC",f(p*1000,3)+" mW"]],{ib,ic,vc:v.vcc-ic*v.rc,vce,reg:region,icLimit});
 }
 if(kind==="mosfet"){
  const vth=2.2,k=.09,ov=Math.max(0,v.gate-vth),vdsat=ov;
  const idSat=.5*k*ov*ov, rd=v.load, idTri= vdsat>0 ? k*(ov*v.vcc-.5*v.vcc*v.vcc) : 0;
  const idIdeal= v.vcc<=vdsat ? Math.max(0,idTri) : idSat;
  const id=clamp(idIdeal,0,v.vcc/rd), vds=Math.max(0,v.vcc-id*rd), p=id*vds;
  const region=ov<=0?"BLOCAGE":vds<ov?"LINÉAIRE":"SATURATION";
  const tj=25+p*35;
  return result([["VGS",f(v.gate)+" V","Tension grille-source"],["ID",f(id*1000,3)+" mA","Courant de drain"],["VDS",f(vds,3)+" V","Tension drain-source"],["P MOSFET",f(p,3)+" W","Dissipation estimée"]],region,"Modèle long-canal de premier ordre : VTH=2,2 V et paramètre k=0,09 A/V². La résistance de charge borne le courant. La température affichée est une estimation pédagogique sans réseau thermique transitoire.",[["SURTENSION","VOV = VGS − VTH",f(ov)+" V"],["COURANT DE SATURATION","ID,sat = k/2 · VOV²",f(idSat*1000,3)+" mA"],["TENSION DE DRAIN","VDS = VDD − RD · ID",f(vds,3)+" V"],["TEMPÉRATURE ESTIMÉE","TJ ≈ TA + 35 · P",f(tj,1)+" °C"]],{id,vds,reg:region,p,tj,vth});
 }
 if(kind==="power"){
  const vin=v.vcc,D=v.duty/100,R=v.load,freq=v.frequency;
  let vo=0,description="",formula=[],ripple=0,topology="";
  if(exp==="buck"){
   vo=vin*D;ripple=vin*D*(1-D)/(8*freq*0.001);topology="BUCK · CCM idéal";
   description="En conduction continue idéale, la tension moyenne vaut D·VIN. L'ondulation dépend de L, C et de la fréquence ; faute de paramètres L/C dédiés, l'ondulation n'est pas calculée ici.";
   formula=[["RAPPORT CYCLIQUE","D = TON / T",f(D*100,1)+" %"],["TENSION MOYENNE","VOUT = D · VIN",f(vo)+" V"],["COURANT CHARGE","IOUT = VOUT / RL",f(vo/R*1000,2)+" mA"],["PUISSANCE","POUT = VOUT² / RL",f(vo*vo/R,3)+" W"]];
  }else if(exp==="boost"){
   vo=vin/(1-D);topology="BOOST · CCM idéal";
   description="En conduction continue idéale, VOUT = VIN/(1−D). Les pertes, limites de rapport cyclique et contraintes de composants ne sont pas incluses.";
   formula=[["RAPPORT CYCLIQUE","D = TON / T",f(D*100,1)+" %"],["TENSION MOYENNE","VOUT = VIN / (1 − D)",f(vo)+" V"],["COURANT CHARGE","IOUT = VOUT / RL",f(vo/R*1000,2)+" mA"],["PUISSANCE","POUT = VOUT² / RL",f(vo*vo/R,3)+" W"]];
  }else if(exp==="hbridge"){
   vo=vin*(2*D-1);topology="PONT EN H · commande bipolaire";
   description="La commande bipolaire idéale applique +VIN pendant D et −VIN pendant (1−D). La tension moyenne signée est VIN·(2D−1). Une commande réelle doit intégrer le dead-time pour éviter le shoot-through.";
   formula=[["RAPPORT CYCLIQUE","D = TON / T",f(D*100,1)+" %"],["TENSION MOYENNE","VAVG = VIN · (2D − 1)",f(vo,3)+" V"],["COURANT RÉSISTIF","I = VAVG / RL",f(vo/R*1000,2)+" mA"],["PUISSANCE CHARGE","P = VAVG² / RL",f(vo*vo/R,3)+" W"]];
  }else{
   const n=.5;vo=vin*D/(1-D)*n;topology="FLYBACK · rapport Np/Ns = 2 (hypothèse)";
   description="Approximation idéale du flyback en CCM : VOUT ≈ (Ns/Np)·VIN·D/(1−D). Le rapport de spires est fixé ici à Np/Ns=2, à titre d'hypothèse pédagogique.";
   formula=[["RAPPORT CYCLIQUE","D = TON / T",f(D*100,1)+" %"],["RAPPORT DE SPires","Ns / Np",f(n,2)],["TENSION APPROCHÉE","VOUT ≈ (Ns/Np)·VIN·D/(1−D)",f(vo)+" V"],["PUISSANCE CHARGE","P = VOUT² / RL",f(vo*vo/R,3)+" W"]];
  }
  const i=vo/R,p=vo*i;
  return result([["VIN",f(vin)+" V","Tension d'entrée"],["VOUT",f(vo)+" V","Valeur moyenne idéale"],["IOUT",f(i*1000,2)+" mA","Courant de charge résistive"],["POUT",f(p,3)+" W","Puissance moyenne résistive"]],topology,description,formula,{vo,i,p,D});
 }
 if(kind==="signals"){
  const freq=v.frequency,R=v.load*1000,C=v.cap*1e-6,fc=1/(2*Math.PI*R*C),tau=R*C;
  let gain,phase,desc,formulas,tag;
  if(exp==="rlc"||exp==="fourier"){
   const L=10e-3,fr=1/(2*Math.PI*Math.sqrt(L*C)),Q=Math.sqrt(L/C)/R,z=freq/fr;
   gain=(z/Q)/Math.sqrt((1-z*z)**2+(z/Q)**2);phase=Math.atan2(1-z*z,z/Q)*180/Math.PI;tag="RÉPONSE RLC SÉRIE";
   desc="Réponse fréquentielle normalisée d'un RLC série mesurée sur la résistance. L'inductance est fixée à 10 mH ; la résonance dépend de L et C.";
   formulas=[["RÉSONANCE","f0 = 1 / (2π√LC)",f(fr,1)+" Hz"],["FACTEUR DE QUALITÉ","Q = (1/R)√(L/C)",f(Q,3)],["GAIN NORMALISÉ","|H| = 1 / √((1−r²)²+(r/Q)²)",f(gain,4)],["PHASE","φ = −atan2(r/Q, 1−r²)",f(phase,1)+"°"]];
  }else if(exp==="generator"){
   gain=1;phase=0;tag="GÉNÉRATEUR DE FONCTIONS";desc="Le générateur fournit un signal périodique. La forme d'onde est affichée à l'oscilloscope ; l'amplitude correspond au paramètre V.";
   formulas=[["PÉRIODE","T = 1 / f",f(1/freq*1000,3)+" ms"],["PULSATION","ω = 2πf",f(2*Math.PI*freq,1)+" rad/s"],["VALEUR EFFICACE SINUS","VRMS = VPK / √2",f(v.vcc/Math.sqrt(2))+" V"],["CRÊTE À CRÊTE","VPP = 2 · VPK",f(2*v.vcc)+" V"]];
  }else{
   gain=1/Math.sqrt(1+(freq/fc)**2);phase=-Math.atan(freq/fc)*180/Math.PI;tag="FILTRE RC PASSE-BAS";
   desc="Filtre RC du premier ordre : le gain diminue au-delà de fc et la phase tend vers −90°. Le modèle suppose une source idéale et une charge infinie.";
   formulas=[["CONSTANTE DE TEMPS","τ = R · C",f(tau*1000,3)+" ms"],["FRÉQUENCE DE COUPURE","fc = 1 / (2πRC)",f(fc,2)+" Hz"],["GAIN","|H| = 1 / √(1+(f/fc)²)",f(gain,4)],["PHASE","φ = −atan(f/fc)",f(phase,1)+"°"]];
  }
  return result([["FRÉQUENCE",f(freq,0)+" Hz","Fréquence d'entrée"],["F COUPURE",f(fc,1)+" Hz","Référence RC"],["GAIN",f(gain,3),"Amplitude normalisée"],["PHASE",f(phase,1)+"°","Déphasage"],],tag,desc,formulas,{fc,gain,phase,tau});
 }
 const r1=v.rb*1000,r2=v.rc*1000,rl=v.load*1000;
 if(exp==="rl"){
  const L=10e-3,R=r1+r2,t=1/(v.frequency||1),tau=L/R,i=v.vcc/R*(1-Math.exp(-t/tau)),vl=v.vcc*Math.exp(-t/tau);
  return result([["VIN",f(v.vcc)+" V","Échelon d'entrée"],["TAU",f(tau*1000,3)+" ms","Constante de temps"],["IL(t)",f(i*1000,3)+" mA","Courant inductance"],["VL(t)",f(vl,3)+" V","Tension inductance"]],"RÉPONSE RL","Réponse à un échelon d'un circuit RL série. L'inductance est fixée à 10 mH ; le courant croît exponentiellement vers VIN/R.",[["CONSTANTE DE TEMPS","τ = L / R",f(tau*1000,3)+" ms"],["COURANT","i(t) = VIN/R · (1 − e^(−t/τ))",f(i*1000,3)+" mA"],["TENSION BOBINE","vL(t) = VIN · e^(−t/τ)",f(vl,3)+" V"],["COURANT FINAL","I∞ = VIN / R",f(v.vcc/R*1000,3)+" mA"]],{i,vo:vl,tau});
 }
 if(exp==="resonance"){
  const C=v.cap*1e-6,L=10e-3,R=r1+r2,fr=1/(2*Math.PI*Math.sqrt(L*C)),Q=Math.sqrt(L/C)/R;
  return result([["F0",f(fr,1)+" Hz","Fréquence de résonance"],["Q",f(Q,3),"Facteur de qualité série"],["BANDWIDTH",f(fr/Q,1)+" Hz","Largeur de bande −3 dB"],["L",f(L*1000,1)+" mH","Inductance hypothétique"]],"RÉSONANCE RLC","Résonance d'un RLC série. L'inductance est fixée à 10 mH et la résistance série est estimée à partir de R1+R2.",[["FRÉQUENCE PROPRE","f0 = 1 / (2π√LC)",f(fr,2)+" Hz"],["FACTEUR DE QUALITÉ","Q = (1/R)√(L/C)",f(Q,3)],["BANDE PASSANTE","Δf = f0 / Q",f(fr/Q,2)+" Hz"],["PULSATION","ω0 = 1 / √(LC)",f(2*Math.PI*fr,1)+" rad/s"]],{fc:fr,gain:Q});
 }
 if(exp==="rc"){
  const C=v.cap*1e-6,tau=(r1+r2)*C, t=1/(v.frequency||1),vc=v.vcc*(1-Math.exp(-t/tau));
  return result([["VIN",f(v.vcc)+" V","Échelon d'entrée"],["TAU",f(tau*1000,3)+" ms","Constante de temps"],["VC(t)",f(vc,3)+" V","Tension condensateur"],["T/TAU",f(t/tau,3),"Temps normalisé"]],"CHARGE RC","Réponse à un échelon dans un circuit RC série, évaluée à t=1/f avec la fréquence comme base temporelle.",[["CONSTANTE DE TEMPS","τ = R · C",f(tau*1000,3)+" ms"],["CHARGE","VC(t) = VIN · (1 − e^(−t/τ))",f(vc,3)+" V"],["COURANT INITIAL","I(0+) = VIN / R",f(v.vcc/(r1+r2)*1000,3)+" mA"],["TEMPS 63,2 %","t = τ",f(tau*1000,3)+" ms"],],{vo:vc,tau});
 }
 const parallel=r2*rl/(r2+rl),vo=v.vcc*parallel/(r1+parallel),i=vo/rl,rth=r1*parallel/(r1+parallel);
 return result([["VIN",f(v.vcc)+" V","Tension d'entrée"],["VOUT",f(vo)+" V","Tension sur la charge"],["IOUT",f(i*1000,3)+" mA","Courant dans RL"],["RTH",f(rth,1)+" Ω","Résistance de Thévenin"]],"DIVISEUR CHARGÉ","La charge RL est en parallèle avec R2. Le calcul tient compte de son effet sur la tension de sortie.",[["ÉQUIVALENT PARALLÈLE","R2' = R2 ∥ RL",f(parallel,2)+" Ω"],["TENSION DE SORTIE","VOUT = VIN · R2'/(R1+R2')",f(vo,3)+" V"],["COURANT DE CHARGE","IL = VOUT / RL",f(i*1000,3)+" mA"],["THÉVENIN","RTH = R1 ∥ R2 ∥ RL",f(rth,2)+" Ω"]],{vo,i});
}
window.ElectronicsPhysics={solve};
})();