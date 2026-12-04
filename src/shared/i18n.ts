/**
 * Interface text. English is the reference: every other language must
 * provide exactly the same keys, which the compiler checks.
 */
const en = {
  'menu.file': 'File',
  'menu.newFile': 'New File',
  'menu.openFolder': 'Open Folder…',
  'menu.save': 'Save',
  'menu.closeWindow': 'Close Window',
  'menu.quit': 'Quit',
  'menu.edit': 'Edit',
  'menu.undo': 'Undo',
  'menu.redo': 'Redo',
  'menu.cut': 'Cut',
  'menu.copy': 'Copy',
  'menu.paste': 'Paste',
  'menu.selectAll': 'Select All',
  'menu.view': 'View',
  'menu.toggleSidebar': 'Toggle Sidebar',
  'menu.actualSize': 'Actual Size',
  'menu.zoomIn': 'Zoom In',
  'menu.zoomOut': 'Zoom Out',
  'menu.fullScreen': 'Toggle Full Screen',
  'menu.reload': 'Reload',
  'menu.devTools': 'Toggle Developer Tools',
  'menu.window': 'Window',
  'menu.minimize': 'Minimize',
  'menu.zoomWindow': 'Zoom',

  'dialog.openFolder': 'Open Folder',
  'dialog.unsaved.message': 'Some changes could not be saved',
  'dialog.unsaved.detail': 'If you close now, these changes will be lost.',
  'dialog.cancel': 'Cancel',
  'dialog.closeAnyway': 'Close Anyway',
  'dialog.trash.message': 'Move “{name}” to the Trash?',
  'dialog.trash.detail': 'You can restore it from the Trash.',
  'dialog.trash.confirm': 'Move to Trash',

  'error.outside-workspace': 'Path is outside the workspace',
  'error.too-large': 'File is too large to open',
  'error.binary': 'File is not a text file',
  'error.not-found': 'File not found',
  'error.exists': 'Something with that name already exists',
  'error.invalid-name': 'This name cannot be used',
  'error.into-itself': 'A folder cannot be moved into itself',
  'error.noFolder': 'No folder is open',

  'tree.title': 'Files',
  'tree.refresh': 'Refresh',
  'tree.empty': 'This folder is empty.',
  'tree.newFile': 'New File',
  'tree.newFolder': 'New Folder',
  'tree.rename': 'Rename',
  'tree.trash': 'Move to Trash',
  'tree.revealMac': 'Reveal in Finder',
  'tree.reveal': 'Show in File Manager',
  'tree.nameLabel': 'Name',
  'titleBar.showSidebar': 'Show sidebar',
  'titleBar.hideSidebar': 'Hide sidebar',
  'welcome.tagline': 'Open a folder to browse and edit your notes and code.',
  'welcome.openFolder': 'Open Folder…',
  'workspace.emptyTitle': 'No file is open',
  'workspace.emptyHint': 'Choose a file in the sidebar to start writing.',
  'editor.conflict': 'This file was changed outside Stemma.',
  'editor.reload': 'Reload from disk',
  'editor.keepMine': 'Keep my version',
  'editor.saveFailed': 'Could not save: {message}',
  'editor.retry': 'Try again',
  'editor.cannotOpen': 'Cannot open {name}',
  'editor.title': 'Title',
  'editor.closeTab': 'Close',
  'status.saved': 'Saved',
  'status.dirty': 'Unsaved changes',
  'status.saving': 'Saving…',
  'status.conflict': 'Changed on disk',
  'status.error': 'Not saved',
  'status.position': 'Ln {line}, Col {column}',
  'kind.markdown': 'Markdown',
  'kind.latex': 'LaTeX',
  'kind.python': 'Python',
  'kind.cpp': 'C/C++',
  'kind.text': 'Plain Text',
  'app.unsavedNotice':
    'Could not save {files}. Resolve this in the open tab before opening another folder.',
  'app.unsavedBeforeMove':
    'Could not save {files}. Resolve this in the open tab before renaming or moving.',
  'app.dismiss': 'Dismiss'
}

export type MessageKey = keyof typeof en

const zhCN: Record<MessageKey, string> = {
  'menu.file': '文件',
  'menu.newFile': '新建文件',
  'menu.openFolder': '打开文件夹…',
  'menu.save': '保存',
  'menu.closeWindow': '关闭窗口',
  'menu.quit': '退出',
  'menu.edit': '编辑',
  'menu.undo': '撤销',
  'menu.redo': '重做',
  'menu.cut': '剪切',
  'menu.copy': '复制',
  'menu.paste': '粘贴',
  'menu.selectAll': '全选',
  'menu.view': '视图',
  'menu.toggleSidebar': '显示或隐藏侧栏',
  'menu.actualSize': '实际大小',
  'menu.zoomIn': '放大',
  'menu.zoomOut': '缩小',
  'menu.fullScreen': '切换全屏',
  'menu.reload': '重新加载',
  'menu.devTools': '切换开发者工具',
  'menu.window': '窗口',
  'menu.minimize': '最小化',
  'menu.zoomWindow': '缩放',

  'dialog.openFolder': '打开文件夹',
  'dialog.unsaved.message': '有些更改未能保存',
  'dialog.unsaved.detail': '如果现在关闭，这些更改将会丢失。',
  'dialog.cancel': '取消',
  'dialog.closeAnyway': '仍然关闭',
  'dialog.trash.message': '要把“{name}”移到废纸篓吗？',
  'dialog.trash.detail': '之后可以从废纸篓里恢复。',
  'dialog.trash.confirm': '移到废纸篓',

  'error.outside-workspace': '路径不在当前文件夹内',
  'error.too-large': '文件太大，无法打开',
  'error.binary': '这不是文本文件',
  'error.not-found': '找不到文件',
  'error.exists': '已经有同名的文件或文件夹',
  'error.invalid-name': '不能使用这个名字',
  'error.into-itself': '不能把文件夹移到它自己里面',
  'error.noFolder': '还没有打开文件夹',

  'tree.title': '文件',
  'tree.refresh': '刷新',
  'tree.empty': '这个文件夹是空的。',
  'tree.newFile': '新建文件',
  'tree.newFolder': '新建文件夹',
  'tree.rename': '重命名',
  'tree.trash': '移到废纸篓',
  'tree.revealMac': '在访达中显示',
  'tree.reveal': '在文件管理器中显示',
  'tree.nameLabel': '名称',
  'titleBar.showSidebar': '显示侧栏',
  'titleBar.hideSidebar': '隐藏侧栏',
  'welcome.tagline': '打开一个文件夹，浏览和编辑你的笔记与代码。',
  'welcome.openFolder': '打开文件夹…',
  'workspace.emptyTitle': '没有打开的文件',
  'workspace.emptyHint': '在侧栏中选择一个文件开始写作。',
  'editor.conflict': '这个文件在 Stemma 之外被修改了。',
  'editor.reload': '从磁盘重新加载',
  'editor.keepMine': '保留我的版本',
  'editor.saveFailed': '无法保存：{message}',
  'editor.retry': '重试',
  'editor.cannotOpen': '无法打开 {name}',
  'editor.title': '标题',
  'editor.closeTab': '关闭',
  'status.saved': '已保存',
  'status.dirty': '有未保存的更改',
  'status.saving': '正在保存…',
  'status.conflict': '磁盘上的文件已变化',
  'status.error': '未能保存',
  'status.position': '第 {line} 行，第 {column} 列',
  'kind.markdown': 'Markdown',
  'kind.latex': 'LaTeX',
  'kind.python': 'Python',
  'kind.cpp': 'C/C++',
  'kind.text': '纯文本',
  'app.unsavedNotice': '无法保存 {files}。请先在对应的标签页里处理，再打开其他文件夹。',
  'app.unsavedBeforeMove': '无法保存 {files}。请先在对应的标签页里处理，再重命名或移动。',
  'app.dismiss': '知道了'
}

const messages = { en, 'zh-CN': zhCN }

export type Locale = keyof typeof messages

export type Translate = (key: MessageKey, params?: Record<string, string>) => string

/** Chooses the interface language for a system language tag such as "zh-Hans-CN". */
export function pickLocale(systemLocale: string | undefined): Locale {
  return systemLocale?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

/** Returns a function that looks up text and fills in `{name}` placeholders. */
export function createTranslator(locale: Locale): Translate {
  const table = messages[locale]
  return (key, params) =>
    table[key].replace(/\{(\w+)\}/g, (placeholder, name: string) => params?.[name] ?? placeholder)
}
