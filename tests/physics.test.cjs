const assert = require("node:assert/strict");
global.window = global;
require("../physics.js");
const models = {
  bjt: ["switch","bias","amplifier","curves","follower","inductive"],
  mosfet: ["switch","regions","curves","pwm","thermal"],
  power: ["hbridge","buck","boost","flyback"],
  signals: ["generator","rc","rlc","fourier"],
  passives: ["divider","rc","rl","resonance"]
};
const values = {vcc:12,rb:4.7,rbase:4700,rc:330,beta:120,vin:1.2,frequency:1000,duty:50,load:1000,cap:10,gate:5};
let count = 0;
for (const [kind, experiments] of Object.entries(models)) {
  for (const experiment of experiments) {
    const result = ElectronicsPhysics.solve(kind, experiment, {...values});
    assert.equal(result.meters.length, 4, kind + "/" + experiment + " meters");
    assert.equal(result.formula.length, 4, kind + "/" + experiment + " equations");
    assert.ok(result.state, kind + "/" + experiment + " state");
    for (const meter of result.meters) {
      assert.ok(!meter.some(value => /NaN|Infinity/.test(String(value))), kind + "/" + experiment + " finite values");
    }
    count++;
  }
}
const buck = ElectronicsPhysics.solve("power","buck",values).vals.vo;
const boost = ElectronicsPhysics.solve("power","boost",values).vals.vo;
assert.equal(buck, 6);
assert.equal(boost, 24);
const divider = ElectronicsPhysics.solve("passives","divider",values).vals.vo;
assert.ok(divider > 0 && divider < values.vcc);
console.log("PASS: " + count + " experiment models + topology invariants");
