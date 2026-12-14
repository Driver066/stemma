// Theme palettes for the mockup screenshots (not part of the app yet).

export type Vars = Record<string, string>
export interface Variant { vars: Vars; extra?: string }
export interface Theme { id: string; name: string; light?: Variant; dark?: Variant }

const icons = (c: string[]): Vars => {
  const names = ['blue', 'teal', 'yellow', 'orange', 'purple', 'green', 'red', 'pink', 'gray']
  return Object.fromEntries(names.map((n, i) => [`--icon-${n}`, c[i]]))
}
const syntax = (comment: string, keyword: string, string: string, number: string, fn: string, type: string): Vars => ({
  '--syntax-comment': comment,
  '--syntax-keyword': keyword,
  '--syntax-string': string,
  '--syntax-number': number,
  '--syntax-function': fn,
  '--syntax-type': type
})
const textColors = (c: string[]): Vars => {
  const names = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'gray']
  return Object.fromEntries(names.map((n, i) => [`--color-${n}`, c[i]]))
}
const heads = (h1: string, h2: string, h3: string, h4: string): Vars => ({
  '--h1-color': h1,
  '--h2-color': h2,
  '--h3-color': h3,
  '--h4-color': h4
})

const SERIF = "'Iowan Old Style', Charter, 'Bitstream Charter', 'Songti SC', 'Source Han Serif SC', 'Noto Serif CJK SC', serif"

export const THEMES: Theme[] = [
  { id: 'default', name: 'Stemma 默认', light: { vars: {} }, dark: { vars: {} } },
  {
    id: 'paper',
    name: '纸墨（Flexoki）',
    light: {
      vars: {
        '--chrome': '#F2F0E5', '--surface': '#FFFCF0', '--border': '#E6E4D9', '--border-strong': '#CECDC3',
        '--text': '#100F0F', '--text-muted': '#6F6E69', '--text-faint': '#B7B5AC', '--accent': '#205EA6',
        '--danger': '#AF3029', '--hover': 'rgba(16,15,15,0.05)', '--active': 'rgba(16,15,15,0.09)',
        '--selection': 'rgba(32,94,166,0.18)', '--highlight': 'rgba(208,162,21,0.32)', '--banner': '#FAEEC6',
        ...syntax('#878580', '#66800B', '#24837B', '#5E409D', '#BC5215', '#AD8301'),
        ...icons(['#205EA6', '#24837B', '#AD8301', '#BC5215', '#5E409D', '#66800B', '#AF3029', '#A02F6F', '#6F6E69']),
        ...textColors(['#AF3029', '#BC5215', '#AD8301', '#66800B', '#205EA6', '#5E409D', '#A02F6F', '#6F6E69']),
        ...heads('#100F0F', '#AF3029', '#100F0F', '#403E3C'),
        '--font-prose': SERIF
      }
    },
    dark: {
      vars: {
        '--chrome': '#1C1B1A', '--surface': '#100F0F', '--border': '#282726', '--border-strong': '#403E3C',
        '--text': '#CECDC3', '--text-muted': '#878580', '--text-faint': '#575653', '--accent': '#4385BE',
        '--danger': '#D14D41', '--hover': 'rgba(206,205,195,0.06)', '--active': 'rgba(206,205,195,0.1)',
        '--selection': 'rgba(67,133,190,0.3)', '--highlight': 'rgba(208,162,21,0.28)', '--banner': '#3A2D04',
        ...syntax('#878580', '#879A39', '#3AA99F', '#8B7EC8', '#DA702C', '#D0A215'),
        ...icons(['#4385BE', '#3AA99F', '#D0A215', '#DA702C', '#8B7EC8', '#879A39', '#D14D41', '#CE5D97', '#878580']),
        ...textColors(['#D14D41', '#DA702C', '#D0A215', '#879A39', '#4385BE', '#8B7EC8', '#CE5D97', '#878580']),
        ...heads('#E6E4D9', '#D14D41', '#CECDC3', '#B7B5AC'),
        '--font-prose': SERIF
      }
    }
  },
  {
    id: 'glacier',
    name: '冰川 / 星夜（照你的 Obsidian）',
    light: {
      vars: {
        '--chrome': '#d3e5e8', '--surface': '#e7f3f5', '--border': '#c0d5d8', '--border-strong': '#a0b9bd',
        '--text': '#083a3f', '--text-muted': '#497175', '--text-faint': '#8aa7ab', '--accent': '#0080b8',
        '--danger': '#b23a3f', '--hover': 'rgba(8,58,63,0.06)', '--active': 'rgba(8,58,63,0.1)',
        '--selection': 'rgba(31,158,173,0.25)', '--highlight': 'rgba(240,214,60,0.5)', '--banner': '#f1edc4',
        ...syntax('#5f8387', '#57368b', '#0b722c', '#9a6a10', '#2c49a4', '#1e7f86'),
        ...icons(['#2c49a4', '#1f8a96', '#8f7a10', '#a8661a', '#6a44b0', '#0b722c', '#9a474b', '#b0449f', '#5f8387']),
        ...textColors(['#b23a3f', '#a8661a', '#8f7a10', '#0b722c', '#2c49a4', '#6a44b0', '#b0449f', '#5f8387']),
        ...heads('#0b6e7a', '#1f8fa0', '#2c49a4', '#57368b'),
        '--italic-color': '#8261ED',
        '--math-color': '#0d4f57'
      }
    },
    dark: {
      vars: {
        '--chrome': '#18121d', '--surface': '#110a16', '--border': '#2b2331', '--border-strong': '#493d51',
        '--text': '#ead9f2', '--text-muted': '#a68db0', '--text-faint': '#6c5a75', '--accent': '#00b3ff',
        '--danger': '#e85879', '--hover': 'rgba(243,208,255,0.06)', '--active': 'rgba(243,208,255,0.1)',
        '--selection': 'rgba(181,82,224,0.32)', '--highlight': 'rgba(245,222,33,0.25)', '--banner': '#33282a',
        ...syntax('#76647f', '#c279f5', '#6bbf75', '#e68f5c', '#8a98f0', '#82c5e6'),
        ...icons(['#8a98f0', '#82c5e6', '#e6cf3a', '#e68f5c', '#c279f5', '#6bbf75', '#e85879', '#eea4f9', '#8e7897']),
        ...textColors(['#e85879', '#e68f5c', '#e6cf3a', '#6bbf75', '#8a98f0', '#c279f5', '#eea4f9', '#8e7897']),
        ...heads('#d8a4ff', '#bc9bff', '#98caff', '#f597b8'),
        '--bold-color': '#F64605',
        '--italic-color': '#F7F006',
        '--math-color': '#d9ccff'
      }
    }
  },
  {
    id: 'catppuccin',
    name: 'Catppuccin（Latte / Mocha）',
    light: {
      vars: {
        '--chrome': '#e6e9ef', '--surface': '#eff1f5', '--border': '#ccd0da', '--border-strong': '#bcc0cc',
        '--text': '#4c4f69', '--text-muted': '#6c6f85', '--text-faint': '#9ca0b0', '--accent': '#8839ef',
        '--danger': '#d20f39', '--hover': 'rgba(76,79,105,0.06)', '--active': 'rgba(76,79,105,0.1)',
        '--selection': 'rgba(136,57,239,0.18)', '--highlight': 'rgba(223,142,29,0.3)', '--banner': '#f5e6cc',
        ...syntax('#7c7f93', '#8839ef', '#40a02b', '#fe640b', '#1e66f5', '#df8e1d'),
        ...icons(['#1e66f5', '#179299', '#df8e1d', '#fe640b', '#8839ef', '#40a02b', '#d20f39', '#ea76cb', '#8c8fa1']),
        ...textColors(['#d20f39', '#fe640b', '#df8e1d', '#40a02b', '#1e66f5', '#8839ef', '#ea76cb', '#7c7f93']),
        ...heads('#d20f39', '#fe640b', '#40a02b', '#209fb5'),
        '--bold-color': '#e64553',
        '--italic-color': '#8839ef',
        '--math-color': '#1e66f5'
      }
    },
    dark: {
      vars: {
        '--chrome': '#181825', '--surface': '#1e1e2e', '--border': '#313244', '--border-strong': '#45475a',
        '--text': '#cdd6f4', '--text-muted': '#a6adc8', '--text-faint': '#6c7086', '--accent': '#cba6f7',
        '--danger': '#f38ba8', '--hover': 'rgba(205,214,244,0.06)', '--active': 'rgba(205,214,244,0.1)',
        '--selection': 'rgba(203,166,247,0.25)', '--highlight': 'rgba(249,226,175,0.25)', '--banner': '#3a3428',
        ...syntax('#9399b2', '#cba6f7', '#a6e3a1', '#fab387', '#89b4fa', '#f9e2af'),
        ...icons(['#89b4fa', '#94e2d5', '#f9e2af', '#fab387', '#cba6f7', '#a6e3a1', '#f38ba8', '#f5c2e7', '#7f849c']),
        ...textColors(['#f38ba8', '#fab387', '#f9e2af', '#a6e3a1', '#89b4fa', '#cba6f7', '#f5c2e7', '#9399b2']),
        ...heads('#f38ba8', '#fab387', '#a6e3a1', '#74c7ec'),
        '--bold-color': '#eba0ac',
        '--italic-color': '#cba6f7',
        '--math-color': '#b4befe'
      }
    }
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine（Dawn / Moon）',
    light: {
      vars: {
        '--chrome': '#f2e9e1', '--surface': '#faf4ed', '--border': '#dfdad9', '--border-strong': '#cecacd',
        '--text': '#575279', '--text-muted': '#797593', '--text-faint': '#9893a5', '--accent': '#286983',
        '--danger': '#b4637a', '--hover': 'rgba(87,82,121,0.06)', '--active': 'rgba(87,82,121,0.1)',
        '--selection': 'rgba(144,122,169,0.22)', '--highlight': 'rgba(234,157,52,0.28)', '--banner': '#f6e4cc',
        ...syntax('#9893a5', '#286983', '#c27a1a', '#907aa9', '#b4637a', '#56949f'),
        ...icons(['#286983', '#56949f', '#ea9d34', '#d7827e', '#907aa9', '#56949f', '#b4637a', '#d7827e', '#9893a5']),
        ...textColors(['#b4637a', '#d7827e', '#c27a1a', '#3f7f6a', '#286983', '#907aa9', '#c06c8f', '#797593']),
        ...heads('#907aa9', '#286983', '#d7827e', '#c27a1a'),
        '--math-color': '#286983'
      }
    },
    dark: {
      vars: {
        '--chrome': '#232136', '--surface': '#2a273f', '--border': '#393552', '--border-strong': '#44415a',
        '--text': '#e0def4', '--text-muted': '#908caa', '--text-faint': '#6e6a86', '--accent': '#c4a7e7',
        '--danger': '#eb6f92', '--hover': 'rgba(224,222,244,0.06)', '--active': 'rgba(224,222,244,0.1)',
        '--selection': 'rgba(196,167,231,0.25)', '--highlight': 'rgba(246,193,119,0.25)', '--banner': '#3e3446',
        ...syntax('#6e6a86', '#3e8fb0', '#f6c177', '#c4a7e7', '#ea9a97', '#9ccfd8'),
        ...icons(['#3e8fb0', '#9ccfd8', '#f6c177', '#ea9a97', '#c4a7e7', '#9ccfd8', '#eb6f92', '#ea9a97', '#908caa']),
        ...textColors(['#eb6f92', '#ea9a97', '#f6c177', '#9ccfd8', '#3e8fb0', '#c4a7e7', '#f0a6c8', '#908caa']),
        ...heads('#c4a7e7', '#9ccfd8', '#ea9a97', '#f6c177'),
        '--math-color': '#9ccfd8'
      }
    }
  },
  {
    id: 'graph',
    name: '方格纸 / 黑板（原创）',
    light: {
      vars: {
        '--chrome': '#eaf0e6', '--surface': '#fbfcf7', '--border': '#d3dfcf', '--border-strong': '#b9c9b4',
        '--text': '#1f2a24', '--text-muted': '#5c6b62', '--text-faint': '#9aa89f', '--accent': '#1f7a5a',
        '--danger': '#c0392b', '--hover': 'rgba(31,42,36,0.05)', '--active': 'rgba(31,42,36,0.09)',
        '--selection': 'rgba(31,122,90,0.18)', '--highlight': 'rgba(255,224,70,0.55)', '--banner': '#f6efc8',
        ...syntax('#7b8a80', '#8a3f8f', '#2e7d4f', '#b3541e', '#1b4a8a', '#1d7a85'),
        ...heads('#1f2a24', '#1f7a5a', '#1b4a8a', '#5c6b62'),
        '--math-color': '#1b4a8a'
      },
      extra: `
        :root[data-theme='light'] .cm-scroller {
          background-image:
            linear-gradient(rgba(40,130,95,0.13) 1px, transparent 1px),
            linear-gradient(90deg, rgba(40,130,95,0.13) 1px, transparent 1px),
            linear-gradient(rgba(40,130,95,0.06) 1px, transparent 1px),
            linear-gradient(90deg, rgba(40,130,95,0.06) 1px, transparent 1px);
          background-size: 100px 100px, 100px 100px, 20px 20px, 20px 20px;
          background-attachment: local;
        }`
    },
    dark: {
      vars: {
        '--chrome': '#1b2a24', '--surface': '#24372f', '--border': '#30463c', '--border-strong': '#46604f',
        '--text': '#ecebe2', '--text-muted': '#a9b5ac', '--text-faint': '#6f8278', '--accent': '#f6dc6b',
        '--danger': '#f28b82', '--hover': 'rgba(236,235,226,0.06)', '--active': 'rgba(236,235,226,0.1)',
        '--selection': 'rgba(246,220,107,0.22)', '--highlight': 'rgba(246,220,107,0.25)', '--banner': '#3c3a22',
        ...syntax('#7f948a', '#f5a3c0', '#b9e3a5', '#f6c08b', '#9fd3f2', '#f6dc6b'),
        ...icons(['#9fd3f2', '#8fd6cc', '#f6dc6b', '#f6c08b', '#d0b4f0', '#b9e3a5', '#f28b82', '#f5a3c0', '#a9b5ac']),
        ...textColors(['#f28b82', '#f6c08b', '#f6dc6b', '#b9e3a5', '#9fd3f2', '#d0b4f0', '#f5a3c0', '#a9b5ac']),
        ...heads('#f6dc6b', '#9fd3f2', '#f5a3c0', '#b9e3a5'),
        '--bold-color': '#ffffff',
        '--math-color': '#f4f1e4'
      },
      extra: `
        :root[data-theme='dark'] .cm-scroller {
          background-image: radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1.2px);
          background-size: 5px 5px;
        }`
    }
  }
]

export function themeCss(theme: Theme, look: 'light' | 'dark'): string {
  const variant = theme[look]
  if (!variant) return ''
  const body = Object.entries(variant.vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')
  const sel = look === 'dark' ? ":root[data-theme='dark']" : ":root[data-theme='light']"
  return `${sel}, ${sel}:not(.print-page) { ${body} }
  ${sel} .cm-math-inline, ${sel} .cm-math-display, ${sel} .cm-math-preview { color: var(--math-color, inherit); }
  ${variant.extra ?? ''}`
}
