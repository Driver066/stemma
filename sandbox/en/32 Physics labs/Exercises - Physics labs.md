Read [[Guide - Physics labs]] first. Each question has its own apparatus. Choose Record to save a run.

> [!exercise] A collision that sticks %%re /^(?:"records":\[)?\{"kind":"collision"(?=.*"massA":1[,}])(?=.*"massB":1[,}])(?=.*"velocityA":1[,}])(?=.*"velocityB":0[,}])(?=.*"restitution":0[,}])(?=.*"time":2[,}])/m%%
> Keep the default positions and both masses at 1 kg. Start A at 1 m/s with B at rest. Choose Stick, jump to impact and record. Compare the two 0.5 m/s readings. Where did 0.25 J of kinetic energy go?

```lab collision
```

> [!exercise] Find the slip threshold %%re /^(?:"records":\[)?\{"kind":"incline"(?=.*"angle":30[,}])(?=.*"muS":0\.5[,}])(?=.*"muK":0\.3[,}])/m%%
> Raise the ramp slowly until the block would slip. With static friction 0.50 and kinetic friction 0.30, set the angle to 30°, release and record. Check the critical angle (26.57°) and acceleration (about 2.36 m/s²).

```lab incline
```

> [!exercise] One time constant %%re /^(?:"records":\[)?\{"kind":"rc"(?=.*"source":6[,}])(?=.*"resistance":10[,}])(?=.*"capacitance":100[,}])(?=.*"initial":0[,}])(?=.*"charging":true[,}])(?=.*"time":1[,}])/m%%
> Charge from zero with 6 V, 10 kΩ and 100 μF. Click 1 τ and record the voltage (about 3.79 V). Then switch to discharge. Which reading changes sign immediately?

```lab rc
```

> [!exercise] Rotate the spring %%re /^(?:"records":\[)?\{"kind":"spring"(?=.*"vertical":false[,}])(?=.*"mass":0\.5[,}])(?=.*"stiffness":20[,}])/m%%
> Record the vertical setup. Keep the mass at 0.50 kg and stiffness at 20 N/m. Switch to horizontal and record again. Compare both periods (about 0.993 s) and the equilibrium offsets (24.53 cm and zero).

```lab spring
```

> [!exercise] Block one slit %%re /^(?:"records":\[)?\{"kind":"slits"(?=.*"mode":"single"[,}])(?=.*"width":0\.1[,}])(?=.*"distance":2[,}])(?=.*"wavelength":500[,}])/m%%
> With 500 nm light and a screen 2 m away, measure the fringe spacing for two slits 0.25 mm apart. Switch to a single slit of width 0.10 mm and record. The first minima should be 10 mm on either side of center. Check with the probe.

```lab slits
```

> [!exercise] Check the sign of work %%re /^(?:"records":\[)?\{"kind":"piston"(?=.*"pressure":100[,}])(?=.*"volume":1[,}])(?=.*"process":"isobaric"[,}])(?=.*"path":""[,}])(?=.*"end":3[,}])/m%%
> Start at 100 kPa and 1 L. Keep the pressure constant, expand to 3 L and record. Check that work on the gas is −200 J. Open the example cycle and see which energy change returns to zero.

```lab piston
```
