import { describe, expect, it } from 'vitest'
import { safeReturnTo } from '@/lib/returnTo'

describe('safeReturnTo', () => {
  it.each([
    '/',
    '/categories/forest',
    '/path?x=1#y',
    '/a//b'
  ])('接受站內相對路徑 %s', (value) => {
    expect(safeReturnTo(value)).toBe(value)
  })

  it.each([
    ['javascript:alert(1)'],
    ['https://evil.com'],
    ['//evil.com'],
    ['/\\evil.com'],
    ['/\t/evil.com'],
    ['/\n/evil.com'],
    ['evil.com'],
    [''],
    [undefined],
    [null],
    [['/']]
  ])('拒絕 %j，改為 /', (value) => {
    expect(safeReturnTo(value)).toBe('/')
  })
})
