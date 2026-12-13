/**
 * The bookmarks of a PDF as the bookmark editor changes them: a tree of
 * titles and pages, with each bookmark that was in the file remembering
 * which one it was, so that writing them back keeps what else it held,
 * such as its exact place on the page and its color.
 */

export interface BookmarkNode {
  /** Names the bookmark while it is edited. */
  id: string
  title: string
  /** The page it leads to, counted from 1, or null if it leads nowhere in the file. */
  page: number | null
  /**
   * For a bookmark that was in the file, its place in the file's outline,
   * depth first, counted from 0; null for a new one.
   */
  source: number | null
  /** True once it was given a page of its own: it then leads there, and no longer where the file had it. */
  retargeted?: boolean
  /** Where on its page it leads, in the PDF's units from the bottom, for a new or retargeted bookmark; null for the top. */
  top?: number | null
  /** Whether the bookmarks under it show when the PDF opens. */
  open: boolean
  items: BookmarkNode[]
}

/** A bookmark as the outline lists them, depth first, with its depth counted from 1. */
export interface FlatBookmark {
  node: BookmarkNode
  level: number
  parent: BookmarkNode | null
}

let counter = 0
/** A new id for a bookmark. */
export function bookmarkId(): string {
  return `b${++counter}`
}

/**
 * The editable tree of bookmarks read from a PDF, given as pdf.js lists
 * them with their pages: each remembers its place in the file's outline.
 */
export function bookmarkTree(bookmarks: readonly { title: string; page: number | null; count?: number; items: readonly unknown[] }[]): BookmarkNode[] {
  let index = 0
  const build = (items: readonly { title: string; page: number | null; count?: number; items: readonly unknown[] }[]): BookmarkNode[] =>
    items.map((item) => {
      const node: BookmarkNode = {
        id: bookmarkId(),
        title: item.title,
        page: item.page,
        source: index++,
        open: (item.count ?? 0) >= 0,
        items: []
      }
      node.items = build(item.items as typeof items)
      return node
    })
  return build(bookmarks)
}

/** The bookmarks in order, depth first, with their depth and parent. */
export function flattenBookmarks(nodes: readonly BookmarkNode[], level = 1, parent: BookmarkNode | null = null): FlatBookmark[] {
  return nodes.flatMap((node) => [{ node, level, parent }, ...flattenBookmarks(node.items, level + 1, node)])
}

/** Copies the tree, so that a change makes a new one and the old one stays for undo. */
function copy(nodes: readonly BookmarkNode[]): BookmarkNode[] {
  return nodes.map((node) => ({ ...node, items: copy(node.items) }))
}

/** The list that holds the bookmark `id`, and its place in it, in `nodes` (a copy to change). */
function locate(nodes: BookmarkNode[], id: string): { list: BookmarkNode[]; index: number; parent: BookmarkNode | null } | null {
  const search = (list: BookmarkNode[], parent: BookmarkNode | null): ReturnType<typeof locate> => {
    for (let index = 0; index < list.length; index++) {
      if (list[index].id === id) return { list, index, parent }
      const found = search(list[index].items, list[index])
      if (found) return found
    }
    return null
  }
  return search(nodes, null)
}

/** Changes the bookmark `id`: its title, or its page. */
export function updateBookmark(nodes: readonly BookmarkNode[], id: string, change: Partial<Pick<BookmarkNode, 'title' | 'page' | 'top' | 'open'>>): BookmarkNode[] {
  const next = copy(nodes)
  const at = locate(next, id)
  if (!at) return next
  const node = at.list[at.index]
  const retarget = 'page' in change || 'top' in change
  at.list[at.index] = { ...node, ...change, ...(retarget ? { retargeted: true } : {}) }
  return next
}

/**
 * Adds `node` after the bookmark `after`, at the same depth; as its first
 * child with `child`; at the end of the outline when `after` is null.
 */
export function insertBookmark(nodes: readonly BookmarkNode[], node: BookmarkNode, after: string | null, child = false): BookmarkNode[] {
  const next = copy(nodes)
  const at = after === null ? null : locate(next, after)
  if (!at) next.push(node)
  else if (child) {
    const parent = at.list[at.index]
    at.list[at.index] = { ...parent, open: true, items: [node, ...parent.items] }
  } else at.list.splice(at.index + 1, 0, node)
  return next
}

/** Takes away the bookmark `id`, with the bookmarks under it. */
export function deleteBookmark(nodes: readonly BookmarkNode[], id: string): BookmarkNode[] {
  const next = copy(nodes)
  const at = locate(next, id)
  if (at) at.list.splice(at.index, 1)
  return next
}

/** Moves the bookmark `id` under the one above it at its depth, as its last child. Nothing changes for a first one. */
export function indentBookmark(nodes: readonly BookmarkNode[], id: string): BookmarkNode[] {
  const next = copy(nodes)
  const at = locate(next, id)
  if (!at || at.index === 0) return next
  const [node] = at.list.splice(at.index, 1)
  const above = at.list[at.index - 1]
  at.list[at.index - 1] = { ...above, open: true, items: [...above.items, node] }
  return next
}

/**
 * Moves the bookmark `id` out of the one it is under, to just after it,
 * with the bookmarks under it. Nothing changes at the top level.
 */
export function outdentBookmark(nodes: readonly BookmarkNode[], id: string): BookmarkNode[] {
  const next = copy(nodes)
  const at = locate(next, id)
  if (!at || at.parent === null) return next
  const [node] = at.list.splice(at.index, 1)
  const outer = locate(next, at.parent.id)
  if (outer) outer.list.splice(outer.index + 1, 0, node)
  return next
}

/** Moves the bookmark `id` one place up or down among those at its depth. */
export function moveBookmark(nodes: readonly BookmarkNode[], id: string, direction: -1 | 1): BookmarkNode[] {
  const next = copy(nodes)
  const at = locate(next, id)
  if (!at) return next
  const to = at.index + direction
  if (to < 0 || to >= at.list.length) return next
  ;[at.list[at.index], at.list[to]] = [at.list[to], at.list[at.index]]
  return next
}

/** Whether two trees of bookmarks say the same, for knowing whether there is anything to save. */
export function sameBookmarks(a: readonly BookmarkNode[], b: readonly BookmarkNode[]): boolean {
  const shape = (nodes: readonly BookmarkNode[]): unknown =>
    nodes.map((node) => [node.title, node.page, node.source, node.retargeted ?? false, node.top ?? null, node.open, shape(node.items)])
  return JSON.stringify(shape(a)) === JSON.stringify(shape(b))
}
