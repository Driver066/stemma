## Collisions and friction

In live preview, make a prediction, try it on the apparatus below each question and click Record. The circular arrow in a row restores that setup.

> [!exercise] A collision that sticks %%re /^(?:"records":\[)?\{"kind":"collision"(?=.*"massA":1[,}])(?=.*"massB":1[,}])(?=.*"velocityA":1[,}])(?=.*"velocityB":0[,}])(?=.*"restitution":0[,}])(?=.*"time":2[,}])/m%%
> Keep the default positions. With both cars at 1 kg, send A at 1 m/s toward B at rest. Choose Stick, jump to impact and record. What happens to momentum and kinetic energy?
>
> > [!tip]- Check your result
> > Both cars move at 0.5 m/s and total momentum stays constant. Where did 0.25 J of kinetic energy go? Try elastic impact with G1 between A and B and G2 beyond B to compare speeds.

```lab collision
```

> [!exercise] Find the slip threshold %%re /^(?:"records":\[)?\{"kind":"incline"(?=.*"angle":30[,}])(?=.*"muS":0\.5[,}])(?=.*"muK":0\.3[,}])/m%%
> Keep static friction at 0.50 and kinetic friction at 0.30. Raise the ramp slowly until the block is about to slip. Then enter 30°, release and record the acceleration.
>
> > [!tip]- Check your result
> > The threshold is about 26.57° and the acceleration at 30° is about 2.36 m/s². Will reducing kinetic friction alone change the threshold?

```lab incline
```

## Optional · Charging, oscillations, light and heat

> [!exercise] One time constant %%re /^(?:"records":\[)?\{"kind":"rc"(?=.*"source":6[,}])(?=.*"resistance":10[,}])(?=.*"capacitance":100[,}])(?=.*"initial":0[,}])(?=.*"charging":true[,}])(?=.*"time":1[,}])/m%% %%optional%%
> Charge from zero with 6 V, 10 kΩ and 100 μF. Click 1 τ and record. Switch to discharge. Which reading changes sign immediately?
>
> > [!tip]- Check your result
> > At 1 τ the voltage is about 3.79 V. When you switch, the capacitor voltage stays continuous and the current reverses.

```lab rc
```

> [!exercise] Rotate the spring %%re /^(?:"records":\[)?\{"kind":"spring"(?=.*"vertical":false[,}])(?=.*"mass":0\.5[,}])(?=.*"stiffness":20[,}])/m%% %%optional%%
> Record the vertical setup. Keep the mass at 0.50 kg and the spring constant at 20 N/m. Switch to horizontal and record again. Compare the periods and equilibrium offsets.
>
> > [!tip]- Check your result
> > Both periods are about 0.993 s. The offset goes from about 24.53 cm to zero.

```lab spring
```

> [!exercise] Block one slit %%re /^(?:"records":\[)?\{"kind":"slits"(?=.*"mode":"single"[,}])(?=.*"width":0\.1[,}])(?=.*"distance":2[,}])(?=.*"wavelength":500[,}])/m%% %%optional%%
> Use 500 nm light and a screen 2 m away. Measure fringe spacing for slits 0.25 mm apart. Switch to a single slit of width 0.10 mm and record. Find the first minimum on each side with the probe.
>
> > [!tip]- Check your result
> > Each minimum is 10 mm from the center. Move the screen farther away, compare the spacing and the central peak width, then watch individual detections accumulate.

```lab slits
```

> [!exercise] Check the sign of work %%re /^(?:"records":\[)?\{"kind":"piston"(?=.*"pressure":100[,}])(?=.*"volume":1[,}])(?=.*"process":"isobaric"[,}])(?=.*"path":""[,}])(?=.*"end":3[,}])/m%% %%optional%%
> Start at 100 kPa and 1 L. Expand to 3 L at constant pressure and record the work done on the gas. Open the example cycle. Which energy change returns to zero?
>
> > [!tip]- Check your result
> > The work done on the gas is −200 J. Try expanding from 1 L to 2 L at constant temperature and at constant pressure. Compare the areas under the curves.

```lab piston
```
