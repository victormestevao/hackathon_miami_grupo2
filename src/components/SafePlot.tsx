import type { ReactElement } from 'react'
import { useEffect, useState } from 'react'

type SafePlotProps = {
  data: unknown[]
  layout?: Record<string, unknown>
  config?: Record<string, unknown>
  className?: string
  useResizeHandler?: boolean
  fallback?: string
}

type PlotComponent = (props: SafePlotProps) => ReactElement

function SafePlot({
  fallback = 'Loading chart...',
  ...props
}: SafePlotProps) {
  const [PlotComponent, setPlotComponent] = useState<PlotComponent | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    import('react-plotly.js')
      .then((module) => {
        if (!cancelled) {
          const loaded: unknown = module.default
          const resolved =
            typeof loaded === 'function'
              ? (loaded as PlotComponent)
              : typeof loaded === 'object' && loaded !== null && 'default' in loaded
                ? (loaded.default as PlotComponent)
                : null

          if (resolved) {
            setPlotComponent(() => resolved)
          } else {
            setLoadError('Plot component did not resolve correctly')
          }
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Unknown Plotly load error'
          setLoadError(message)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) {
    return <div className="plot-fallback">Chart unavailable: {loadError}</div>
  }

  if (!PlotComponent) {
    return <div className="plot-fallback">{fallback}</div>
  }

  return <PlotComponent {...props} />
}

export default SafePlot
