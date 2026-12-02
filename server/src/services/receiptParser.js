import { loadCatalog, SAME_PRODUCT_RULES } from './productMatching.js'
import { ReceiptReadError } from './receiptSchema.js'

// Receipts are read by LISA (university, OpenAI-compatible) when it is set up in .env,
// with Google Gemini as the backup. Without LISA settings, Gemini is used alone.
// AI_PROVIDERS in .env can change the order, e.g. "gemini,lisa" or just "gemini".
const PROVIDERS = {
  lisa: () => import('./providers/lisa.js'),
  gemini: () => import('./providers/gemini.js'),
}

const loaded = new Map()

function loadProvider(name) {
  if (!PROVIDERS[name]) throw new Error(`Unknown AI provider "${name}". Use "lisa" or "gemini".`)
  if (!loaded.has(name)) {
    loaded.set(
      name,
      PROVIDERS[name]().catch((err) => {
        loaded.delete(name) // allow a retry after fixing .env
        throw err
      }),
    )
  }
  return loaded.get(name)
}

function providerNames() {
  if (process.env.AI_PROVIDERS) {
    return process.env.AI_PROVIDERS.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean)
  }
  const names = []
  if (process.env.LISA_API_KEY && process.env.LISA_BASE_URL) names.push('lisa')
  if (process.env.GEMINI_API_KEY) names.push('gemini')
  return names.length ? names : ['gemini'] // gemini.js then explains the missing key
}

async function readWithFallback(buffer, mediaType, instructions) {
  const names = providerNames()
  for (const [i, name] of names.entries()) {
    try {
      const provider = await loadProvider(name)
      return await provider.parseReceiptImage(buffer, mediaType, instructions)
    } catch (err) {
      if (i === names.length - 1) throw err
      console.warn(`Receipt reading with ${name} failed (${err.message}); trying ${names[i + 1]}`)
    }
  }
}

function buildInstructions(catalogText) {
  if (!catalogText) return 'Extract this receipt. There are no known products yet, so use -1 for existingProduct.'
  return `Extract this receipt.

For every item, check whether it is already one of these known products and put its number in existingProduct (-1 if none matches).
${SAME_PRODUCT_RULES}

Known products:
${catalogText}`
}

export async function parseReceiptImage(buffer, mediaType) {
  const catalog = await loadCatalog()
  const receipt = await readWithFallback(buffer, mediaType, buildInstructions(catalog.text))
  if (receipt.items.length === 0) {
    throw new ReceiptReadError('No products found on this photo. Is it a supermarket receipt?')
  }

  // Turn the AI's list number into a real product id the review screen can show and change
  receipt.items = receipt.items.map(({ existingProduct, ...item }) => {
    const match = catalog.products[existingProduct]
    return match ? { ...item, productId: String(match._id), matchedName: match.name } : item
  })
  return receipt
}
