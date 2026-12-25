const assert=require("node:assert/strict");
global.window=global;
require("../spice.js");
const basic=ElectronicsSpice.solve(`V1 in 0 10
R1 in out 1k
R2 out 0 1k
.op`);
assert.ok(Math.abs(basic.nodes.out-5)<1e-8);
assert.ok(Math.abs(basic.branches.find(x=>x.name==="R1").current-.005)<1e-8);
const diode=ElectronicsSpice.solve(`V1 in 0 5
R1 in out 1k
D1 out 0 D
.model D D(IS=1e-14 N=1)
.op`);
assert.ok(diode.nodes.out>0.5 && diode.nodes.out<1.0);
assert.ok(diode.iterations<100);
console.log("PASS: DC MNA, resistor divider, diode Newton-Raphson");
