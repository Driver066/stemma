/**
 * What the pomodoro timer draws of the focus sessions finished: a tree for
 * each, in a row for today and in small groves for the days of the week,
 * and squares as on a calendar for the weeks before, darker for more
 * minutes. Nothing here draws: it lays out, from the log of sessions.
 */

import { dayBefore } from './timer'

/** The last seven days, oldest first, ending with `today`. */
export function weekDays(today: string): string[] {
  return Array.from({ length: 7 }, (_, index) => dayBefore(today, 6 - index))
}

/** The day of the week of a date, 0 for Sunday. */
export function weekdayOf(day: string): number {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12).getDay()
}

/**
 * The days of the last `weeks` weeks as columns, Sunday at the top, as a
 * calendar of squares shows them: the last column is the week of `today`,
 * and holds null for the days after it.
 */
export function squareWeeks(today: string, weeks: number): (string | null)[][] {
  const lastSunday = dayBefore(today, weekdayOf(today))
  const columns: (string | null)[][] = []
  for (let week = weeks - 1; week >= 0; week--) {
    const sunday = dayBefore(lastSunday, week * 7)
    columns.push(Array.from({ length: 7 }, (_, index) => {
      const day = dayBefore(sunday, -index)
      return day > today ? null : day
    }))
  }
  return columns
}

/** How dark a day's square is, from 0 (no focus) to 4, by the minutes of focus that day. */
export function squareLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0
  if (minutes <= 30) return 1
  if (minutes <= 75) return 2
  if (minutes <= 150) return 3
  return 4
}

/** How big a session's tree grows, by its minutes: a usual 25 minutes is 1, and the longest are half as big again. */
export function treeScale(minutes: number): number {
  return 0.75 + Math.min(1, Math.max(0, minutes) / 100)
}

export interface TreePlace {
  x: number
  /** The row, 0 for the front one; rows behind are higher, smaller and paler. */
  row: number
}

/**
 * Where the trees of a day stand across a strip `width` wide: one row while
 * they fit `room` apart, then rows behind it, each a little narrower. The
 * last places are the newest trees, in the front row.
 */
export function forestPlaces(count: number, width: number, room: number): TreePlace[] {
  if (count <= 0) return []
  const perRow = Math.max(1, Math.floor(width / room))
  const rows = Math.ceil(count / perRow)
  const places: TreePlace[] = []
  // The rows behind are full and hold the oldest trees; the front row holds the rest, the newest.
  for (let row = rows - 1; row >= 0; row--) {
    const take = row > 0 ? perRow : count - perRow * (rows - 1)
    const gap = Math.min(room, width / take)
    // Rows behind stand between the trees in front of them.
    const shift = row % 2 === 1 ? gap / 2 : 0
    const start = Math.max(gap / 2, Math.min(width - gap / 2 - gap * (take - 1), width / 2 - (gap * (take - 1)) / 2 + shift))
    for (let index = 0; index < take; index++) places.push({ x: start + index * gap, row })
  }
  return places
}

/** Leave room for the canopies, with taller trees alternating with smaller
 * ones. After eight trees the grove grows in depth instead of shrinking. */
export function forestTrees(minutes: readonly number[], width: number) {
  const strip = width - 20
  const room = Math.min(65, strip / Math.min(8, Math.max(1, minutes.length)))
  const places = forestPlaces(minutes.length, strip, room)
  const back = Math.max(3, places[0]?.row ?? 0)
  return places.map(({ x, row }, index) => {
    const depth = row / back
    const size = [1.08, 0.68, 0.9, 0.63][index % 4] * treeScale(minutes[index])
    return {
      x: 10 + x,
      lift: depth * 40,
      height: room * Math.min(1.16, size) * (1 - depth * 0.48),
      opacity: 1 - depth * 0.56
    }
  })
}
