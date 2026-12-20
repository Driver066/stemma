/** Retain small nonzero measurements while suppressing roundoff at a turning point. */
export function fixedReading(value: number, decimals = 3) {
  const magnitude = Math.abs(value)
  if (magnitude < 1e-14) return (0).toFixed(decimals)
  if (magnitude < 10 ** -decimals) return value.toExponential(2)
  return value.toFixed(decimals)
}
