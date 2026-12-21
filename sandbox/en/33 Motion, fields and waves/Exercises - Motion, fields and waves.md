Keep both requested records in the same experiment. Other trials can stay in the table. Reset setup keeps the records. Check your readings afterwards in [[Guide - Motion, fields and waves]].

> [!exercise] Same range, different times %%re /^(?:"records":\[)?\{"kind":"projectile"(?=.*"height":0[,}])(?=.*"speed":8[,}])(?=.*"angle":30[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"projectile"(?=.*"height":0[,}])(?=.*"speed":8[,}])(?=.*"angle":60[,}])/m%%
> Choose Equal heights. Keep the launch speed at 8 m/s. Fire at 30° and record, then choose Complement and repeat at 60°. Compare flight times. Why do the two shots travel the same distance?

```lab projectile
```

> [!exercise] Can a hoop beat a sphere? %%re /^(?:"records":\[)?\{"kind":"rolling"(?=.*"selected":"hoop"[,}])(?=.*"angle":30[,}])(?=.*"distance":2[,}])(?=.*"mass":1[,}])(?=.*"muK":0\.12[,}])(?=.*"muS":0\.4[,}])(?=.*"time":1\.277\d*[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"rolling"(?=.*"selected":"hoop"[,}])(?=.*"angle":30[,}])(?=.*"distance":2[,}])(?=.*"mass":1[,}])(?=.*"muK":0\.12[,}])(?=.*"muS":0\.2[,}])(?=.*"time":1\.106\d*[,}])/m%%
> Use the hoop on a 30° slope with a 2 m run and mass 1 kg. Keep μₖ at 0.12. Set μₛ to 0.40, click Show finishes and record. Repeat with μₛ at 0.20. Compare v and ωR to decide whether the winner rolled without slipping.

```lab rolling
```

> [!exercise] Zero field or zero potential? %%re /^(?:"records":\[)?\{"kind":"field"(?=.*"ax":-1[,}])(?=.*"ay":0[,}])(?=.*"bx":1[,}])(?=.*"by":0[,}])(?=.*"qa":1[,}])(?=.*"px":0[,}])(?=.*"py":0[,}])(?=.*"qb":-1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"field"(?=.*"ax":-1[,}])(?=.*"ay":0[,}])(?=.*"bx":1[,}])(?=.*"by":0[,}])(?=.*"qa":1[,}])(?=.*"px":0[,}])(?=.*"py":0[,}])(?=.*"qb":1[,}])/m%%
> Choose Dipole. Record with the probe at the origin. Then choose Like charges and record the same midpoint. Check the arrows and the potential. Which quantity cancels in each case?

```lab field
```

> [!exercise] What survives an open circuit? %%re /^(?:"records":\[)?\{"kind":"induction"(?=.*"scene":"frame"[,}])(?=.*"x":0[,}])(?=.*"speed":10[,}])(?=.*"field":0\.5[,}])(?=.*"resistance":1[,}])(?=.*"flipped":false[,}])(?=.*"reverse":false[,}])(?=.*"slotted":false[,}])(?=.*"open":false[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"induction"(?=.*"scene":"frame"[,}])(?=.*"x":0[,}])(?=.*"speed":10[,}])(?=.*"field":0\.5[,}])(?=.*"resistance":1[,}])(?=.*"flipped":false[,}])(?=.*"reverse":false[,}])(?=.*"slotted":false[,}])(?=.*"open":true[,}])/m%%
> Select Frame at a field edge. Keep the frame centered at 0 cm, moving right at 10 cm/s in 0.5 T out of the page with 1 Ω resistance. Record the closed loop. Check Open circuit and record again. Which of EMF, current and drag remain?

```lab induction
```

> [!exercise] What changes at a free end? %%re /^(?:"records":\[)?\{"kind":"standing"(?=.*"length":2[,}])(?=.*"speed":20[,}])(?=.*"free":false[,}])(?=.*"frequency":5[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"standing"(?=.*"length":2[,}])(?=.*"speed":20[,}])(?=.*"free":true[,}])(?=.*"frequency":2\.5[,}])/m%%
> Set the string to 2 m and the wave speed to 20 m/s. With both ends fixed, choose mode 1 and record. Change the right end to Free. Select mode 1 again and record. Move the probe to the right end to test for a node or antinode.

```lab standing
```

> [!exercise] Does brighter light eject faster electrons? %%re /^(?:"records":\[)?\{"kind":"photoelectric"(?=.*"metal":"Na"[,}])(?=.*"frequency":800[,}])(?=.*"reverse":0[,}])(?=.*"power":10[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"photoelectric"(?=.*"metal":"Na"[,}])(?=.*"frequency":800[,}])(?=.*"reverse":0[,}])(?=.*"power":20[,}])/m%%
> Use sodium at 800 THz with zero reverse voltage. Record at 10 µW and 20 µW. Compare the current and stopping voltage. Then raise the reverse voltage to 1.03 V and observe the electrons.

```lab photoelectric
```

> [!exercise] What does multiplying by i do to the wave? %%re /^(?:"records":\[)?\{"kind":"phasor"(?=.*"amplitude":2[,}])(?=.*"phase":0[,}])(?=.*"time":0[,}])(?=.*"multiply":false[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"phasor"(?=.*"amplitude":2[,}])(?=.*"phase":0[,}])(?=.*"time":0[,}])(?=.*"multiply":true[,}])(?=.*"scale":1[,}])(?=.*"rotation":1\.570(?:79\d*|8)[,}])/m%%
> Reset the setup. Set A to 2 and φ to 0°. Record at t = 0 with Complex multiplication off. Turn it on, choose i and record again. How far did the point rotate? Compare the imaginary parts of z and iz at t = 0 and after a quarter period.

```lab phasor
```
