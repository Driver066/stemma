## Change one condition at a time

In live preview, predict what will change. Keep both requested records in the same setup. Reset setup keeps earlier records. Use the circular arrow in a row to restore a run.

> [!exercise] Same range, different times %%re /^(?:"records":\[)?\{"kind":"projectile"(?=.*"height":0[,}])(?=.*"speed":8[,}])(?=.*"angle":30[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"projectile"(?=.*"height":0[,}])(?=.*"speed":8[,}])(?=.*"angle":60[,}])/m%%
> Choose Equal heights. Keep the launch speed at 8 m/s. Fire at 30° and record, then choose Complement and repeat at 60°. Compare flight times. Why do the two shots travel the same distance?
>
> > [!tip]- Check your readings and try another change
> > Both ranges are about 5.65 m. Flight times are 0.815 s and 1.412 s. Will complementary angles still work on a raised platform?

```lab projectile
```

> [!exercise] Can a hoop beat a sphere? %%re /^(?:"records":\[)?\{"kind":"rolling"(?=.*"selected":"hoop"[,}])(?=.*"angle":30[,}])(?=.*"distance":2[,}])(?=.*"mass":1[,}])(?=.*"muK":0\.12[,}])(?=.*"muS":0\.4[,}])(?=.*"time":1\.277\d*[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"rolling"(?=.*"selected":"hoop"[,}])(?=.*"angle":30[,}])(?=.*"distance":2[,}])(?=.*"mass":1[,}])(?=.*"muK":0\.12[,}])(?=.*"muS":0\.2[,}])(?=.*"time":1\.106\d*[,}])/m%%
> Use the hoop on a 30° slope with a 2 m run and mass 1 kg. Keep μₖ at 0.12. Set μₛ to 0.40, click Show finishes and record. Repeat with μₛ at 0.20. Compare v and ωR to decide whether the winner rolled without slipping.
>
> > [!tip]- Check your readings and try another change
> > First the sphere wins, then the slipping hoop. Where did the hoop’s missing 1.504 J of mechanical energy go?

```lab rolling
```

## Optional · Electric fields and induction

> [!exercise] Zero field or zero potential? %%re /^(?:"records":\[)?\{"kind":"field"(?=.*"ax":-1[,}])(?=.*"ay":0[,}])(?=.*"bx":1[,}])(?=.*"by":0[,}])(?=.*"qa":1[,}])(?=.*"px":0[,}])(?=.*"py":0[,}])(?=.*"qb":-1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"field"(?=.*"ax":-1[,}])(?=.*"ay":0[,}])(?=.*"bx":1[,}])(?=.*"by":0[,}])(?=.*"qa":1[,}])(?=.*"px":0[,}])(?=.*"py":0[,}])(?=.*"qb":1[,}])/m%% %%optional%%
> Choose Dipole. Record with the probe at the origin. Then choose Like charges and record the same midpoint. Check the arrows and the potential. Which quantity cancels in each case?
>
> > [!tip]- Check your readings and try another change
> > First the potential vanishes at the midpoint, then the field does. How does reversing the probe charge affect the field and force?

```lab field
```

> [!exercise] What survives an open circuit? %%re /^(?:"records":\[)?\{"kind":"induction"(?=.*"scene":"frame"[,}])(?=.*"x":0[,}])(?=.*"speed":10[,}])(?=.*"field":0\.5[,}])(?=.*"resistance":1[,}])(?=.*"flipped":false[,}])(?=.*"reverse":false[,}])(?=.*"slotted":false[,}])(?=.*"open":false[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"induction"(?=.*"scene":"frame"[,}])(?=.*"x":0[,}])(?=.*"speed":10[,}])(?=.*"field":0\.5[,}])(?=.*"resistance":1[,}])(?=.*"flipped":false[,}])(?=.*"reverse":false[,}])(?=.*"slotted":false[,}])(?=.*"open":true[,}])/m%% %%optional%%
> Select Frame at a field edge. Keep the frame centered at 0 cm, moving right at 10 cm/s in 0.5 T out of the page with 1 Ω resistance. Record the closed loop. Check Open circuit and record again. Which of EMF, current and drag remain?
>
> > [!tip]- Check your readings and try another change
> > EMF stays at 5 mV. Current falls from 5 mA to zero. Which way does the braking force point if you reverse motion?

```lab induction
```

## Optional · Waves, the photoelectric effect and phasors

> [!exercise] What changes at a free end? %%re /^(?:"records":\[)?\{"kind":"standing"(?=.*"length":2[,}])(?=.*"speed":20[,}])(?=.*"free":false[,}])(?=.*"frequency":5[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"standing"(?=.*"length":2[,}])(?=.*"speed":20[,}])(?=.*"free":true[,}])(?=.*"frequency":2\.5[,}])/m%% %%optional%%
> Set the string to 2 m and the wave speed to 20 m/s. With both ends fixed, choose mode 1 and record. Change the right end to Free. Select mode 1 again and record. Move the probe to the right end to test for a node or antinode.
>
> > [!tip]- Check your readings and try another change
> > The fundamental drops from 5 Hz to 2.5 Hz. Are even harmonics allowed with one free end?

```lab standing
```

> [!exercise] Does brighter light eject faster electrons? %%re /^(?:"records":\[)?\{"kind":"photoelectric"(?=.*"metal":"Na"[,}])(?=.*"frequency":800[,}])(?=.*"reverse":0[,}])(?=.*"power":10[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"photoelectric"(?=.*"metal":"Na"[,}])(?=.*"frequency":800[,}])(?=.*"reverse":0[,}])(?=.*"power":20[,}])/m%% %%optional%%
> Use sodium at 800 THz with zero reverse voltage. Record at 10 µW and 20 µW. Compare the current and stopping voltage. Then raise the reverse voltage to 1.03 V and observe the electrons.
>
> > [!tip]- Check your readings and try another change
> > Current rises from 30.225 nA to 60.450 nA. Stopping voltage stays near 1.029 V. With zinc, can more power compensate for insufficient frequency?

```lab photoelectric
```

> [!exercise] What does multiplying by i do to the wave? %%re /^(?:"records":\[)?\{"kind":"phasor"(?=.*"amplitude":2[,}])(?=.*"phase":0[,}])(?=.*"time":0[,}])(?=.*"multiply":false[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"phasor"(?=.*"amplitude":2[,}])(?=.*"phase":0[,}])(?=.*"time":0[,}])(?=.*"multiply":true[,}])(?=.*"scale":1[,}])(?=.*"rotation":1\.570(?:79\d*|8)[,}])/m%% %%optional%%
> Reset the setup. Set A to 2 and φ to 0°. Record at t = 0 with Complex multiplication off. Turn it on, choose i and record again. How far did the point rotate? Compare the imaginary parts of z and iz at t = 0 and after a quarter period.
>
> > [!tip]- Check your readings and try another change
> > The point rotates 90° counterclockwise. The imaginary part goes from 0 to 2 at t = 0. After a quarter period it goes from 2 to 0. What would multiplying by i twice do to the wave?

```lab phasor
```

## Optional · Predict the landing point

Explore without a progress check. Turn off Prediction, keep the height at 4.905 m and angle at 0°, and set speed to 6 m/s. Move the basket to your predicted landing point and fire. The orange ball drops from rest at the same instant. Which lands first?

```lab projectile
```

> [!tip]- Check after firing
> Both balls land after 1 s. The launched ball travels 6 m. Change only the speed to hit a basket 8 m away in the same time.

## Optional · Reverse the motion

Explore without a progress check. Drag the magnet through the coil. At the center the flux linkage peaks. What is the EMF? Keeping the position fixed, choose Reverse motion. Repeat 5 cm from the center.

```lab induction
```

Dragging selects a position. Readings use the specified speed. Set it to zero for a stationary magnet. The slotted plate uses equivalent resistance to show a trend. Actual braking depends on slot shape and material.
