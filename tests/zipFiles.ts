import { deflateSync } from 'node:zlib'

/**
 * Builds zip files for tests: each file stored as it is, which every zip
 * reader understands, so that no zip library is needed to write one.
 */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function zipFiles(files: Record<string, string | Buffer>): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const fileName = Buffer.from(name, 'utf8')
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // names in UTF-8
    local.writeUInt16LE(0, 8) // stored
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(fileName.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(fileName.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, fileName, data)
    centrals.push(central, fileName)
    offset += local.length + fileName.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, end])
}

/** A Sphinx `objects.inv` with these lines. */
export function inventory(version: string, lines: string[]): Buffer {
  const header = `# Sphinx inventory version 2\n# Project: Python\n# Version: ${version}\n# The remainder of this file is compressed using zlib.\n`
  return Buffer.concat([Buffer.from(header, 'utf8'), deflateSync(Buffer.from(lines.join('\n') + '\n', 'utf8'))])
}

/** A small Python documentation set, as its zip comes. */
export function pythonDocsZip(version = '3.12.7', lang = 'en'): Buffer {
  const top = `python-${version}-docs-html`
  return zipFiles({
    [`${top}/`]: '',
    [`${top}/index.html`]: `<!DOCTYPE html>\n<html lang="${lang}"><head><title>Python docs</title></head><body><h1>Python documentation</h1></body></html>`,
    [`${top}/library/math.html`]:
      '<html><head><title>math</title></head><body><h1>math — Mathematical functions</h1><dl><dt id="math.sqrt">math.sqrt(x)</dt><dd>Return the square root of x.</dd></dl></body></html>',
    [`${top}/objects.inv`]: inventory(version, [
      'math py:module 0 library/math.html#module-$ -',
      'math.sqrt py:function 1 library/math.html#$ -',
      'print py:function 1 library/functions.html#$ -',
      'library/math std:doc -1 library/math.html math — Mathematical functions',
      'tut-intro std:label -1 tutorial/index.html#$ Introduction'
    ])
  })
}

/** A small cppreference book, as its zip comes. */
export function cppreferenceZip(): Buffer {
  return zipFiles({
    // The official HTML book keeps these beside reference/, so soleFolder cannot strip it.
    'cppreference-doxygen-local.tag.xml': '<tagfile/>',
    'cppreference-doxygen-web.tag.xml': '<tagfile/>',
    'reference/en/index.html': '<html><head><title>cppreference.com</title></head><body>Main</body></html>',
    'reference/en/cpp/container/vector.html': '<html><head><title>std::vector - cppreference.com</title></head><body><h1>std::vector</h1></body></html>',
    'reference/en/cpp/numeric/math/sin.html':
      '<html><head><title>std::sin, std::sinf, std::sinl - cppreference.com</title></head><body><h1>std::sin</h1></body></html>',
    'reference/en/c/numeric/math/sqrt.html': '<html><head><title>sqrt, sqrtf, sqrtl - cppreference.com</title></head><body>C sqrt</body></html>',
    'reference/en/cpp.html': '<html><head><title>C++ reference - cppreference.com</title></head><body><h1>C++ reference</h1></body></html>',
    'reference/en/c.html': '<html><head><title>C reference - cppreference.com</title></head><body><h1>C reference</h1></body></html>',
    'reference/common/site.css': 'body { color: black }'
  })
}

/** The Chinese cppreference, as GitHub's zip of the repository that mirrors it. */
export function cppreferenceZhZip(): Buffer {
  const top = 'cppreference-zh-cn-main'
  return zipFiles({
    [`${top}/README.md`]: '# cppreference 中文离线镜像 (2026-05-02)\n',
    [`${top}/.github/workflows/sync.yml`]: 'on: push',
    [`${top}/zh/index.html`]: '<html><head><title>C 和 C++ 参考手册</title></head><body>首页</body></html>',
    [`${top}/zh/cpp.html`]: '<html><head><title>C++ 参考手册</title></head><body><h1>C++ 参考手册</h1></body></html>',
    [`${top}/zh/c.html`]: '<html><head><title>C 参考手册</title></head><body><h1>C 参考手册</h1></body></html>',
    [`${top}/zh/cpp/container/vector.html`]: '<html><head><title>std::vector</title></head><body><h1>std::vector</h1></body></html>',
    [`${top}/common/site_modules.css`]: 'body { color: black }'
  })
}
