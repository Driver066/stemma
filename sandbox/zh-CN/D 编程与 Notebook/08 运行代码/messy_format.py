import math
def kinetic_energy(m,v):
  return 0.5*m*v**2
values=[ (1,2),(3 ,4) ]
for m,v in values :
    print( m,v,kinetic_energy(m,v) )
