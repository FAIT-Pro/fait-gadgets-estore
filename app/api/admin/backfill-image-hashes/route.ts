// ── app/api/admin/backfill-image-hashes/route.ts ────────────────────────────────
// One-time admin job that teaches the dedup system about the existing catalog.
// Walks products in pages (default 50), downloads each stored Cloudinary image,
// computes its fingerprint and saves it to product_images.
// ─────────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin }             from '@/lib/supabase'
import { isAdminAuthedFromRequest }  from '@/lib/auth'
import { computeFingerprint, fetchImageDataUri } from '@/lib/imageHash'
import { recordProductImageIfMissing } from '@/lib/dedup'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  if (!isAdminAuthedFromRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const offset = Number(request.nextUrl.searchParams.get('offset') || 0)
  const limit  = Number(request.nextUrl.searchParams.get('limit') || 50)

  const { data: products, error } = await supabaseAdmin
    .from('products')
    .select('id, image_url, image_urls')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('[backfill] could not load products:', error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let indexed = 0
  let alreadyIndexed = 0
  let failed = 0

  for (const product of products ?? []) {
    const urls = product.image_urls?.length
      ? product.image_urls
      : product.image_url
        ? [product.image_url]
        : []

    for (const url of urls) {
      try {
        const fingerprint = computeFingerprint(await fetchImageDataUri(url))
        const inserted = await recordProductImageIfMissing(product.id, url, fingerprint)
        if (inserted) indexed++
        else alreadyIndexed++
      } catch (err) {
        failed++
        console.warn('[backfill] skipped image:', err instanceof Error ? err.message : err)
      }
    }
  }

  const nextOffset = offset + (products?.length ?? 0)

  return NextResponse.json({
    ok: true,
    processedProducts: products?.length ?? 0,
    indexed,
    alreadyIndexed,
    failed,
    done: (products?.length ?? 0) < limit,
    nextOffset,
  })
}
