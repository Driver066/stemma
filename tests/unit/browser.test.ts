import { describe, expect, it } from 'vitest'
import { googleSignInRejected, homePage, isBrowsable, storeExtensionId, toAddress } from '../../src/shared/browser'

describe('toAddress', () => {
  it('keeps addresses with a scheme', () => {
    expect(toAddress('https://example.com/a?b=1', 'google')).toBe('https://example.com/a?b=1')
    expect(toAddress('  http://localhost:8888/tree ', 'google')).toBe('http://localhost:8888/tree')
    expect(toAddress('about:blank', 'google')).toBe('about:blank')
  })

  it('adds https to names with a dot, and http to local hosts', () => {
    expect(toAddress('example.com', 'google')).toBe('https://example.com')
    expect(toAddress('docs.python.org/3/library/math.html', 'google')).toBe('https://docs.python.org/3/library/math.html')
    expect(toAddress('localhost:8888', 'google')).toBe('http://localhost:8888')
    expect(toAddress('127.0.0.1:5000/x', 'google')).toBe('http://127.0.0.1:5000/x')
  })

  it('searches for anything else', () => {
    expect(toAddress('fourier transform', 'google')).toBe('https://www.google.com/search?q=fourier%20transform')
    expect(toAddress('numpy', 'bing')).toBe('https://www.bing.com/search?q=numpy')
    expect(toAddress('e.g', 'duckduckgo')).toBe('https://duckduckgo.com/?q=e.g')
    expect(toAddress('傅里叶变换', 'baidu')).toBe('https://www.baidu.com/s?wd=' + encodeURIComponent('傅里叶变换'))
    expect(toAddress('3.14', 'google')).toBe('https://www.google.com/search?q=3.14')
  })
})

describe('homePage', () => {
  it('is the search engine unless one is set', () => {
    expect(homePage('', 'bing')).toBe('https://www.bing.com/')
    expect(homePage('example.org', 'bing')).toBe('https://example.org')
  })
})

describe('isBrowsable', () => {
  it('allows web pages and extension pages only', () => {
    expect(isBrowsable('https://a.b')).toBe(true)
    expect(isBrowsable('chrome-extension://abc/options.html')).toBe(true)
    expect(isBrowsable('javascript:alert(1)')).toBe(false)
    expect(isBrowsable('stemma-file://workspace/a.png')).toBe(false)
  })
})

describe('storeExtensionId', () => {
  const id = 'ddkjiahejlhfcafbddmgiahcphecmpfh'
  it('reads the id from the id or the store address', () => {
    expect(storeExtensionId(id)).toBe(id)
    expect(storeExtensionId(`https://chromewebstore.google.com/detail/ublock-origin-lite/${id}`)).toBe(id)
    expect(storeExtensionId(`https://chromewebstore.google.com/detail/${id}?hl=zh-CN`)).toBe(id)
    expect(storeExtensionId('https://example.com/')).toBeNull()
  })
})

describe('Google sign-in', () => {
  it('sends a turned-away sign-in to the system browser, going on to the same page', () => {
    const rejected =
      'https://accounts.google.com/v3/signin/rejected?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F&flowName=GlifWebSignIn'
    expect(googleSignInRejected(rejected)).toBe(
      'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F'
    )
    expect(googleSignInRejected('https://accounts.google.com/signin/rejected')).toBe('https://accounts.google.com/ServiceLogin')
    expect(googleSignInRejected('https://accounts.google.com/v3/signin/rejected?continue=javascript:alert(1)')).toBe(
      'https://accounts.google.com/ServiceLogin'
    )
    expect(googleSignInRejected('https://accounts.google.com/v3/signin/identifier')).toBeNull()
    expect(googleSignInRejected('not a url')).toBeNull()
  })
})
