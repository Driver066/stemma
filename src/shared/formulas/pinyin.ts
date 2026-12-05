/**
 * The first letters of the pinyin of Chinese text, so that 牛顿第二定律 can
 * be found by typing `ndedl`. The letter of a character is worked out from
 * where it sorts among Chinese characters in pinyin order, which every
 * Chinese collation of the system's Unicode data gives, so that no
 * dictionary has to ship with the app.
 */

/** The first character, in pinyin order, of each starting letter. */
const BOUNDARIES = '阿八嚓哒妸发旮哈讥咔垃妈拏噢妑七呥扨它穵夕丫帀'
const LETTERS = 'abcdefghjklmnopqrstwxyz'

/**
 * Characters read more than one way whose readings start with different
 * letters, with the letters of the readings that come up in math and
 * physics. The first is the one the collation does not give.
 */
const MORE_READINGS: Record<string, string> = {
  长: 'cz',
  重: 'cz',
  行: 'hx',
  调: 'td',
  率: 'ls',
  弹: 'td',
  解: 'jx',
  系: 'jx',
  降: 'xj',
  传: 'zc',
  单: 'dsc',
  参: 'cs',
  乘: 'cs',
  校: 'jx',
  朝: 'cz',
  藏: 'cz',
  省: 'sx',
  便: 'pb',
  区: 'qo',
  曾: 'zc',
  差: 'c',
  数: 's',
  分: 'f'
}

const HAN = /\p{Script=Han}/u

let collator: Intl.Collator | null = null

function initialOf(char: string): string {
  collator ??= new Intl.Collator('zh-Hans-CN')
  let letter = ''
  for (let index = 0; index < BOUNDARIES.length; index++) {
    if (collator.compare(char, BOUNDARIES[index]) < 0) break
    letter = LETTERS[index]
  }
  return letter
}

/** The letters a character may start with: one or more for a Chinese character. */
function lettersOf(char: string): string {
  const more = MORE_READINGS[char]
  const own = initialOf(char)
  if (!more) return own
  return [...new Set(own + more)].join('')
}

/** The most spellings worked out for one text, as characters read several ways multiply them. */
const MAX_SPELLINGS = 8

/**
 * The text with each Chinese character replaced by the first letter of its
 * pinyin, in every combination of readings up to a limit. Letters and
 * digits are kept, in lower case; everything else is left out. Empty if
 * the text has no Chinese.
 */
export function pinyinInitials(text: string): string[] {
  if (!HAN.test(text)) return []
  let spellings = ['']
  for (const char of text) {
    if (HAN.test(char)) {
      const letters = lettersOf(char)
      if (!letters) continue
      const next: string[] = []
      for (const spelling of spellings) {
        for (const letter of letters) {
          if (next.length < MAX_SPELLINGS) next.push(spelling + letter)
        }
      }
      spellings = next
    } else if (/[\p{L}\p{N}]/u.test(char)) {
      spellings = spellings.map((spelling) => spelling + char.toLowerCase())
    }
  }
  return spellings
}
