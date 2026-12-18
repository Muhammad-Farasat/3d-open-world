import { Game, rates, gravNames } from './game'
export const el = (id: string) => document.getElementById(id)!
export const input = (id: string) => el(id) as HTMLInputElement
const paths = [
  'M3 17q14 1 14-14M3 21Q22 22 21 3M3 13Q13 13 13 3M8 13v8m4-10 4 8m-2-13 7 3',
  'M12 2v20M6 8l6-6 6 6M6 16l6 6 6-6M2 12h20',
  'M4 7a10 10 0 1 1-1 8M3 2v6h6m3-2v7l5 2',
  'M3 7l8-5-2 8-6 2zm10-4 8 4-4 6-6-2zm-10 11 7-2 2 10-9-5zm10 0 8-2v6l-7 4z',
  'M14 2a6 10 14 1 0 .01 0M6 3a6 10 14 0 0-2 16M10 12h12l-4-4m4 4-4 4',
  'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10',
]
let prev = ''
export function hud(g: Game) {
  const n = g.power,
    i = n - 1
  const data = [
    [Math.round(g.degrees) + '°', g.degrees / 180, 'LMB Fold / drag|RMB Unfold|Wheel Angle'],
    [
      gravNames[g.gravMode] + ' · ' + (g.gravity / 16).toFixed(1) + ' g',
      g.gravity / 42,
      'LMB Apply|E Mode|Wheel Strength|RMB Reset',
    ],
    [
      g.rate === 0 ? 'Frozen' : g.rate < 0 ? 'Rewinding' : g.rate + '×',
      (g.rateIndex + 1) / rates.length,
      'LMB ' + (g.rate === 1 ? 'Use' : 'Resume') + '|Wheel Rate|E Rewind|RMB Normal',
    ],
    [Math.round(g.force * 100) + '%', g.force / 2, 'LMB Fracture|Wheel Spread|RMB Rebuild'],
    [
      g.portals.linked ? 'Linked' : 'Gate ' + (g.portals.next + 1),
      g.radius / 4,
      'LMB Place|Wheel Size|RMB Clear',
    ],
    [
      g.distance + ' m',
      g.distance / 30,
      g.held
        ? 'LMB Throw|RMB Suspend|Q/E Rotate|X Copy|Wheel Move|Shift+Wheel Scale'
        : 'LMB Grab|Wheel Distance',
    ],
  ][i]
  const state = n + data.join() + g.player.fly + g.portals.next
  if (prev !== state) {
    prev = state
    el('number').textContent = '0' + n + ' / ' + data[0]
    el('name').textContent = ['World Bend', 'Gravity', 'Time', 'Fracture', 'Portals', 'Object Grip'][i]
    el('glyph').innerHTML = '<svg viewBox="0 0 24 24"><path d="' + paths[i] + '"/></svg>'
    ;(el('meter').firstElementChild as HTMLElement).style.width = Number(data[1]) * 100 + '%'
    el('hint').innerHTML = String(data[2])
      .split('|')
      .concat(g.held ? [] : ['1–6 Powers', 'F ' + (g.player.fly ? 'Walk' : 'Fly')])
      .map((s) => {
        const [key, ...words] = s.split(' ')
        return '<span><kbd>' + key + '</kbd>' + words.join(' ') + '</span>'
      })
      .join('')
    el('fly').hidden = !g.player.fly
    el('fly').textContent = 'Free flight'
  }
  if (n >= 4) {
    const hit = g.ray(n === 6)
    el('aim').classList.toggle('target', !!(n === 6 ? hit?.actor : n === 4 ? hit?.structure : hit))
  } else el('aim').classList.remove('target')
}
