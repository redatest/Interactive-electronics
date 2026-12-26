# Interactive Electronics Laboratory

A browser-based electronics learning and simulation environment. Built as a static application for GitHub Pages.

## Simulation models

The shared physics module uses SI units internally and exposes transparent first-order educational models. Implemented relationships include BJT DC operating regions, a long-channel MOSFET approximation, ideal CCM Buck/Boost relationships, an ideal bipolar H-bridge average, an explicitly assumed Flyback turns ratio, first-order RC/RL transients, a loaded divider and series-RLC frequency response. The plotted characteristic families are analytical teaching curves. Device parasitics, switching losses, magnetic saturation, thermal networks, tolerances and validated SPICE convergence are not implemented.

## Modules
- BJT: switch, biasing, common-emitter, characteristic curves, emitter follower and inductive loads.
- MOSFET: switching, operating regions, characteristics, PWM and thermal exploration.
- Power electronics: H-bridge, Buck, Boost and Flyback learning benches.
- Signals: function generator, RC filtering, RLC and frequency analysis.
- Passive networks: loaded divider and transient circuit studies.
- Virtual instruments: oscilloscope, DMM and signal generator.
- Guided learning, engineering challenges and fault-diagnosis exercises.
- 2D PCB workbench: grid-based component placement, manual orthogonal copper tracks, undo and JSON layout export.

## Interactive circuit workbench

The free-form workbench provides a 2D breadboard-style canvas with draggable DC sources, resistors, Shockley diodes/LEDs and ground. Component terminals can be connected with wires; the connection graph is converted to a SPICE-like netlist and solved using the MNA DC operating-point engine. Component values can be edited, parts rotated or removed, and the generated netlist inspected. Animated wire highlights are enabled only when the solved network carries non-zero branch current; they are a visual cue, not a branch-resolved current-density simulation. The current component set is limited to DC sources, resistors, diodes and ground; capacitors, inductors, transient analysis, interactive oscilloscope probes and automatic breadboard contact rows are not yet implemented.

## SPICE-like DC solver

The SPICE workbench includes a modified nodal analysis (MNA) operating-point solver for resistors, independent DC voltage/current sources and Shockley diodes. Diode operating points are solved iteratively with Newton-Raphson. Supported DC syntax: `Rname n+ n- value`, `Vname n+ n- value`, `Iname n+ n- value`, `Dname n+ n- model`, `.model name D(IS=... N=...)`, `.op`. A separate linear transient engine supports R/C/L and independent DC sources with `.tran step stop`, using backward-Euler integration and node-voltage traces. Engineering suffixes include `k`, `meg`, `m`, `u`, `n` and `p`. The DC solver is an educational subset, not a complete SPICE engine. The separate transient engine currently supports linear R/C/L networks with independent DC sources only; AC analysis, switching waveforms, nonlinear transient devices, BJT/MOSFET compact models, dependent sources, subcircuits and advanced convergence controls are not implemented.

## Run locally
Open `index.html` in a modern browser. No build step or backend is required. The application loads `physics.js` before `app.js`.

## Model verification
Run the built-in model checks with Node.js (no third-party packages):

```bash
node tests/physics.test.cjs
node tests/spice.test.cjs
```

The regression suite currently exercises 23 experiment configurations and checks finite outputs plus Buck, Boost and divider invariants. The SPICE regression suite checks nodal analysis, branch current and nonlinear diode convergence. The transient regression suite checks RC charging and RL current rise with backward-Euler integration. These tests verify numerical consistency, not laboratory-grade accuracy.

## Deployment
Every push to `main` is published through GitHub Actions to GitHub Pages.

> Educational models are intentionally simplified. Values are calculated in-browser and are not a substitute for a validated SPICE simulation or laboratory measurements. Automatic PCB routing, design-rule checking (DRC), Gerber manufacturing export and 3D board inspection are not implemented. The PCB module currently provides manual 2D placement and track drawing only. The SPICE-like MNA solver is limited to DC operating-point analysis; the separate transient engine supports linear R/C/L networks with independent DC sources using backward-Euler integration. Switching waveforms, nonlinear transient devices and AC analysis are not yet implemented.
