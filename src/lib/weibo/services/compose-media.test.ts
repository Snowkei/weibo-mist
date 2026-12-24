import { describe, expect, it } from 'vitest'

import {
  bytesToBase64,
  crc32,
  md5Hex,
  validateComposeImage,
} from '@/lib/weibo/services/compose-media'

const bytes = (text: string) => new TextEncoder().encode(text)

describe('compose media hashing', () => {
  it('computes standard MD5 vectors', () => {
    expect(md5Hex(new Uint8Array())).toBe('d41d8cd98f00b204e9800998ecf8427e')
    expect(md5Hex(bytes('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72')
    expect(md5Hex(bytes('The quick brown fox jumps over the lazy dog'))).toBe(
      '9e107d9d372bb6826bd81d3542a419d6',
    )
    // Long multi-block input (more than 56 bytes forces a second MD5 block).
    expect(md5Hex(bytes('a'.repeat(1_000)))).toBe('cabe45dcc9ae5b66ba86600cca6b8ba8')
  })

  it('computes standard CRC32 and base64 values for the Weibo uploader', () => {
    expect(crc32(bytes('123456789'))).toBe(0xcbf43926)
    expect(crc32(bytes('hello'))).toBe(0x3610a686)
    expect(bytesToBase64(bytes('Weibo 图片'))).toBe('V2VpYm8g5Zu+54mH')
  })

  it('validates image count, type, empty files and size limit', () => {
    expect(validateComposeImage({ type: 'image/jpeg', size: 1024 }, 0)).toBeNull()
    expect(validateComposeImage({ type: 'image/png', size: 10 * 1024 * 1024 }, 0)).toBeNull()
    expect(validateComposeImage({ type: 'image/jpeg', size: 10 }, 9)).toContain('9 张')
    expect(validateComposeImage({ type: 'image/svg+xml', size: 10 }, 0)).toContain('JPG')
    expect(validateComposeImage({ type: 'image/jpeg', size: 0 }, 0)).toContain('为空')
    expect(validateComposeImage({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 }, 0)).toContain(
      '10MB',
    )
  })
})
