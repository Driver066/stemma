import { LucideProvider } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  AtSign,
  Bold,
  Braces,
  Code,
  Heading,
  Highlighter,
  Image,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  MessageSquareText,
  SeparatorHorizontal,
  SquareCode,
  Strikethrough,
  Table,
  TextAlignCenter,
  TextQuote,
  Type,
  Underline,
  Ellipsis, SquarePlus, PaintBucket, Superscript, Subscript, Keyboard, Eraser, CornerDownLeft, MessageSquare, PenTool,
  Baseline,
  Pilcrow
} from 'lucide-react'
import type { BarIconName } from '../../shared/formatting'

/**
 * The interface's icons come from Lucide (lucide.dev, ISC license), so that
 * they share one look: a 24-unit grid, round ends and the same weight. The
 * weight here is a little lighter than Lucide's own, to sit with the
 * interface's small text. File icons are drawn by FileIcon instead.
 */
export const ICON_STROKE = 1.75

/** Gives every Lucide icon under it the interface's weight. */
export function IconDefaults({ children }: { children: ReactNode }) {
  return (
    <LucideProvider strokeWidth={ICON_STROKE} size={16}>
      {children}
    </LucideProvider>
  )
}

/** The icons of the format bar's drawn buttons (shared/formatting.ts names them). */
export const BAR_ICONS: Record<BarIconName, LucideIcon> = {
  more: Ellipsis,
  insert: SquarePlus,
  background: PaintBucket,
  sup: Superscript,
  sub: Subscript,
  keyboard: Keyboard,
  clear: Eraser,
  break: CornerDownLeft,
  comment: MessageSquare,
  drawing: PenTool,
  bold: Bold,
  italic: Italic,
  strike: Strikethrough,
  underline: Underline,
  highlight: Highlighter,
  code: Code,
  mono: Type,
  heading: Heading,
  section: Pilcrow,
  bullet: List,
  ordered: ListOrdered,
  task: ListChecks,
  quote: TextQuote,
  callout: MessageSquareText,
  link: Link,
  image: Image,
  table: Table,
  codeBlock: SquareCode,
  hr: SeparatorHorizontal,
  environment: Braces,
  reference: AtSign,
  center: TextAlignCenter,
  textColor: Baseline
}
