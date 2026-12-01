// ── lib/imageHash.ts ────────────────────────────────────────────────────────────
// Content fingerprints used to recognise a photo the seller has already posted.
//
// Telegram re-compresses photos on every send, so a plain file hash is not
// enough. We keep two fingerprints per image:
//   1. sha256 of the raw bytes  — exact matches (retries, forwards)
//   2. dHash (64-bit difference hash) — near matches (same picture, new bytes)
//
// dHash works by shrinking the image to 9x8 greyscale pixels and asking, for
// each pair of horizontal neighbours, whether the left one is brighter. The
// 64 answers form a fingerprint that survives JPEG recompression and resizing.
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from 'crypto'
import jpeg from 'jpeg-js'

export type ImageFingerprint = {
  sha256: string
  phash: string | null
}

export function dataUriToBuffer(dataUri: string): Buffer {
  const comma = dataUri.indexOf(',')
  if (comma < 0) throw new Error('Invalid data URI')
  return Buffer.from(dataUri.slice(comma + 1), 'base64')
}

export function computeSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

export function computeDHash(buffer: Buffer): string | null {
  try {
    const image = jpeg.decode(buffer, { useTArray: true })
    const { data, width, height } = image
    let bits = ''

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const leftX  = Math.floor(((x + 0.5) * width) / 9)
        const rightX = Math.floor(((x + 1.5) * width) / 9)
        const py     = Math.floor(((y + 0.5) * height) / 8)

        const left = brightness(data, width, height, leftX, py)
        const right = brightness(data, width, height, rightX, py)
        bits += left > right ? '1' : '0'
      }
    }

    return bits
  } catch (error) {
    console.warn('[imageHash] could not decode image for dHash:', error instanceof Error ? error.message : error)
    return null
  }
}

function brightness(data: Uint8Array, width: number, height: number, x: number, y: number): number {
  const clampedX = Math.min(width - 1, Math.max(0, x))
  const clampedY = Math.min(height - 1, Math.max(0, y))
  const offset = (clampedY * width + clampedX) * 4
  return 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]
}

export function computeFingerprint(dataUri: string): ImageFingerprint {
  const buffer = dataUriToBuffer(dataUri)
  return { sha256: computeSha256(buffer), phash: computeDHash(buffer) }
}

// Used by the backfill route: Cloudinary is asked for JPEG bytes so jpeg-js
// can decode them, then the same fingerprint code runs on the downloaded image.
export async function fetchImageDataUri(url: string): Promise<string> {
  const response = await fetch(url, { headers: { Accept: 'image/jpeg' } })
  if (!response.ok) throw new Error(`Could not download image (${response.status}): ${url}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  return `data:image/jpeg;base64,${buffer.toString('base64')}`
}
