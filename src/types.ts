export type Material = {
  id: string
  name: string
  sizeFactor: number
  inherentCo2PerUnit: number
  group: string
  color: string
}

export type NodePoint = {
  id: string
  name: string
  city: string
  state: string
  lat: number
  lon: number
}

export type InventoryRow = {
  supplierId: string
  materialId: string
  stockQty: number
}

export type DemandRow = {
  recipientId: string
  materialId: string
  demandQty: number
  urgency: number
}

export type CompatibilityRow = {
  materialA: string
  materialB: string
  compatible: 0 | 1
}

export type RouteRow = {
  supplierId: string
  recipientId: string
  materialId: string
  distanceKm: number
  transportCo2PerUnit: number
  inherentCo2PerUnit: number
  totalCo2PerUnit: number
}

export type DatasetConfig = {
  seed: number
  supplierCount: number
  recipientCount: number
  scarcityMin: number
  scarcityMax: number
  stockMin: number
  stockMax: number
  transportEmissionFactor: number
  jitterDegrees: number
}

export type ScenarioData = {
  config: DatasetConfig
  materials: Material[]
  suppliers: NodePoint[]
  recipients: NodePoint[]
  inventory: InventoryRow[]
  demands: DemandRow[]
  compatibility: CompatibilityRow[]
  routes: RouteRow[]
}

export type AllocationRow = {
  modelName: string
  supplierId: string
  recipientId: string
  materialId: string
  allocatedQty: number
  requestedQty: number
  urgency: number
  distanceKm: number
  transportCo2PerUnit: number
  inherentCo2PerUnit: number
  totalCo2PerUnit: number
}

export type RequestComparisonRow = {
  recipientId: string
  materialId: string
  requestedQty: number
  allocatedQty: number
  unfulfilledQty: number
  fulfillmentRate: number
  urgency: number
  urgencyRequested: number
  urgencyServed: number
  urgencyRemaining: number
}

export type ModelSummary = {
  modelName: string
  totalRequestedQty: number
  totalAllocatedQty: number
  totalUnfulfilledQty: number
  fulfillmentRate: number
  initialUrgencyBurden: number
  remainingUrgencyBurden: number
  urgencyBurdenServed: number
  urgencyBurdenReductionRate: number
  avgUrgencyServedUnits: number
  avgUrgencyUnmetUnits: number
  fullySatisfiedRequests: number
  partiallySatisfiedRequests: number
  unsatisfiedRequests: number
  totalTransportCo2: number
  totalInherentCo2: number
  totalCo2: number
  avgCo2PerAllocatedUnit: number
}

export type ModelEvaluation = {
  summary: ModelSummary
  requestComparison: RequestComparisonRow[]
  allocation: AllocationRow[]
}

export type DatasetSummary = {
  suppliers: number
  recipients: number
  materials: number
  demandRows: number
  routeOptions: number
  totalStock: number
  totalDemand: number
  stockToDemandRatio: number
  avgUrgency: number
  weightedAvgUrgency: number
  avgDistanceKm: number
  avgTransportCo2PerUnit: number
  avgTotalCo2PerUnit: number
  compatiblePairShare: number
  materialBalances: Array<{
    materialId: string
    stockQty: number
    demandQty: number
    ratio: number
    deficit: number
  }>
}
