import type { Locale } from '../i18n'
import type { SpellFinding } from './prose'

/**
 * Harper supplies English prose. Translate by stable rule ID, not by matching
 * its sentences (which can include arbitrary text from the document).
 * The same finding is used for hover, the Problems panel and notebook cells.
 */
const rules: Record<string, [name: string, explanation: string]> = {
  PronounVerbAgreement: ['代词和动词的一致性', '动词的单复数形式要与作主语的代词一致。'],
  QuestionVerbAgreement: ['疑问句的主谓一致', '疑问句中的动词要与主语的人称和数一致。'],
  ThereIsAgreement: ['there be 的主谓一致', 'there 后面的 be 动词要与后面名词的单复数一致。'],
  IAmAgreement: ['第一人称的主谓一致', '主语是 I 时，注意 be 动词的形式。'],
  PronounInflectionBe: ['代词与 be 动词的一致性', 'be 动词要与作主语的代词在人称和数上保持一致。'],
  PronounAre: ['代词与 be 动词', '这里的 be 动词要与主语一致。'],
  SubjectPronoun: ['主格代词', '这里的代词作主语，应使用主格。'],
  SubjectAndObjectPronoun: ['代词的主格和宾格', '请检查代词在句中作主语还是宾语，选用相应的形式。'],
  PronounContraction: ['代词与动词的缩写', '请检查代词和动词连写时的缩写形式。'],
  CapitalizePersonalPronouns: ['代词 I 的大写', '第一人称单数代词 I 要大写。'],
  ProperNouns: ['专有名词', '请检查这个专有名词的大小写。'],
  MassNouns: ['不可数名词', '这里的名词通常不可数，请检查它的形式和前面的限定词。'],
  CompoundNouns: ['复合名词', '请检查这个复合名词的写法。'],
  ToTwoToo: ['to、two 和 too', 'to 表示方向或引出不定式，two 表示数字 2，too 表示「也」或「太」。'],
  DefiniteArticle: ['定冠词', '请检查这里定冠词 the 的用法。'],
  AnA: ['不定冠词', '元音音素前用 an，辅音音素前用 a。'],
  RepeatedWords: ['重复用词', '这个词连续出现了两次，请检查是否重复。'],
  ModalOf: ['情态动词后的 have', '情态动词后应写 have，不能用读音相近的 of。'],
  DoubleModal: ['情态动词连用', '这里不宜连用两个情态动词。'],
  DoubleNegative: ['双重否定', '这里有两处否定，请检查是否符合原意。'],
  AdjectiveDoubleDegree: ['重复的比较级或最高级', '形容词本身已表示比较级或最高级，无须再加修饰词。'],
  InflectedVerbAfterTo: ['不定式', '不定式中的 to 后面应使用动词原形。'],
  SimplePastToPastParticiple: ['过去分词', '这里需要过去分词，请检查动词形式。'],
  ItsContraction: ['it’s 的用法', 'it is 或 it has 的缩写是 it’s。'],
  ItsPossessive: ['its 的用法', '表示所属关系时用 its，不加撇号。'],
  PossessiveYour: ['your 的用法', 'your 表示所属关系，you’re 是 you are 的缩写。'],
  TheirToThere: ['their 与 there', '指地点或表示存在时用 there，their 表示所属关系。'],
  ThereToTheir: ['there 与 their', '表示所属关系时用 their，there 表示地点或存在。'],
  TheirToTheyre: ['their 与 they’re', 'they are 的缩写是 they’re，their 表示所属关系。'],
  TheyreToTheir: ['they’re 与 their', '表示所属关系时用 their，they’re 是 they are 的缩写。'],
  ThenThan: ['then 与 than', '比较时用 than，表示时间或先后顺序时用 then。'],
  WrongApostrophe: ['撇号', '请检查这里的撇号用法。'],
  UnclosedQuotes: ['引号配对', '引号没有成对出现。'],
  CommaFixes: ['逗号', '请检查这里是否需要逗号。'],
  RedundantAcronyms: ['缩写中的重复成分', '缩写已经包含了旁边这个词的意思。'],
  VeryUnique: ['unique 的修饰语', 'unique 已经表示独一无二，可以省去程度副词。'],
  FillerWords: ['多余的修饰语', '省去这个词可能更简洁。'],
  SplitWords: ['分开书写', '请检查这里是否需要分开书写。']
}

// Many of Harper's rules identify a single idiom, name or commonly confused
// pair. Keep the actual proposed wording for those and for future rules.
const categories: Record<string, string> = {
  Agreement: '请检查这里的单复数和人称是否一致。',
  Repetition: '请检查这里是否有重复的词语。',
  Grammar: '请检查这里的语法。',
  BoundaryError: '请检查这些词应该连写还是分开写。',
  Spelling: '请检查这里的拼写。',
  Capitalization: '请检查这里的大小写。',
  Punctuation: '请检查这里的标点。',
  Redundancy: '这段话可能有重复或多余的成分。',
  WordChoice: '请根据上下文检查这里的用词。',
  Style: '这里的表达可以更自然。',
  Enhancement: '这里的表达可以更清楚。',
  Typo: '这里可能有笔误。'
}

export function ruleName(rule: string, locale: Locale): string {
  const words = rule.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
  if (locale === 'zh-CN') return rules[rule]?.[0] ?? `「${words}」 的用法`
  return words.charAt(0) + words.slice(1).toLowerCase()
}

export function harperMessage(finding: SpellFinding, locale: Locale): string {
  if (locale === 'en') return finding.message.replace(/`([^`]+)`/g, '“$1”')
  const { rule, text, suggestions, nextWord, category } = finding
  if (rule === 'AnA' && nextWord) {
    const article = suggestions[0]?.toLowerCase()
    if (article === 'an') return `${nextWord} 以元音音素开头。`
    if (article === 'a') return `${nextWord} 以辅音音素开头。`
  }
  const explanation = rules[rule]?.[1]
  if (explanation) return explanation
  const reason = categories[category]
  const word = text.trim()
  if (suggestions.length === 1) {
    const fix = suggestions[0] === '' ? `建议删除 「${word}」。` : `建议将 「${word}」 改为 「${suggestions[0]}」。`
    return (reason ?? '') + fix
  }
  return reason ?? `请根据上下文检查 「${word}」 的用法。`
}
