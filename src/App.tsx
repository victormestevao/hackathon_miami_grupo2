import { useState } from 'react'

import './App.css'
import SafePlot from './components/SafePlot'
import { runGreedyBaseline, runOptimizedSolver } from './lib/models'
import { createScenario, getDefaultConfig, summarizeScenario } from './lib/scenario'
import type {
  AllocationRow,
  DatasetConfig,
  ModelEvaluation,
  ModelSummary,
  ScenarioData,
} from './types'

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)
}

function formatPercent(value: number) {
  return `${formatNumber(value * 100, 1)}%`
}

function metricCards(items: Array<{ label: string; value: string }>) {
  return items.map((item) => (
    <article className="metric-card" key={item.label}>
      <span>{item.label}</span>
      <strong>{item.value}</strong>
    </article>
  ))
}

function buildMapData(
  scenario: ScenarioData,
  allocation: AllocationRow[],
  activeMaterialId: string,
) {
  const suppliers = scenario.suppliers
  const recipients = scenario.recipients
  const filteredAllocation =
    activeMaterialId === 'all'
      ? allocation
      : allocation.filter((row) => row.materialId === activeMaterialId)
  const materialLookup = new Map(scenario.materials.map((material) => [material.id, material]))
  const supplierLookup = new Map(suppliers.map((supplier) => [supplier.id, supplier]))
  const recipientLookup = new Map(recipients.map((recipient) => [recipient.id, recipient]))

  const traces: Array<Record<string, unknown>> = filteredAllocation.flatMap((row) => {
    const supplier = supplierLookup.get(row.supplierId)
    const recipient = recipientLookup.get(row.recipientId)
    const material = materialLookup.get(row.materialId)

    if (!supplier || !recipient || !material) {
      return []
    }

    return [{
      type: 'scattergeo',
      mode: 'lines',
      lon: [supplier.lon, recipient.lon],
      lat: [supplier.lat, recipient.lat],
      line: {
        width: Math.max(1.5, row.allocatedQty / 10),
        color: material.color,
      },
      opacity: 0.55,
      hovertemplate:
        `${supplier.name} → ${recipient.name}<br>${material.name}<br>` +
        `Qty: ${row.allocatedQty}<br>Urgency: ${row.urgency}<br>` +
        `Transport CO2/unit: ${formatNumber(row.transportCo2PerUnit, 2)}<extra></extra>`,
      showlegend: false,
    }]
  })

  traces.push(
    {
      type: 'scattergeo',
      mode: 'text+markers',
      lon: suppliers.map((supplier) => supplier.lon),
      lat: suppliers.map((supplier) => supplier.lat),
      text: suppliers.map((supplier) => supplier.id),
      textposition: 'top center',
      marker: {
        size: 12,
        color: '#123c69',
        line: { color: '#f8f4ea', width: 1.5 },
      },
      name: 'Suppliers',
      hovertext: suppliers.map(
        (supplier) => `${supplier.name}<br>${supplier.city}, ${supplier.state}`,
      ),
      hovertemplate: '%{hovertext}<extra></extra>',
    },
    {
      type: 'scattergeo',
      mode: 'text+markers',
      lon: recipients.map((recipient) => recipient.lon),
      lat: recipients.map((recipient) => recipient.lat),
      text: recipients.map((recipient) => recipient.id),
      textposition: 'bottom center',
      marker: {
        size: 10,
        color: '#b85c38',
        symbol: 'diamond',
        line: { color: '#f8f4ea', width: 1.5 },
      },
      name: 'Recipients',
      hovertext: recipients.map(
        (recipient) => `${recipient.name}<br>${recipient.city}, ${recipient.state}`,
      ),
      hovertemplate: '%{hovertext}<extra></extra>',
    },
  )

  return traces
}

function App() {
  const [config, setConfig] = useState<DatasetConfig>(getDefaultConfig())
  const [scenario, setScenario] = useState<ScenarioData>(() => createScenario(getDefaultConfig()))
  const [baseline, setBaseline] = useState<ModelEvaluation | null>(null)
  const [optimized, setOptimized] = useState<ModelEvaluation | null>(null)
  const [activeMaterialId, setActiveMaterialId] = useState('all')
  const [activeMapModel, setActiveMapModel] = useState<'baseline' | 'optimized'>('optimized')

  const datasetSummary = summarizeScenario(scenario)
  const comparisonRows = [baseline?.summary, optimized?.summary].filter(
    (row): row is ModelSummary => Boolean(row),
  )
  const activeEvaluation = activeMapModel === 'baseline' ? baseline : optimized

  function updateConfig<K extends keyof DatasetConfig>(key: K, value: DatasetConfig[K]) {
    setConfig((current) => ({ ...current, [key]: value }))
  }

  function regenerateScenario() {
    const nextScenario = createScenario(config)
    setScenario(nextScenario)
    setBaseline(null)
    setOptimized(null)
    setActiveMaterialId('all')
  }

  async function runModels() {
    const baselineResult = runGreedyBaseline(scenario)
    const optimizedResult = await runOptimizedSolver(scenario)
    setBaseline(baselineResult)
    setOptimized(optimizedResult)
  }

  const activeMapData = activeEvaluation
    ? buildMapData(scenario, activeEvaluation.allocation, activeMaterialId)
    : []

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Brazil Material Allocation Sandbox</p>
          <h1>Generate scarcity, compare urgent allocation strategies, and show the CO2 trade-offs.</h1>
          <p className="hero-text">
            This static app runs entirely in the browser, so it can be hosted on free GitHub
            Pages for demos or a small team. It generates synthetic logistics data, runs a greedy
            urgency-first baseline, solves an urgency-plus-carbon optimization model, and compares
            both with the same evaluation logic.
          </p>
          <div className="hero-actions">
            <button onClick={regenerateScenario}>Generate Data</button>
            <button className="accent-button" onClick={runModels}>
              Run Baseline + Optimized
            </button>
          </div>
        </div>

        <div className="control-panel">
          <h2>Scenario Controls</h2>
          <div className="form-grid">
            <label>
              Seed
              <input
                type="number"
                value={config.seed}
                onChange={(event) => updateConfig('seed', Number(event.target.value))}
              />
            </label>
            <label>
              Suppliers
              <input
                type="number"
                min="3"
                max="10"
                value={config.supplierCount}
                onChange={(event) => updateConfig('supplierCount', Number(event.target.value))}
              />
            </label>
            <label>
              Recipients
              <input
                type="number"
                min="4"
                max="12"
                value={config.recipientCount}
                onChange={(event) => updateConfig('recipientCount', Number(event.target.value))}
              />
            </label>
            <label>
              Scarcity Min
              <input
                type="number"
                min="1.1"
                max="2"
                step="0.05"
                value={config.scarcityMin}
                onChange={(event) => updateConfig('scarcityMin', Number(event.target.value))}
              />
            </label>
            <label>
              Scarcity Max
              <input
                type="number"
                min="1.2"
                max="2.2"
                step="0.05"
                value={config.scarcityMax}
                onChange={(event) => updateConfig('scarcityMax', Number(event.target.value))}
              />
            </label>
            <label>
              Stock Range Max
              <input
                type="number"
                min="60"
                max="180"
                value={config.stockMax}
                onChange={(event) => updateConfig('stockMax', Number(event.target.value))}
              />
            </label>
          </div>
          <p className="control-note">
            Demand is generated after stock, then scaled to {config.scarcityMin}x to {config.scarcityMax}x
            total stock per material so the problem stays meaningfully scarce.
          </p>
        </div>
      </section>

      <section className="section-panel">
        <div className="section-header">
          <div>
            <p className="eyebrow">Dataset Summary</p>
            <h2>Sanity checks before any model runs</h2>
          </div>
        </div>
        <div className="metrics-grid">
          {metricCards([
            { label: 'Suppliers', value: formatNumber(datasetSummary.suppliers) },
            { label: 'Recipients', value: formatNumber(datasetSummary.recipients) },
            { label: 'Materials', value: formatNumber(datasetSummary.materials) },
            { label: 'Route options', value: formatNumber(datasetSummary.routeOptions) },
            { label: 'Total stock', value: formatNumber(datasetSummary.totalStock) },
            { label: 'Total demand', value: formatNumber(datasetSummary.totalDemand) },
            { label: 'Stock / demand', value: formatPercent(datasetSummary.stockToDemandRatio) },
            { label: 'Weighted avg urgency', value: formatNumber(datasetSummary.weightedAvgUrgency, 2) },
          ])}
        </div>

        <div className="chart-grid">
          <article className="plot-card">
            <h3>Material balance</h3>
            <SafePlot
              data={[
                {
                  type: 'bar',
                  x: datasetSummary.materialBalances.map((row) => row.materialId),
                  y: datasetSummary.materialBalances.map((row) => row.stockQty),
                  name: 'Stock',
                  marker: { color: '#123c69' },
                },
                {
                  type: 'bar',
                  x: datasetSummary.materialBalances.map((row) => row.materialId),
                  y: datasetSummary.materialBalances.map((row) => row.demandQty),
                  name: 'Demand',
                  marker: { color: '#d97d54' },
                },
              ]}
              layout={{
                barmode: 'group',
                margin: { l: 40, r: 20, t: 20, b: 50 },
                paper_bgcolor: 'rgba(0,0,0,0)',
                plot_bgcolor: 'rgba(0,0,0,0)',
                font: { color: '#2c2a29' },
              }}
              config={{ displayModeBar: false, responsive: true }}
              className="plot"
              useResizeHandler
              fallback="Loading material balance chart..."
            />
          </article>

          <article className="plot-card">
            <h3>Urgency profile</h3>
            <SafePlot
              data={[
                {
                  type: 'histogram',
                  x: scenario.demands.map((row) => row.urgency),
                  marker: { color: '#f2b134' },
                  nbinsx: 10,
                },
              ]}
              layout={{
                margin: { l: 40, r: 20, t: 20, b: 40 },
                paper_bgcolor: 'rgba(0,0,0,0)',
                plot_bgcolor: 'rgba(0,0,0,0)',
                font: { color: '#2c2a29' },
              }}
              config={{ displayModeBar: false, responsive: true }}
              className="plot"
              useResizeHandler
              fallback="Loading urgency chart..."
            />
          </article>
        </div>
      </section>

      <section className="section-panel">
        <div className="section-header">
          <div>
            <p className="eyebrow">Model Comparison</p>
            <h2>Same demand, same evaluator, different decisions</h2>
          </div>
          <p className="section-text">
            The baseline ignores CO2 during allocation and serves demand greedily by urgency. The
            optimized model keeps urgency dominant, then uses transport emissions as a tie-breaker
            inside a global mixed-integer solve.
          </p>
        </div>

        {comparisonRows.length === 0 ? (
          <div className="empty-state">
            <p>Run the models to see fulfillment, urgency burden, and carbon metrics.</p>
          </div>
        ) : (
          <>
            <div className="metrics-grid">
              {comparisonRows.flatMap((summary) =>
                metricCards([
                  {
                    label: `${summary.modelName} fulfillment`,
                    value: formatPercent(summary.fulfillmentRate),
                  },
                  {
                    label: `${summary.modelName} urgency reduced`,
                    value: formatPercent(summary.urgencyBurdenReductionRate),
                  },
                  {
                    label: `${summary.modelName} transport CO2`,
                    value: formatNumber(summary.totalTransportCo2, 1),
                  },
                  {
                    label: `${summary.modelName} avg CO2 / unit`,
                    value: formatNumber(summary.avgCo2PerAllocatedUnit, 2),
                  },
                ]),
              )}
            </div>

            <article className="plot-card full-width">
              <h3>Baseline vs optimized</h3>
              <SafePlot
                data={[
                  {
                    type: 'bar',
                    name: 'Fulfillment rate',
                    x: comparisonRows.map((row) => row.modelName),
                    y: comparisonRows.map((row) => row.fulfillmentRate * 100),
                    marker: { color: '#123c69' },
                  },
                  {
                    type: 'bar',
                    name: 'Urgency reduction',
                    x: comparisonRows.map((row) => row.modelName),
                    y: comparisonRows.map((row) => row.urgencyBurdenReductionRate * 100),
                    marker: { color: '#d97d54' },
                  },
                  {
                    type: 'bar',
                    name: 'Transport CO2',
                    x: comparisonRows.map((row) => row.modelName),
                    y: comparisonRows.map((row) => row.totalTransportCo2),
                    yaxis: 'y2',
                    marker: { color: '#2a9d8f' },
                  },
                ]}
                layout={{
                  margin: { l: 40, r: 40, t: 20, b: 40 },
                  paper_bgcolor: 'rgba(0,0,0,0)',
                  plot_bgcolor: 'rgba(0,0,0,0)',
                  barmode: 'group',
                  font: { color: '#2c2a29' },
                  yaxis: { title: { text: 'Percent' } },
                  yaxis2: {
                    title: { text: 'Transport CO2' },
                    overlaying: 'y',
                    side: 'right',
                  },
                  legend: { orientation: 'h' },
                }}
                config={{ displayModeBar: false, responsive: true }}
                className="plot"
                useResizeHandler
                fallback="Loading comparison chart..."
              />
            </article>
          </>
        )}
      </section>

      <section className="section-panel">
        <div className="section-header">
          <div>
            <p className="eyebrow">Map View</p>
            <h2>Allocation flows across Brazil</h2>
          </div>

          <div className="toolbar">
            <select value={activeMapModel} onChange={(event) => setActiveMapModel(event.target.value as 'baseline' | 'optimized')}>
              <option value="optimized">Optimized model</option>
              <option value="baseline">Greedy baseline</option>
            </select>
            <select value={activeMaterialId} onChange={(event) => setActiveMaterialId(event.target.value)}>
              <option value="all">All materials</option>
              {scenario.materials.map((material) => (
                <option value={material.id} key={material.id}>
                  {material.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!activeEvaluation ? (
          <div className="empty-state">
            <p>The shipment map appears after you run the models.</p>
          </div>
        ) : (
          <article className="plot-card full-width">
            <SafePlot
              data={activeMapData}
              layout={{
                margin: { l: 0, r: 0, t: 0, b: 0 },
                paper_bgcolor: 'rgba(0,0,0,0)',
                geo: {
                  scope: 'south america',
                  center: { lat: -15, lon: -54 },
                  projection: { type: 'mercator' },
                  lataxis: { range: [-35, 7] },
                  lonaxis: { range: [-75, -30] },
                  showland: true,
                  landcolor: '#f3ead8',
                  showcountries: true,
                  countrycolor: '#c9b79c',
                  showocean: true,
                  oceancolor: '#dceaf2',
                  bgcolor: 'rgba(0,0,0,0)',
                },
                legend: { orientation: 'h' },
              }}
              config={{ displayModeBar: false, responsive: true }}
              className="plot map-plot"
              useResizeHandler
              fallback="Loading Brazil map..."
            />
          </article>
        )}
      </section>
    </main>
  )
}

export default App
