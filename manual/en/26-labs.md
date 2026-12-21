# Virtual lab

In a note choose Markdown > Virtual Lab, or use Insert on the format bar. Choose one of the nine experiments. You can also put any of these blocks on lines of their own outside lists and quotes. Both live preview modes work. Expand the tip above a setup for an experiment to try.

````markdown
```lab pendulum
```

```lab circuit
```

```lab titration
```

```lab collision
```

```lab incline
```

```lab rc
```

```lab spring
```

```lab slits
```

```lab piston
```
````

## Record and restore

- Moving equipment, changing a setting or pressing Record changes the note. Press Enter or leave a number field to apply it. The setup and up to 100 measurements live in the block as JSON and work offline. Record an instant to revisit it in a timed experiment. Playback alone and unfinished wires are temporary.
- Restore setup on a row brings back the settings and equipment positions for that run. Reset setup in the header returns to the initial experiment. Both keep the records. Use the bin to remove a row. The usual Undo command works.
- Insert Markdown table adds a static copy below the block labeled Simulated data. Select a column to [analyze the readings](02-editing.md). Editing this table leaves the lab unchanged. PDF and LaTeX exports include the recorded readings, or calculated values for the current setup if you have yet to record any.
- Edit source in the upper right reveals the block. Move the cursor outside to hide the source. If the data or version is invalid, try Undo or File History. Emptying the block between the fences also removes the records.
- Try the exercises under 31 Virtual lab and 32 Physics labs in File > Open Sandbox. Copy any notes you want to keep to your own folder before leaving.

## Simple pendulums

Drag the bobs or enter starting angles between −85° and 85°, measured from the downward vertical, positive to the right. Set each length and the shared gravitational acceleration. Release both, pause, change playback speed or return to the start. Each period appears after a full cycle. Record becomes available once every moving bob has completed a cycle. A bob at zero stays at rest.

Both start from rest and follow $\ddot\theta = -(g/L)\sin\theta$ without damping. The traces show the angle divided by its starting value. Playback speed affects only how fast you watch. A run stops after ten cycles of the slower bob. Compare each period with the small-angle estimate $T_0=2\pi\sqrt{L/g}$.

## DC circuits

1. Drag a battery, resistor, lamp, switch, ammeter or voltmeter onto the board, or click a component to add it. Circuit templates replace the board with a series, parallel, voltage and current measurement, or empty setup.
2. Drag the lower right corner of the board or enter its width and height to make room. Zoom and Fit width affect the current view. The board size stays with the setup.
3. Click two terminals in turn or drag between them. Several wires can share a terminal. Crossings do not make connections. Escape cancels a pending connection.
4. Wires follow components as you drag and route around other parts. Drag a wire into open space to pin its route. Move the dot to adjust the route, or click the dot to release it. Clear all pins restores automatic routing for all wires. Clicking a line segment removes the whole wire.
5. Double-click a battery to edit its voltage, or a resistor or lamp to edit its resistance. Press Enter to apply. Select a component to rotate or remove it. Click a switch to toggle it. You can also use Tab to focus, arrow keys to move, Enter to operate and Delete to remove.
6. The selected component's voltage $U$ (V), current $I$ (mA) and power $P$ (mW) appear at the bottom. Voltage is the red terminal potential minus the blue. Current is positive from red to blue. Negative power means delivery. Record saves these readings and the whole circuit, including pinned routes.

Batteries are ideal voltage sources. Lamps have fixed resistance. Connect the ideal zero-resistance ammeter in series and the infinite-resistance voltmeter in parallel. Floating voltages appear as a dash. Resolve shorts, inconsistent sources or indeterminate branch currents before recording. A board holds up to 24 components and 64 wires.

## Acid–base titration

Choose an acid and a base, set both concentrations and enter the initial volume in the flask. The burette starts with base. Choose Swap acid and base to dispense acid into base instead. Each solution keeps its concentration. Changing solutions, initial conditions or direction restarts the titration.

- Choose hydrochloric, nitric, sulfuric, acetic or formic acid. Bases include sodium hydroxide, potassium hydroxide, aqueous ammonia and aqueous methylamine.
- Compare the indicator's transition range with the steep part of the curve. Choose phenolphthalein, bromothymol blue, methyl orange, methyl red, bromocresol green, phenol red or thymolphthalein. A weak acid with a weak base may have no clear color endpoint.
- Drag the flask or burette sideways to align the mouth and tip. Hold the tap and drag farther right to increase flow. Release to stop. You can also add 5 mL, 1 mL or one drop (0.05 mL) at a time and back up one drop. Restart titration returns only the added volume to zero.
- Judge by color hides the curve and pH. Mark endpoint saves the reading and reveals the results. Shading marks the indicator range. The dashed line marks equivalence. Endpoint error is the volume added minus the equivalence volume. A positive value means you overshot.
- The model assumes ideal solutions, instantaneous mixing and 25 °C. It includes dilution, water autoionization, weak acid and base equilibria and the second dissociation of sulfuric acid. Equivalence for sulfuric acid means full neutralization, requiring two moles of any of these bases per mole of acid. Colors are illustrative. Adjust concentrations if the equivalence volume exceeds the 50 mL burette capacity.

## Air track collisions

Drag the 0.4 m carts and gates G1 and G2 along a horizontal, frictionless 5 m track. Use the left and right arrow keys for 5 cm steps. Set each mass (0.1–5 kg) and initial velocity (−3 to +3 m/s, positive to the right). Choose Elastic, Stick or a coefficient of restitution e between 0 and 1. Launch and scrub the timeline, or jump to the instant just after contact. Each gate shows the last cart center to pass, the time and the signed velocity. Playback ends at the first track end, at rest or after 30 s. Record at any time to save that instant.

**Try it.** Keep both masses at 1 kg, launch A at 1 m/s toward stationary B and record at impact (2 s). Repeat with Stick. Elastic impact transfers A’s velocity to B. Sticking gives both carts 0.5 m/s and reduces kinetic energy from 0.50 J to 0.25 J. Total momentum stays at 1 kg·m/s and the center of mass moves at 0.5 m/s in both runs. Watch B reach G2 at 3 s and 4 s respectively.

## Friction on an incline

Drag the blue handle to set the tilt (0–60°) and the block to set the distance to the finish line (0.25–3 m). Set the mass (0.1–10 kg) and friction coefficients (0 ≤ μₖ ≤ μₛ ≤ 1). The block starts from rest under gravity (9.81 m/s²), the normal force and dry friction. Drag the time slider to inspect the motion up to the finish or through 2 s of rest. Switch between the force diagram and the distance–time plot. Record a trial to save the readings and playback position.

With μₛ = 0.5 and μₖ = 0.3, raise the ramp from 20° to 30°. At 20° a 1 kg block stays still with 3.36 N of friction, below the 4.61 N limit. Beyond θc = arctan μₛ ≈ 26.565° it slides. At 30° expect N ≈ 8.50 N, f ≈ 2.55 N, and 2 m in 1.303 s. Check that 2x/t² agrees with (mg sin θ − f)/m ≈ 2.36 m/s². Increase only μₖ and check which readings change.

## RC charge and discharge

Drag the resistor slider or enter the supply voltage (1 to 24 V), resistance (1 to 100 kΩ) and capacitance (10 to 1000 μF). The ideal series circuit has a time constant τ = RC. Five seconds of playback covers 5 τ. Drag the time cursor on either curve or press **1 τ**. The dotted parts show later predictions. Record to save both the capacitor voltage and signed current. Positive current enters the upper plate.

Try **Charge from zero** and **Discharge from full** with 6 V, 10 kΩ and 100 μF. At 1 τ (1 s), expect 3.79 V when charging and 2.21 V when discharging. Click the A/B switch on the diagram during a run. The new trace starts at the previous capacitor voltage, even as current changes direction. Changing R or C restarts the current trace from its initial voltage. Changing supply voltage prepares a new empty or full capacitor.

## Spring oscillator

Select Vertical or Horizontal. Drag the mass or enter an initial displacement (±0.3 m) from equilibrium. Positive points down or right. Set the initial velocity (±1.5 m/s), mass (0.1 to 2 kg), spring constant (5 to 80 N/m) and gravity (0 to 20 m/s²). Start runs for three periods. Drag the graph or time slider, step by a quarter period or record the current instant.

The ideal spring has no damping. The solid trace is displacement divided by amplitude, the dashed trace velocity divided by peak speed. Potential energy includes gravity and is zero at equilibrium. With 0.5 kg and 20 N/m, the vertical equilibrium lies 24.53 cm below natural length at 9.81 m/s². Switch to horizontal. Static stretch drops to zero while the period stays at 0.9935 s.

## Slit diffraction and interference

Choose a single or double slit, drag the screen along the rail and move the probe across the ruler. Compare normalized intensity I/I₀ with the bright and dark bands. Set wavelength λ (400–700 nm), slit width a (0.02–0.15 mm), center spacing d (0.16–0.50 mm for two slits) and screen distance L (0.5–4 m). The dashed single-slit envelope and fringe period use coherent monochromatic light in the small-angle far-field limit. The ruler expands to fit the first diffraction minima. In photon mode, add detections in batches. The same settings and count reproduce the same sample. Moving the probe preserves it, while changing the optics clears it.

Try λ = 500 nm, L = 2 m, a = 0.10 mm and d = 0.25 mm. The two-slit period is 4.00 mm, with dark bands at x = ±2 mm. Switch to one slit and locate the first minima at ±10 mm for a central width of 20.00 mm. Double L and check which lengths double.

## Gas piston and p-V diagram

Set the starting volume (0.5–4 L), pressure (20–500 kPa) and temperature (150–600 K) for a fixed amount of monatomic ideal gas. Drag the piston vertically, move the heat control left to remove heat or right to supply heat, or enter the final volume. At fixed volume the piston locks and the endpoint is a pressure. A reversible adiabatic process disables heating. The volume and pressure limits apply throughout. The dashed line marks the starting height of the current stage.

Choose isobaric, isochoric, isothermal or adiabatic before adding a stage. **Add stage** starts the next process at the current endpoint. **Previous stage** returns to the preceding stage for editing. A path holds up to 12 stages. Each measurement saves the full path and reports the final state and cumulative energy transfers.

All processes are quasistatic, with $\gamma=5/3$, $\Delta U=\frac32\Delta(pV)=Q+W$ and $W=-\int p\,dV$. The gas gains heat for positive $Q$. Compression gives positive work on the gas. Try expanding from 1 L to 3 L at 100 kPa. You should see $W=-200$ J and $Q=500$ J. **Example cycle** encloses 100 J clockwise, with $W=-100$ J, $Q=100$ J and $\Delta U=0$ over the cycle.
