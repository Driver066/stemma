# Virtual lab

In a note choose Markdown > Virtual Lab, or use Insert on the format bar. Choose an experiment. You can also put any of these blocks on lines of their own outside lists and quotes. Both live preview modes work. Expand the tip above a setup for an experiment to try.

````markdown
```lab transform
```

```lab pendulum
```

```lab circuit
```

```lab series
```

```lab secant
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

```lab projectile
```

```lab rolling
```

```lab phasor
```

```lab field
```

```lab induction
```

```lab standing
```

```lab photoelectric
```
````

## Record and restore

- Moving equipment, changing a setting or pressing Record changes the note. Press Enter or leave a number field to apply it. The setup and up to 100 measurements live in the block as JSON and work offline. Record an instant to revisit it in a timed experiment. Playback alone and unfinished wires are temporary.
- Restore setup on a row brings back the settings and equipment positions for that run. Reset setup in the header returns to the initial experiment. Both keep the records. Use the bin to remove a row. The usual Undo command works.
- Insert Markdown table adds a static copy below the block labeled Simulated data. Select a column to [analyze the readings](02-editing.md). Editing this table leaves the lab unchanged. PDF and LaTeX exports include the recorded readings, or calculated values for the current setup if you have yet to record any.
- Edit source in the upper right reveals the block. Move the cursor outside to hide the source. If the data or version is invalid, try Undo or File History. Emptying the block between the fences also removes the records.
- Choose File > Open Sandbox and open **C Chemistry and labs**. Try the exercises in 31 Virtual lab, 32 Physics labs and 33 Motion, fields and waves. Copy any notes you want to keep to your own folder before leaving.

## Functions and transformations

Select a base function in `lab transform`. The two colors show the original and the result $g$. The four readouts describe $g$ on its real domain. Open circles mark excluded points. The dashed asymptotes are vertical or horizontal. The graph samples a finite window and skips unresolved oscillations and values beyond numerical precision.

- **Transform** sends $P=(u,f(u))$ to $Q=(c+u/b,a f(u)+d)$. Drag P to trace the correspondence, or drag Q to translate the graph. Enter $a,b$ with magnitudes from 0.1 to 5. Negative signs reflect the graph. Set $c,d,u$ between −10 and 10. Use the zoom controls to inspect a point outside the initial window.
- **Compose** evaluates $h(u)$ first and then $f(h(u))$. Swap the functions with $u=-2$. Squaring a real square root requires $u\ge 0$, while the square root of a square gives $|u|$.
- **Inverse** reflects the restricted graph in $y=x$. Pick a half-axis for the square and absolute value functions. Sine uses $[-\pi/2,\pi/2]$. Selecting a branch here has no effect on equation solving.

Try the comparisons in the sandbox under **B Math and plots > 17 Plotting**. For your own rational formulas, use [Analyze Rational Function](09-symbolic.md).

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

## Sequences and series

Choose a geometric sequence, a p-series, an alternating p-series or the recurrence $a_{n+1}=r a_n+b$. Drag across either graph, use the arrow buttons or set **Index n** from 0 to 200. Both graphs follow the same index. The first point is $a_0$, so $S_n$ adds up $n+1$ terms. Change **Plot range** to inspect a longer stretch.

With $p=1$, compare the harmonic and alternating harmonic series. Both have $a_n\to0$. Only the alternating sum converges. The verdict uses the parameters of the infinite sequence. For a convergent geometric series the lab shows the size of the remainder $R_n$ after $S_n$. For convergent p-series and alternating p-series it gives an upper bound. The symbols $\zeta(p)$ and $\eta(p)$ denote their respective sums. Parameters round to five decimal places. Try the comparisons in the sandbox under **B Math and plots > 20 Upper-level math**.

## Secants and limits

Choose a function and set a base point $a$. Drag either probe or press **h ÷ 10** to approach $a$ from both sides. Both probes use the same positive step $h$ from 0.00001 to 4. Turn off **Zoom with h** to keep the horizontal scale fixed. Compare the slopes $[f(a+h)-f(a)]/h$ and $[f(a-h)-f(a)]/(-h)$ with the dashed tangent when it exists.

- For $(x^2-1)/(x-1)$ at 1 both sides approach 2. The open circle marks a missing function value. Neither secant has a base point. At 0 on $|x|$, both slopes exist but disagree, and the jump example has unequal one-sided function limits.
- For $s(t)=12t-2t^2$, time is in seconds relative to a reference instant and position in meters. The two slopes are average velocities. Compare them at $a=3$ with the instantaneous velocity.
- **Custom expression** takes a single arithmetic expression in $x$, such as `x^3-x` or `\sin(x)/x`. Press Enter to apply. Custom readings are numerical samples subject to rounding. A dash marks an unavailable reading. The lab leaves limits and derivatives unanalysed for these expressions.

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

## Projectile motion

Drag the launcher to set the height (0–5 m) and the arrow tip to set the speed (1–10 m/s) and angle (0–90°). Move the basket center along the ground (0–15 m). Turn off Prediction before aiming, then fire and record the landing. A point ball lands in the basket when its signed offset Δx = R − basket position lies between −0.50 and +0.50 m. The model ignores air resistance and uses g = 9.81 m/s².

Launch horizontally at 8 m/s from 4.905 m while dropping the second ball. Both land at 1.000 s and the first travels 8.000 m. Slow down or scrub through the x(t) and y(t) graphs, then change only the speed. Which graph changes? Choose Equal heights and compare 30° with its complement 60°. At 8 m/s both ranges are 5.650 m, with flight times of 0.815 s and 1.412 s.

## Rolling race and slipping

Drag any body to set a common starting distance of 1–3 m. Move the dot in the magnified view to trace a point on each rim. A thin hoop, solid disk and solid sphere start from rest on one uniform 5–45° ramp. Each has radius 0.10 m and mass 0.1–5 kg. Set 0 ≤ μₖ ≤ μₛ ≤ 1. The simulation ignores air drag and rolling resistance. Scrub or show the finishes. Each row freezes as that body arrives. Select a body to record its elapsed time, center speed v, rim speed ωR relative to the center, translational and rotational kinetic energies, and heat from friction.

**Try it.** At 30° over 2 m, with 1 kg each, μₛ = 0.40 and μₖ = 0.12, the sphere, disk and hoop arrive at 1.0685, 1.1060 and 1.2771 s. The hoop splits 9.81 J equally between translation and rotation. Lower μₛ to 0.20. Only the hoop slips from release, reaching the line at 1.0146 s with v = 3.942 m/s and ωR = 1.034 m/s. Its energies are 7.771 J and 0.535 J. Where did 1.504 J go?

## Unit circle and phasors

Drag on the unit circle to change the initial phase $\varphi$ at the current time. Drag the time graph to follow the same rotation through time. Switch between degrees and radians to see why a quarter turn is $\pi/2$ radians. It spans an arc of length $\pi/2$ on the unit circle. Angular velocity $\omega$ always uses rad/s. Negative values turn clockwise. In radian fields you can type multiples of π such as `pi`, `2π` or `-π/2`.

At angle $\theta=\omega t+\varphi$ the point on the unit circle is $(\cos\theta,\sin\theta)$. Multiply both coordinates by the amplitude $A$ to get the real and imaginary parts of $z=Ae^{i\theta}$. The vertical projection gives the wave $A\sin(\omega t+\varphi)$.

**Try it.** Reset the setup, set $A=2$ and $\varphi=0^\circ$, and record at $t=0$. Turn on **Complex multiplication** and choose $i$. The product starts at $2i$. Advance a quarter period. At 0.5 s, $z$ reaches $2i$ and $iz$ reaches $-2$. Try $1+i$ to rotate by 45° and scale by $\sqrt{2}$.

To graph the derivative, set $\omega=2$ rad/s, modulus $r=2$ and rotation $\alpha=90^\circ$. With $t$ in seconds, $dz/dt=i\omega z=2iz$. The multiplier $w=re^{i\alpha}=2i$ gives exactly this curve. Drag the time graph. Where the original sine wave peaks, what is the imaginary part of $wz$?

## Point charges & electric field

Drag sources A and B or probe P, use the arrow keys for 0.01 m steps, or enter coordinates (x ±3 m, y ±1.5 m) and charges (±10 nC). A zero source charge turns it off. The fixed point charges are in vacuum with k = 8.99 × 10⁹ N·m²/C² and V = 0 at infinity. The probe samples the field without changing it. Arrows show direction, with positive angles counterclockwise from +x. A probe on an active source cannot record a reading.

Compare the midpoint of the default dipole (E = 17.98 N/C, V = 0) with Like charges (E = 0, V = 17.98 V). Turn on equipotentials to locate the dipole’s zero-potential line. Select Single charge and change Probe x from 1 to 2 m. E drops from 8.99 to 2.2475 N/C and V from 8.99 to 4.495 V. Set Probe charge to −1 nC. Its 2.2475 nN force now points along −x while the field still points along +x.

## Induction and magnetic braking

Drag the magnet through a coil or pull the frame out of the shaded field. You can also scrub either graph. The position ($-20$ to $20$ cm) is measured from the coil centre or field edge. Set the physical speed (0–40 cm/s) separately from playback speed. Pausing shows an instant of the pass. Set the speed to zero for a stationary object. Reverse motion or flip the field and predict the sign before checking the current. Positive current is counterclockwise viewed from the right end of the coil or from the front of the frame.

The magnet is an axial point dipole. The coil has a 5 cm radius and 1–100 turns. The field setting (0.01–1 T) is the peak mean field through the coil, or the uniform field on the left of the single-turn 10 cm square frame. The ideal edge model uses zero slope at exact contact. Resistance (0.1–100 Ω) is for the whole circuit. The model ignores self-inductance. The slotted plate option represents interrupted eddy currents qualitatively by quadrupling effective resistance.

**Try this.** Centre the frame at $x=0$ with 0.5 T pointing out of the page, 10 cm/s to the right and 1 Ω. Expect 5 mV, 5 mA, a force of $-0.25$ mN and 0.025 mW of heating. Opening the circuit leaves the emf unchanged but stops the current and braking. At fixed speed, compare $-Fv$ with $I^2R$.

## Standing waves

Drag the right support to set the length (1 to 3 m). The left end is fixed. Choose a fixed or free right end and set the wave speed (15 to 30 m/s). Sweep the frequency (0.5 to 45 Hz) along the scale. The control snaps near allowed modes. The three numbered buttons tune to the first three. At 2 m and 20 m/s, try 5, 10 and 15 Hz with both ends fixed. Free the right end and compare 2.5, 7.5 and 12.5 Hz.

This is a normal-mode test for an ideal uniform string. The trial shape is $\sin(kx)$ with $k=2\pi f/v$. The fixed end needs zero displacement and the free end needs zero slope. An unmatched trial appears as a dashed curve with the mismatch as a percentage of peak displacement or slope. Playback waits for a match. The model omits forced motion and damping.

With a match, slide the probe on the ruler to a node (circle) or antinode (diamond). Compare local amplitude to peak amplitude, $A(x)/A$. At 10 Hz with both ends fixed in the example, the ratios at 0.5 m and 1 m are 1 and 0. Scrub or advance a quarter period. Playback shows four cycles at half a cycle per second. Recorded time uses physical seconds.

## Photoelectric effect and stopping voltage

Choose a metal cathode and drag f (300–1800 THz) and the reverse bias magnitude Uᵣ (0–6 V). Set incident power from 0 to 100 µW. Switch between Kₘₐₓ–f and I–Uᵣ. The dashed extrapolation has intercept −Φ, where Φ is the work function. Below threshold or in darkness, there is no stopping measurement. The model uses monochromatic light, illustrative clean-surface work functions, 1% quantum yield above threshold and a uniform distribution of normal kinetic energies from 0 to Kₘₐₓ. This last assumption makes the current fall linearly with reverse voltage. Particle motion is slowed and counts are illustrative.

With sodium at 800 THz, 10 µW and zero bias, expect about 1.8865 × 10¹³ photons/s, 30.225 nA and 1.029 V stopping voltage. Double the power to 20 µW. The current rises to 60.450 nA while the stopping voltage stays fixed. Try 1.03 V reverse bias, then reset it to zero and lower the frequency to 500 THz. Both give zero current for different reasons. Compare the electron motion.
