import { isCompatible } from './scenario'
import type {
  AllocationRow,
  ModelEvaluation,
  RequestComparisonRow,
  RouteRow,
  ScenarioData,
} from '../types'

function buildDemandMap(scenario: ScenarioData) {
  const map = new Map<string, { demandQty: number; urgency: number }>()
  for (const demand of scenario.demands) {
    map.set(`${demand.recipientId}|${demand.materialId}`, {
      demandQty: demand.demandQty,
      urgency: demand.urgency,
    })
  }
  return map
}

function buildRouteMap(routes: RouteRow[]) {
  const map = new Map<string, RouteRow>()
  for (const route of routes) {
    map.set(`${route.supplierId}|${route.recipientId}|${route.materialId}`, route)
  }
  return map
}

function buildCompatibilityLookup(scenario: ScenarioData) {
  const map = new Map<string, number>()
  for (const row of scenario.compatibility) {
    map.set(`${row.materialA}|${row.materialB}`, row.compatible)
  }
  return map
}

export function evaluateAllocationModel(
  allocation: AllocationRow[],
  scenario: ScenarioData,
  modelName: string,
): ModelEvaluation {
  const allocatedByRequest = new Map<string, number>()
  for (const row of allocation) {
    const key = `${row.recipientId}|${row.materialId}`
    allocatedByRequest.set(key, (allocatedByRequest.get(key) ?? 0) + row.allocatedQty)
  }

  const requestComparison: RequestComparisonRow[] = scenario.demands.map((demand) => {
    const allocatedQty = allocatedByRequest.get(`${demand.recipientId}|${demand.materialId}`) ?? 0
    const unfulfilledQty = Math.max(0, demand.demandQty - allocatedQty)
    return {
      recipientId: demand.recipientId,
      materialId: demand.materialId,
      requestedQty: demand.demandQty,
      allocatedQty,
      unfulfilledQty,
      fulfillmentRate: allocatedQty / demand.demandQty,
      urgency: demand.urgency,
      urgencyRequested: demand.demandQty * demand.urgency,
      urgencyServed: allocatedQty * demand.urgency,
      urgencyRemaining: unfulfilledQty * demand.urgency,
    }
  })

  const totalRequestedQty = requestComparison.reduce((sum, row) => sum + row.requestedQty, 0)
  const totalAllocatedQty = requestComparison.reduce((sum, row) => sum + row.allocatedQty, 0)
  const totalUnfulfilledQty = requestComparison.reduce((sum, row) => sum + row.unfulfilledQty, 0)
  const initialUrgencyBurden = requestComparison.reduce((sum, row) => sum + row.urgencyRequested, 0)
  const remainingUrgencyBurden = requestComparison.reduce((sum, row) => sum + row.urgencyRemaining, 0)
  const urgencyBurdenServed = initialUrgencyBurden - remainingUrgencyBurden
  const totalTransportCo2 = allocation.reduce(
    (sum, row) => sum + row.allocatedQty * row.transportCo2PerUnit,
    0,
  )
  const totalInherentCo2 = allocation.reduce(
    (sum, row) => sum + row.allocatedQty * row.inherentCo2PerUnit,
    0,
  )
  const totalCo2 = totalTransportCo2 + totalInherentCo2

  return {
    allocation,
    requestComparison,
    summary: {
      modelName,
      totalRequestedQty,
      totalAllocatedQty,
      totalUnfulfilledQty,
      fulfillmentRate: totalAllocatedQty / totalRequestedQty,
      initialUrgencyBurden,
      remainingUrgencyBurden,
      urgencyBurdenServed,
      urgencyBurdenReductionRate: urgencyBurdenServed / initialUrgencyBurden,
      avgUrgencyServedUnits:
        totalAllocatedQty === 0
          ? 0
          : requestComparison.reduce((sum, row) => sum + row.urgencyServed, 0) / totalAllocatedQty,
      avgUrgencyUnmetUnits:
        totalUnfulfilledQty === 0
          ? 0
          : requestComparison.reduce((sum, row) => sum + row.urgencyRemaining, 0) / totalUnfulfilledQty,
      fullySatisfiedRequests: requestComparison.filter((row) => row.unfulfilledQty === 0).length,
      partiallySatisfiedRequests: requestComparison.filter(
        (row) => row.allocatedQty > 0 && row.unfulfilledQty > 0,
      ).length,
      unsatisfiedRequests: requestComparison.filter((row) => row.allocatedQty === 0).length,
      totalTransportCo2,
      totalInherentCo2,
      totalCo2,
      avgCo2PerAllocatedUnit: totalAllocatedQty === 0 ? 0 : totalCo2 / totalAllocatedQty,
    },
  }
}

export function runGreedyBaseline(scenario: ScenarioData) {
  const compatibilityLookup = buildCompatibilityLookup(scenario)
  const routeMap = buildRouteMap(scenario.routes)
  const remainingStock = new Map<string, number>()
  const routeAssignedMaterials = new Map<string, Set<string>>()

  for (const row of scenario.inventory) {
    remainingStock.set(`${row.supplierId}|${row.materialId}`, row.stockQty)
  }

  const sortedDemands = [...scenario.demands].sort((left, right) => {
    if (right.urgency !== left.urgency) {
      return right.urgency - left.urgency
    }
    if (right.demandQty !== left.demandQty) {
      return right.demandQty - left.demandQty
    }
    return `${left.recipientId}|${left.materialId}`.localeCompare(
      `${right.recipientId}|${right.materialId}`,
    )
  })

  const allocation: AllocationRow[] = []

  for (const demand of sortedDemands) {
    let remainingDemand = demand.demandQty
    const suppliers = scenario.suppliers
      .map((supplier) => ({
        supplierId: supplier.id,
        remainingQty: remainingStock.get(`${supplier.id}|${demand.materialId}`) ?? 0,
      }))
      .filter((row) => row.remainingQty > 0)
      .sort((left, right) => {
        if (right.remainingQty !== left.remainingQty) {
          return right.remainingQty - left.remainingQty
        }
        return left.supplierId.localeCompare(right.supplierId)
      })

    for (const supplier of suppliers) {
      if (remainingDemand <= 0) {
        break
      }

      const routeKey = `${supplier.supplierId}|${demand.recipientId}`
      const assignedMaterials = routeAssignedMaterials.get(routeKey) ?? new Set<string>()
      const routeCompatible = [...assignedMaterials].every((materialId) =>
        isCompatible(materialId, demand.materialId, compatibilityLookup),
      )

      if (!routeCompatible) {
        continue
      }

      const stockKey = `${supplier.supplierId}|${demand.materialId}`
      const availableQty = remainingStock.get(stockKey) ?? 0
      const allocatedQty = Math.min(remainingDemand, availableQty)

      if (allocatedQty <= 0) {
        continue
      }

      const route = routeMap.get(`${supplier.supplierId}|${demand.recipientId}|${demand.materialId}`)
      if (!route) {
        continue
      }

      allocation.push({
        modelName: 'Greedy Baseline',
        supplierId: supplier.supplierId,
        recipientId: demand.recipientId,
        materialId: demand.materialId,
        allocatedQty,
        requestedQty: demand.demandQty,
        urgency: demand.urgency,
        distanceKm: route.distanceKm,
        transportCo2PerUnit: route.transportCo2PerUnit,
        inherentCo2PerUnit: route.inherentCo2PerUnit,
        totalCo2PerUnit: route.totalCo2PerUnit,
      })

      remainingStock.set(stockKey, availableQty - allocatedQty)
      remainingDemand -= allocatedQty
      assignedMaterials.add(demand.materialId)
      routeAssignedMaterials.set(routeKey, assignedMaterials)
    }
  }

  return evaluateAllocationModel(allocation, scenario, 'Greedy Baseline')
}

export async function runOptimizedSolver(scenario: ScenarioData) {
  const solverModule = await import('javascript-lp-solver')
  const solver = solverModule.default
  const demandMap = buildDemandMap(scenario)
  const routeMap = buildRouteMap(scenario.routes)
  const compatibilityLookup = buildCompatibilityLookup(scenario)

  const model: {
    optimize: string
    opType: 'max'
    constraints: Record<string, { max: number }>
    variables: Record<string, Record<string, number>>
    ints: Record<string, 1>
    binaries: Record<string, 1>
  } = {
    optimize: 'score',
    opType: 'max',
    constraints: {},
    variables: {},
    ints: {},
    binaries: {},
  }

  const bigPriority = 10000

  for (const demand of scenario.demands) {
    model.constraints[`demand_${demand.recipientId}_${demand.materialId}`] = { max: demand.demandQty }
  }

  for (const stock of scenario.inventory) {
    model.constraints[`stock_${stock.supplierId}_${stock.materialId}`] = { max: stock.stockQty }
  }

  for (const route of scenario.routes) {
    const demand = demandMap.get(`${route.recipientId}|${route.materialId}`)
    if (!demand) {
      continue
    }

    const routeToken = `${route.supplierId}_${route.recipientId}_${route.materialId}`
    const xVar = `x_${routeToken}`
    const yVar = `y_${routeToken}`
    const maxPossible = Math.min(
      demand.demandQty,
      scenario.inventory.find(
        (row) => row.supplierId === route.supplierId && row.materialId === route.materialId,
      )?.stockQty ?? 0,
    )

    model.constraints[`link_${routeToken}`] = { max: 0 }

    model.variables[xVar] = {
      score: bigPriority * demand.urgency - route.transportCo2PerUnit,
      [`demand_${route.recipientId}_${route.materialId}`]: 1,
      [`stock_${route.supplierId}_${route.materialId}`]: 1,
      [`link_${routeToken}`]: 1,
    }
    model.ints[xVar] = 1

    model.variables[yVar] = {
      [`link_${routeToken}`]: -maxPossible,
    }
    model.binaries[yVar] = 1
  }

  for (const supplier of scenario.suppliers) {
    for (const recipient of scenario.recipients) {
      const materials = scenario.materials
      for (let leftIndex = 0; leftIndex < materials.length; leftIndex += 1) {
        for (let rightIndex = leftIndex + 1; rightIndex < materials.length; rightIndex += 1) {
          const left = materials[leftIndex]
          const right = materials[rightIndex]
          if (isCompatible(left.id, right.id, compatibilityLookup)) {
            continue
          }

          const constraintName = `compat_${supplier.id}_${recipient.id}_${left.id}_${right.id}`
          model.constraints[constraintName] = { max: 1 }

          const leftVar = `y_${supplier.id}_${recipient.id}_${left.id}`
          const rightVar = `y_${supplier.id}_${recipient.id}_${right.id}`

          if (model.variables[leftVar]) {
            model.variables[leftVar][constraintName] = 1
          }
          if (model.variables[rightVar]) {
            model.variables[rightVar][constraintName] = 1
          }
        }
      }
    }
  }

  const result = solver.Solve(model)
  const allocation: AllocationRow[] = []

  for (const route of scenario.routes) {
    const variableName = `x_${route.supplierId}_${route.recipientId}_${route.materialId}`
    const value = result[variableName]
    if (!value || value <= 0) {
      continue
    }

    const demand = demandMap.get(`${route.recipientId}|${route.materialId}`)
    const routeInfo = routeMap.get(`${route.supplierId}|${route.recipientId}|${route.materialId}`)
    if (!demand || !routeInfo) {
      continue
    }

    allocation.push({
      modelName: 'Urgency + CO2 Optimized',
      supplierId: route.supplierId,
      recipientId: route.recipientId,
      materialId: route.materialId,
      allocatedQty: Math.round(value),
      requestedQty: demand.demandQty,
      urgency: demand.urgency,
      distanceKm: routeInfo.distanceKm,
      transportCo2PerUnit: routeInfo.transportCo2PerUnit,
      inherentCo2PerUnit: routeInfo.inherentCo2PerUnit,
      totalCo2PerUnit: routeInfo.totalCo2PerUnit,
    })
  }

  return evaluateAllocationModel(allocation, scenario, 'Urgency + CO2 Optimized')
}
