// Plot widgets build their own DOM outside React. Draw the controls in the
// button's color so font fallback cannot substitute emoji or wrap pause bars.
const paths = {
  play: 'M4 2.5Q4 1.6 4.8 2L14 7.4Q15 8 14 8.6L4.8 14Q4 14.4 4 13.5Z',
  pause: 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z',
  reset: 'M2 2v4h4M2 6a6 6 0 1 1 .6 5',
  add: 'M2 8h12M8 2v12',
  remove: 'M3 3l10 10M13 3L3 13'
}

export function setPlotIcon(button: HTMLButtonElement, name: keyof typeof paths, title: string): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const size = name === 'add' || name === 'remove' ? '12' : '14'
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('width', size)
  svg.setAttribute('height', size)
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', paths[name])
  if (name === 'play' || name === 'pause') {
    path.setAttribute('fill', 'currentColor')
  } else {
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '1.5')
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
  }
  svg.append(path)
  button.replaceChildren(svg)
  button.title = title
  button.setAttribute('aria-label', title)
}
