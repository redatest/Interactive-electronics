const assert=require("node:assert/strict");
global.window=global;require("../transient.js");
const rc=ElectronicsTransient.solve(`V1 in 0 5
R1 in out 1k
C1 out 0 1u
.tran 10u 5m`);
const end=rc.traces.out.at(-1).v;
assert.ok(end>4.9&&end<=5.001,"RC reaches DC final value");
assert.ok(rc.traces.out[10].v>0,"RC charging curve rises");
const rl=ElectronicsTransient.solve(`V1 in 0 10
R1 in out 10
L1 out 0 10m
.tran 100u 10m`);
assert.ok(rl.branches.L1.at(-1).current>0.5,"RL current rises");
console.log("PASS: backward-Euler RC/RL transient analysis");