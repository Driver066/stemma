# Virtual lab

In a note choose Markdown > Virtual Lab, or use Insert on the format bar. Choose a pendulum, DC circuit or titration. You can also put any of these blocks on lines of their own outside lists and quotes. Both live preview modes work. Expand the tip above a setup for an experiment to try.

````markdown
```lab pendulum
```

```lab circuit
```

```lab titration
```
````

## Record and restore

- Moving equipment, changing a setting or pressing Record changes the note. Press Enter or leave a number field to apply it. The setup and up to 100 measurements live in the block as JSON and work offline. Playback position and unfinished wires are temporary.
- Restore setup on a row brings back the settings and equipment positions for that run. Reset setup in the header returns to the initial experiment. Both keep the records. Use the bin to remove a row. The usual Undo command works.
- Insert Markdown table adds a static copy below the block labeled Simulated data. Select a column to [analyze the readings](02-editing.md). Editing this table leaves the lab unchanged. PDF and LaTeX exports include the recorded readings, or calculated values for the current setup if you have yet to record any.
- Edit source in the upper right reveals the block. Move the cursor outside to hide the source. If the data or version is invalid, try Undo or File History. Emptying the block between the fences also removes the records.
- Try the exercises under 31 Virtual lab in File > Open Sandbox. Copy any notes you want to keep to your own folder before leaving.

## Simple pendulums

Drag the bobs or enter starting angles between −85° and 85°, measured from the downward vertical, positive to the right. Set each length and the shared gravitational acceleration. Release both, pause, change playback speed or return to the start. Each period appears after a full cycle. Record becomes available once every moving bob has completed a cycle. A bob at zero stays at rest.

Both start from rest and follow $\ddot\theta = -(g/L)\sin\theta$ without damping. The traces show the angle divided by its starting value. Playback speed affects only how fast you watch. A run stops after ten cycles of the slower bob. Compare each period with the small-angle estimate $T_0=2\pi\sqrt{L/g}$.

## DC circuits

1. Drag a battery, resistor, lamp, switch, ammeter or voltmeter onto the board, or click a component to add it. Circuit templates replace the board with a series, parallel, voltage and current measurement, or empty setup.
2. Click two terminals in turn or drag between them. Several wires can share a terminal. Crossings do not make connections. Click a wire to remove it. Escape cancels a pending connection.
3. Wires follow components as you drag. Select a component to rotate it, remove it or set its voltage or resistance. Click a switch to toggle it. You can also use Tab to focus, arrow keys to move, Enter to operate and Delete to remove.
4. The bottom row shows voltage, current and power for the selected component. Record saves these readings and the whole circuit. Voltage is the red terminal potential minus the blue. Current is positive from red to blue. Negative power means delivery.

Batteries are ideal voltage sources. Lamps have fixed resistance. Connect the ideal zero-resistance ammeter in series and the infinite-resistance voltmeter in parallel. Floating voltages appear as a dash. Resolve shorts, inconsistent sources or indeterminate branch currents before recording. A board holds up to 24 components and 64 wires.

## Acid–base titration

Choose hydrochloric or acetic acid in the flask. Set its concentration and volume and the NaOH concentration in the burette. Changing any of these initial conditions restarts the titration. Pick phenolphthalein, bromothymol blue or methyl orange and check its transition range.

- Drag the flask or burette sideways to align the mouth and tip. Hold the tap and drag farther right to increase flow. Release to stop. You can also add 5 mL, 1 mL or one drop (0.05 mL) at a time and back up one drop. Restart titration returns only the added volume to zero.
- Judge by color hides the curve and pH. Mark endpoint saves the reading and reveals the results. Shading marks the indicator range. The dashed line marks equivalence. Endpoint error is the volume added minus the equivalence volume. A positive value means you overshot.
- The model assumes ideal solutions, instantaneous mixing and 25 °C. It includes dilution, water autoionization and acetic acid equilibrium ($K_a=1.8\times10^{-5}$). Colors are illustrative. Adjust concentrations if the equivalence volume exceeds the 50 mL burette capacity.
