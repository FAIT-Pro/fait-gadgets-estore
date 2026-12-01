// ── lib/dedup.ts ───────────────────────────────────────────────────────────────
// Shared server-side logic for recognising a re-posted photo and reconciling it
// into the listing that already owns that image.
//
// Only API routes import this file — it uses supabaseAdmin and must never be
// bundled into a client component.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from '@/lib/supabase'
import type { ProductEdits } from '@/lib/gemini'
import type { ImageFingerprint } from '@/lib/imageHash'

export const MAX_PHASH_DISTANCE = 8

export type ImageMatch = {
  productId: string
  imageUrl: string
  distance: number
}

export type CandidateInfo = {
  name?: string | null
  description?: string | null
  price?: number | null
  currency?: string | null
  category?: string | null
}

export type ReconcileResult = {
  changes: string[]
  relisted: boolean
  product: { id: string; name: string; currency: string } | null
}

export function hasForceNewFlag(caption: string): boolean {
  return /#new\b/i.test(caption)
}

export function stripForceNewFlag(caption: string): string {
  return caption.replace(/#new\b/gi, '').replace(/\s{2,}/g, ' ').trim()
}

export function isNearDuplicate(
  fingerprint: ImageFingerprint,
  stagedFingerprints: Array<ImageFingerprint & { telegram_file_unique_id?: string | null }>,
  telegramFileUniqueId?: string | null
): boolean {
  return stagedFingerprints.some((staged) => {
    if (telegramFileUniqueId && staged.telegram_file_unique_id === telegramFileUniqueId) return true
    if (staged.sha256 === fingerprint.sha256) return true
    if (!staged.phash || !fingerprint.phash) return false

    let distance = 0
    for (let i = 0; i < 64; i++) {
      if (staged.phash[i] !== fingerprint.phash[i]) distance++
      if (distance > MAX_PHASH_DISTANCE) return false
    }
    return true
  })
}

export async function findImageMatch(
  fingerprint: ImageFingerprint,
  telegramFileUniqueId?: string | null
): Promise<ImageMatch | null> {
  if (telegramFileUniqueId) {
    const { data } = await supabaseAdmin
      .from('product_images')
      .select('product_id, image_url')
      .eq('telegram_file_unique_id', telegramFileUniqueId)
      .limit(1)
      .maybeSingle()

    if (data) return { productId: data.product_id, imageUrl: data.image_url, distance: 0 }
  }

  const { data: exact } = await supabaseAdmin
    .from('product_images')
    .select('product_id, image_url')
    .eq('sha256', fingerprint.sha256)
    .limit(1)
    .maybeSingle()

  if (exact) return { productId: exact.product_id, imageUrl: exact.image_url, distance: 0 }

  if (!fingerprint.phash) return null

  const { data: near, error } = await supabaseAdmin.rpc('match_product_image', {
    p_phash: fingerprint.phash,
    p_max_distance: MAX_PHASH_DISTANCE,
  })

  if (error) {
    console.warn('[dedup] match_product_image RPC unavailable (run schema.sql):', error.message)
    return null
  }

  const first = Array.isArray(near) ? near[0] : null
  if (!first) return null

  return {
    productId: first.product_id,
    imageUrl: first.image_url,
    distance: Number(first.distance ?? MAX_PHASH_DISTANCE),
  }
}

export async function recordProductImage(
  productId: string,
  imageUrl: string,
  fingerprint: ImageFingerprint,
  telegramFileUniqueId?: string | null
): Promise<void> {
  const { error } = await supabaseAdmin.from('product_images').insert({
    product_id: productId,
    image_url: imageUrl,
    phash: fingerprint.phash,
    sha256: fingerprint.sha256,
    telegram_file_unique_id: telegramFileUniqueId || null,
  })

  if (error) console.error('[dedup] could not save image fingerprint:', error.message)
}

export async function recordProductImageIfMissing(
  productId: string,
  imageUrl: string,
  fingerprint: ImageFingerprint,
  telegramFileUniqueId?: string | null
): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('product_images')
    .select('id')
    .eq('sha256', fingerprint.sha256)
    .limit(1)
    .maybeSingle()

  if (data) return false

  await recordProductImage(productId, imageUrl, fingerprint, telegramFileUniqueId)
  return true
}

export async function isMessageProcessed(messageKey: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('processed_messages')
    .select('message_id')
    .eq('message_id', messageKey)
    .maybeSingle()

  return Boolean(data)
}

export async function markMessageProcessed(
  messageKey: string,
  productId: string | null,
  action: string
): Promise<void> {
  const { error } = await supabaseAdmin.from('processed_messages').upsert({
    message_id: messageKey,
    product_id: productId,
    action,
  })

  if (error) console.error('[dedup] could not record processed message:', error.message)
}

export async function reconcileProduct({
  productId,
  candidate,
  explicitEdits = {},
  hasCaption,
}: {
  productId: string
  candidate: CandidateInfo
  explicitEdits?: ProductEdits
  hasCaption: boolean
}): Promise<ReconcileResult> {
  const { data: product, error } = await supabaseAdmin
    .from('products')
    .select('id, name, description, price, currency, category, status')
    .eq('id', productId)
    .maybeSingle()

  if (error) throw error
  if (!product) return { changes: [], relisted: false, product: null }

  const patch: Record<string, unknown> = {}
  const changes: string[] = []

  if (candidate.price != null && Number(candidate.price) !== Number(product.price)) {
    patch.price = Number(candidate.price)
    changes.push(`price → ${Number(candidate.price).toLocaleString()}`)

    if (candidate.currency && candidate.currency !== product.currency) {
      patch.currency = candidate.currency
      changes.push(`currency → ${candidate.currency}`)
    }
  }

  if (hasCaption && candidate.description && candidate.description !== product.description) {
    patch.description = candidate.description
    changes.push('description')
  }

  const explicitName = explicitEdits.name
  if (explicitName && explicitName !== product.name) {
    patch.name = String(explicitName)
    changes.push(`name → ${explicitName}`)
  } else if (product.name === 'New Product' && candidate.name) {
    patch.name = candidate.name
    changes.push(`name → ${candidate.name}`)
  }

  const explicitCategory = explicitEdits.category
  if (explicitCategory && explicitCategory !== product.category) {
    patch.category = explicitCategory
    changes.push(`category → ${explicitCategory}`)
  }

  const relisted = product.status === 'sold'
  if (relisted) patch.status = 'available'

  if (Object.keys(patch).length > 0) {
    const { error: updateError } = await supabaseAdmin
      .from('products')
      .update(patch)
      .eq('id', productId)

    if (updateError) throw updateError
  }

  return {
    changes,
    relisted,
    product: {
      id: product.id,
      name: patch.name ? String(patch.name) : product.name,
      currency: patch.currency ? String(patch.currency) : product.currency,
    },
  }
}
