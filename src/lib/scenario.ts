import type {
  CompatibilityRow,
  DatasetConfig,
  DatasetSummary,
  DemandRow,
  InventoryRow,
  Material,
  RouteRow,
  ScenarioData,
} from '../types'

type CityPreset = {
  city: string
  state: string
  lat: number
  lon: number
}

const BRAZIL_PRESETS: CityPreset[] = [
  { city: 'Manaus', state: 'AM', lat: -3.119, lon: -60.0217 },
  { city: 'Belem', state: 'PA', lat: -1.4558, lon: -48.5039 },
  { city: 'Fortaleza', state: 'CE', lat: -3.7319, lon: -38.5267 },
  { city: 'Recife', state: 'PE', lat: -8.0476, lon: -34.877 },
  { city: 'Salvador', state: 'BA', lat: -12.9777, lon: -38.5016 },
  { city: 'Brasilia', state: 'DF', lat: -15.7939, lon: -47.8828 },
  { city: 'Goiania', state: 'GO', lat: -16.6869, lon: -49.2648 },
  { city: 'Belo Horizonte', state: 'MG', lat: -19.9167, lon: -43.9345 },
  { city: 'Vitoria', state: 'ES', lat: -20.3155, lon: -40.3128 },
  { city: 'Rio de Janeiro', state: 'RJ', lat: -22.9068, lon: -43.1729 },
  { city: 'Sao Paulo', state: 'SP', lat: -23.5505, lon: -46.6333 },
  { city: 'Curitiba', state: 'PR', lat: -25.4284, lon: -49.2733 },
  { city: 'Florianopolis', state: 'SC', lat: -27.5949, lon: -48.5482 },
  { city: 'Porto Alegre', state: 'RS', lat: -30.0346, lon: -51.2177 },
  { city: 'Campo Grande', state: 'MS', lat: -20.4697, lon: -54.6201 },
  { city: 'Cuiaba', state: 'MT', lat: -15.601, lon: -56.0974 },
]

const MATERIALS: Material[] = [
  {
    id: 'steel_beams',
    name: 'Steel Beams',
    sizeFactor: 1.45,
    inherentCo2PerUnit: 15,
    group: 'metal',
    color: '#355c7d',
  },
  {
    id: 'wood_panels',
    name: 'Wood Panels',
    sizeFactor: 0.92,
    inherentCo2PerUnit: 8,
    group: 'wood',
    color: '#c06c52',
  },
  {
    id: 'lighting_kits',
    name: 'Lighting Kits',
    sizeFactor: 0.45,
    inherentCo2PerUnit: 11,
    group: 'electronics',
    color: '#f2b134',
  },
  {
    id: 'cement_bags',
    name: 'Cement Bags',
    sizeFactor: 1.2,
    inherentCo2PerUnit: 10,
    group: 'masonry',
    color: '#6c757d',
  },
  {
    id: 'water_pipes',
    name: 'Water Pipes',
    sizeFactor: 0.82,
    inherentCo2PerUnit: 9,
    group: 'plumbing',
    color: '#2a9d8f',
  },
  {
    id: 'fabric_rolls',
    name: 'Fabric Rolls',
    sizeFactor: 0.58,
    inherentCo2PerUnit: 6,
    group: 'textiles',
    color: '#e76f51',
  },
]

const INCOMPATIBLE_GROUPS = new Set([
  'electronics|metal',
  'electronics|masonry',
  'wood|masonry',
])

const DEFAULT_CONFIG: DatasetConfig = {
  seed: 42,
  supplierCount: 6,
  recipientCount: 8,
  scarcityMin: 1.4,
  scarcityMax: 1.8,
  stockMin: 45,
  stockMax: 120,
  transportEmissionFactor: 0.045,
  jitterDegrees: 0.45,
}

function createRng(seed: number) {
  let current = seed >>> 0
  return () => {
    current += 0x6d2b79f5
    let t = current
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randomBetween(rng: () => number, min: number, max: number) {
  return min + (max - min) * rng()
}

function randomInt(rng: () => number, min: number, max: number) {
  return Math.floor(randomBetween(rng, min, max + 1))
}

function sampleWithoutReplacement<T>(rng: () => number, items: T[], count: number) {
  const clone = [...items]
  for (let index = clone.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1))
    ;[clone[index], clone[swapIndex]] = [clone[swapIndex], clone[index]]
  }
  return clone.slice(0, count)
}

function gaussianInt(rng: () => number, mean: number, stdDev: number, min: number, max: number) {
  const u1 = Math.max(rng(), Number.EPSILON)
  const u2 = Math.max(rng(), Number.EPSILON)
  const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  const value = Math.round(mean + stdDev * normal)
  return Math.max(min, Math.min(max, value))
}

function roundSplit(weights: number[], total: number) {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0)
  const scaled = weights.map((weight) => (weight / weightSum) * total)
  const floored = scaled.map((value) => Math.floor(value))
  let remainder = total - floored.reduce((sum, value) => sum + value, 0)

  const ranked = scaled
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((left, right) => right.frac - left.frac)

  for (let index = 0; index < ranked.length && remainder > 0; index += 1) {
    floored[ranked[index].index] += 1
    remainder -= 1
  }

  return floored
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(a))
}

function groupCompatible(groupA: string, groupB: string) {
  const pair = [groupA, groupB].sort().join('|')
  return !INCOMPATIBLE_GROUPS.has(pair)
}

function buildNodes(
  rng: () => number,
  count: number,
  prefix: 'S' | 'R',
  label: 'Supplier' | 'Recipient',
  jitterDegrees: number,
) {
  return sampleWithoutReplacement(rng, BRAZIL_PRESETS, count).map((preset, index) => ({
    id: `${prefix}${index + 1}`,
    name: `${label} ${index + 1}`,
    city: preset.city,
    state: preset.state,
    lat: preset.lat + randomBetween(rng, -jitterDegrees, jitterDegrees),
    lon: preset.lon + randomBetween(rng, -jitterDegrees, jitterDegrees),
  }))
}

export function createScenario(config: Partial<DatasetConfig> = {}): ScenarioData {
  const mergedConfig: DatasetConfig = { ...DEFAULT_CONFIG, ...config }
  const rng = createRng(mergedConfig.seed)

  const suppliers = buildNodes(
    rng,
    Math.min(mergedConfig.supplierCount, BRAZIL_PRESETS.length),
    'S',
    'Supplier',
    mergedConfig.jitterDegrees,
  )
  const recipients = buildNodes(
    rng,
    Math.min(mergedConfig.recipientCount, BRAZIL_PRESETS.length),
    'R',
    'Recipient',
    mergedConfig.jitterDegrees,
  )

  const inventory: InventoryRow[] = []
  for (const supplier of suppliers) {
    for (const material of MATERIALS) {
      inventory.push({
        supplierId: supplier.id,
        materialId: material.id,
        stockQty: randomInt(rng, mergedConfig.stockMin, mergedConfig.stockMax),
      })
    }
  }

  const totalStockByMaterial = new Map<string, number>()
  for (const row of inventory) {
    totalStockByMaterial.set(
      row.materialId,
      (totalStockByMaterial.get(row.materialId) ?? 0) + row.stockQty,
    )
  }

  const demands: DemandRow[] = []
  for (const material of MATERIALS) {
    const totalStock = totalStockByMaterial.get(material.id) ?? 0
    const targetDemand = Math.round(
      totalStock * randomBetween(rng, mergedConfig.scarcityMin, mergedConfig.scarcityMax),
    )
    const weights = recipients.map(() => rng() + 0.15)
    const splitDemand = roundSplit(weights, targetDemand)

    recipients.forEach((recipient, index) => {
      demands.push({
        recipientId: recipient.id,
        materialId: material.id,
        demandQty: Math.max(1, splitDemand[index]),
        urgency: gaussianInt(rng, 5.5, 1.8, 1, 10),
      })
    })
  }

  const compatibility: CompatibilityRow[] = []
  for (const materialA of MATERIALS) {
    for (const materialB of MATERIALS) {
      compatibility.push({
        materialA: materialA.id,
        materialB: materialB.id,
        compatible: groupCompatible(materialA.group, materialB.group) ? 1 : 0,
      })
    }
  }

  const routes: RouteRow[] = []
  for (const supplier of suppliers) {
    for (const recipient of recipients) {
      const distanceKm = haversineKm(supplier.lat, supplier.lon, recipient.lat, recipient.lon)
      for (const material of MATERIALS) {
        const transportCo2PerUnit =
          distanceKm * material.sizeFactor * mergedConfig.transportEmissionFactor

        routes.push({
          supplierId: supplier.id,
          recipientId: recipient.id,
          materialId: material.id,
          distanceKm,
          transportCo2PerUnit,
          inherentCo2PerUnit: material.inherentCo2PerUnit,
          totalCo2PerUnit: transportCo2PerUnit + material.inherentCo2PerUnit,
        })
      }
    }
  }

  return {
    config: mergedConfig,
    materials: MATERIALS,
    suppliers,
    recipients,
    inventory,
    demands,
    compatibility,
    routes,
  }
}

export function getDefaultConfig() {
  return { ...DEFAULT_CONFIG }
}

export function isCompatible(
  materialA: string,
  materialB: string,
  compatibilityLookup: Map<string, number>,
) {
  return compatibilityLookup.get(`${materialA}|${materialB}`) === 1
}

export function summarizeScenario(scenario: ScenarioData): DatasetSummary {
  const totalStock = scenario.inventory.reduce((sum, row) => sum + row.stockQty, 0)
  const totalDemand = scenario.demands.reduce((sum, row) => sum + row.demandQty, 0)
  const avgUrgency =
    scenario.demands.reduce((sum, row) => sum + row.urgency, 0) / scenario.demands.length
  const weightedAvgUrgency =
    scenario.demands.reduce((sum, row) => sum + row.urgency * row.demandQty, 0) / totalDemand
  const avgDistanceKm =
    scenario.routes.reduce((sum, row) => sum + row.distanceKm, 0) / scenario.routes.length
  const avgTransportCo2PerUnit =
    scenario.routes.reduce((sum, row) => sum + row.transportCo2PerUnit, 0) / scenario.routes.length
  const avgTotalCo2PerUnit =
    scenario.routes.reduce((sum, row) => sum + row.totalCo2PerUnit, 0) / scenario.routes.length
  const compatiblePairs =
    scenario.compatibility.filter((row) => row.compatible === 1).length / scenario.compatibility.length

  const stockByMaterial = new Map<string, number>()
  const demandByMaterial = new Map<string, number>()

  for (const row of scenario.inventory) {
    stockByMaterial.set(row.materialId, (stockByMaterial.get(row.materialId) ?? 0) + row.stockQty)
  }

  for (const row of scenario.demands) {
    demandByMaterial.set(row.materialId, (demandByMaterial.get(row.materialId) ?? 0) + row.demandQty)
  }

  const materialBalances = scenario.materials.map((material) => {
    const stockQty = stockByMaterial.get(material.id) ?? 0
    const demandQty = demandByMaterial.get(material.id) ?? 0
    return {
      materialId: material.id,
      stockQty,
      demandQty,
      ratio: stockQty / demandQty,
      deficit: demandQty - stockQty,
    }
  })

  return {
    suppliers: scenario.suppliers.length,
    recipients: scenario.recipients.length,
    materials: scenario.materials.length,
    demandRows: scenario.demands.length,
    routeOptions: scenario.routes.length,
    totalStock,
    totalDemand,
    stockToDemandRatio: totalStock / totalDemand,
    avgUrgency,
    weightedAvgUrgency,
    avgDistanceKm,
    avgTransportCo2PerUnit,
    avgTotalCo2PerUnit,
    compatiblePairShare: compatiblePairs,
    materialBalances,
  }
}
