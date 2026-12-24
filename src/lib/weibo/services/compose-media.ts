/**
 * Compose image pipeline: local validation → MD5/CRC32 → background upload.
 * The actual multipart/binary request lives in the background worker because
 * only it can attach the user's weibo.com cookies with host permission.
 */

import { sendExtensionRuntimeMessage } from '@/lib/extension-runtime'

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]
const MD5_K = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x1_0000_0000) >>> 0,
)

/** Returns the lowercase MD5 hex digest of a byte array. Pure JS (no secure-context crypto requirement). */
export function md5Hex(input: Uint8Array): string {
  const originalLength = input.length
  const paddedLength = (((originalLength + 8) >>> 6) + 1) << 6
  const buffer = new Uint8Array(paddedLength)
  buffer.set(input)
  buffer[originalLength] = 0x80
  const view = new DataView(buffer.buffer)
  view.setUint32(paddedLength - 8, (originalLength * 8) >>> 0, true)
  view.setUint32(paddedLength - 4, Math.floor(originalLength / 0x2000_0000), true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const words = new Uint32Array(16)

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4, true)
    let a = a0
    let b = b0
    let c = c0
    let d = d0

    for (let i = 0; i < 64; i++) {
      let f: number
      let g: number
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }
      const next = (a + f + MD5_K[i]! + words[g]!) >>> 0
      a = d
      d = c
      c = b
      b = (b + ((next << MD5_SHIFTS[i]!) | (next >>> (32 - MD5_SHIFTS[i]!)))) >>> 0
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }

  const digest = new Uint8Array(16)
  const out = new DataView(digest.buffer)
  out.setUint32(0, a0, true)
  out.setUint32(4, b0, true)
  out.setUint32(8, c0, true)
  out.setUint32(12, d0, true)
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

let crcTable: Uint32Array | null = null
function getCrcTable(): Uint32Array {
  if (crcTable) return crcTable
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  crcTable = table
  return table
}

/** Unsigned CRC-32 (same value Weibo's uploader expects for the `cs` parameter). */
export function crc32(bytes: Uint8Array): number {
  const table = getCrcTable()
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export interface PendingComposeImage {
  file: File
  previewUrl: string
}

export interface UploadedComposeImage {
  pid: string
  type: string
}

export interface ImageUploadResponse {
  ok: boolean
  pid?: string
  error?: string
}

/**
 * Validate a user-selected file for insertion into the compose dialog.
 * Returns an error message when rejected.
 */
export function validateComposeImage(
  file: Pick<File, 'type' | 'size'>,
  existingCount: number,
): string | null {
  if (existingCount >= 9) return '最多添加 9 张图片'
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) {
    return '仅支持 JPG、PNG、GIF、WebP 图片'
  }
  if (file.size <= 0) return '图片内容为空'
  if (file.size > 10 * 1024 * 1024) return '单张图片不能超过 10MB'
  return null
}

/** Validate + upload one image and return the pid to place in the post's pic_id. */
export async function uploadComposeImage(
  file: Pick<File, 'type' | 'size' | 'arrayBuffer'>,
  uid: string | null,
): Promise<UploadedComposeImage> {
  if (!uid) throw new Error('无法识别当前登录账号，请刷新微博页面后重试')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const contentType = file.type || 'image/jpeg'
  const request = {
    type: 'weibo-image-upload' as const,
    base64: bytesToBase64(bytes),
    md5: md5Hex(bytes),
    crc32: String(crc32(bytes)),
    contentType,
    uid,
    // Never use the numeric uid as nickname; that is rendered into the watermark.
    nick: '',
  }
  const response = await sendExtensionRuntimeMessage<ImageUploadResponse | undefined>(request)
  if (!response?.ok || !response.pid) {
    throw new Error(response?.error || '图片上传失败，请稍后重试')
  }
  return { pid: response.pid, type: contentType }
}
export type { PendingComposeImage as ComposeImage }
