"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, BarChart3, Code2, RefreshCw, ShieldCheck } from "lucide-react";

export interface PlotlySpec {
  data: Record<string, unknown>[];
  layout: Record<string, unknown>;
  provenance?: {
    dataset_ref_id?: string;
    template_name?: string;
    x_col?: string;
    y_col?: string;
    y_cols?: string[];
    series_col?: string | null;
  };
}

type PlotlyModule = typeof import("plotly.js-dist-min").default;
let cachedPlotlyPromise: Promise<PlotlyModule> | null = null;

function loadPlotly(): Promise<PlotlyModule> {
  if (!cachedPlotlyPromise) {
    cachedPlotlyPromise = import("plotly.js-dist-min")
      .then((mod) => mod.default)
      .catch((err) => {
        cachedPlotlyPromise = null;
        throw err;
      });
  }
  return cachedPlotlyPromise;
}

function normalizeAxisTitle(
  rawTitle: unknown
): Record<string, unknown> | undefined {
  if (typeof rawTitle === "string" && rawTitle.trim()) {
    return {
      text: rawTitle,
      font: { color: "#94A3B8", size: 12 },
      standoff: 10,
    };
  }
  if (rawTitle && typeof rawTitle === "object") {
    const obj = rawTitle as Record<string, unknown>;
    const existingFont =
      obj.font && typeof obj.font === "object"
        ? (obj.font as Record<string, unknown>)
        : {};
    return {
      ...obj,
      font: { color: "#94A3B8", size: 12, ...existingFont },
    };
  }
  return undefined;
}

function normalizeChartTitle(rawTitle: unknown): Record<string, unknown> {
  if (typeof rawTitle === "string") {
    return {
      text: rawTitle,
      x: 0.02,
      font: { color: "#F8FAFC", size: 15, family: "Inter, system-ui, sans-serif" },
    };
  }
  if (rawTitle && typeof rawTitle === "object") {
    const obj = rawTitle as Record<string, unknown>;
    return {
      x: 0.02,
      ...obj,
      font: { color: "#F8FAFC", size: 15, family: "Inter, system-ui, sans-serif" },
    };
  }
  return {
    font: { color: "#F8FAFC", size: 15, family: "Inter, system-ui, sans-serif" },
  };
}

export function PlotlyChart({ spec }: { spec: PlotlySpec }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderQueueRef = useRef<Promise<void>>(Promise.resolve());
  const renderTokenRef = useRef<number>(0);
  const [showJson, setShowJson] = useState(false);
  const [plotStatus, setPlotStatus] = useState<"loading" | "ready" | "error">("loading");
  const [plotError, setPlotError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const traceCount = Array.isArray(spec.data) ? spec.data.length : 0;
  const isMultiSeries = traceCount > 1;

  // Purge Plotly instance only on actual unmount to avoid async cleanup races on updates.
  useEffect(() => {
    const el = containerRef.current;
    return () => {
      renderTokenRef.current += 1;
      if (!el) return;
      renderQueueRef.current = renderQueueRef.current
        .then(async () => {
          const Plotly = await loadPlotly();
          Plotly.purge(el);
        })
        .catch(() => {});
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !spec) return;

    const token = ++renderTokenRef.current;
    let cancelled = false;

    if (showJson) {
      renderQueueRef.current = renderQueueRef.current
        .then(async () => {
          const Plotly = await loadPlotly();
          Plotly.purge(el);
        })
        .catch(() => {});
      return;
    }

    setPlotStatus("loading");
    setPlotError(null);

    const runPlot = async () => {
      try {
        const Plotly = await loadPlotly();
        if (cancelled || token !== renderTokenRef.current || !containerRef.current) return;

        const darkTraces = (spec.data || []).map((trace) => {
          if (trace.type === "waterfall") {
            return {
              ...trace,
              cliponaxis: false,
              increasing: { marker: { color: "#10B981" } },
              decreasing: { marker: { color: "#F43F5E" } },
              totals: { marker: { color: "#38BDF8" } },
              connector: { line: { color: "#334155", width: 1.5, dash: "dot" } },
              textfont: { color: "#E2E8F0", size: 12 },
            };
          }
          return trace;
        });

        const baseLayout = (spec.layout || {}) as Record<string, unknown>;
        const baseXAxis =
          baseLayout.xaxis && typeof baseLayout.xaxis === "object"
            ? (baseLayout.xaxis as Record<string, unknown>)
            : {};
        const baseYAxis =
          baseLayout.yaxis && typeof baseLayout.yaxis === "object"
            ? (baseLayout.yaxis as Record<string, unknown>)
            : {};
        const baseLegend =
          baseLayout.legend && typeof baseLayout.legend === "object"
            ? (baseLayout.legend as Record<string, unknown>)
            : {};

        const showLegend =
          typeof baseLayout.showlegend === "boolean"
            ? baseLayout.showlegend
            : isMultiSeries;

        const firstTraceX = Array.isArray(darkTraces[0]?.x)
          ? (darkTraces[0].x as unknown[])
          : [];
        const hasManyCategories = firstTraceX.length >= 7;

        const xTitle = normalizeAxisTitle(baseXAxis.title);
        const yTitle = normalizeAxisTitle(baseYAxis.title);

        const layoutPayload: Record<string, unknown> = {
          ...baseLayout,
          title: normalizeChartTitle(baseLayout.title),
          font: { color: "#CBD5E1", size: 12, family: "Inter, system-ui, sans-serif" },
          paper_bgcolor: "rgba(0,0,0,0)",
          plot_bgcolor: "rgba(15, 23, 42, 0.45)",
          showlegend: showLegend,
          legend: {
            orientation: "h",
            x: 0,
            y: hasManyCategories ? -0.34 : -0.22,
            ...baseLegend,
            font: { color: "#CBD5E1", size: 11 },
            bgcolor: "rgba(0,0,0,0)",
          },
          xaxis: {
            ...baseXAxis,
            ...(xTitle ? { title: xTitle } : {}),
            automargin: true,
            tickangle: hasManyCategories ? -28 : baseXAxis.tickangle,
            gridcolor: "rgba(51, 65, 85, 0.35)",
            zerolinecolor: "rgba(51, 65, 85, 0.5)",
            tickfont: { color: "#94A3B8", size: 11 },
          },
          yaxis: {
            ...baseYAxis,
            ...(yTitle ? { title: yTitle } : {}),
            automargin: true,
            gridcolor: "rgba(51, 65, 85, 0.45)",
            zerolinecolor: "rgba(71, 85, 105, 0.7)",
            tickfont: { color: "#94A3B8", size: 11 },
          },
          hoverlabel: {
            bgcolor: "#0F172A",
            bordercolor: "#38BDF8",
            font: { color: "#F8FAFC", size: 12 },
          },
          autosize: true,
          height: showLegend ? 440 : 390,
          margin: {
            t: 72,
            l: 72,
            r: 24,
            b: showLegend ? (hasManyCategories ? 130 : 100) : 64,
          },
        };

        const configPayload = {
          responsive: true,
          displaylogo: false,
          modeBarButtonsToRemove: ["lasso2d", "select2d"],
        };

        if (typeof Plotly.react === "function") {
          await Plotly.react(el, darkTraces, layoutPayload, configPayload);
        } else {
          await Plotly.newPlot(el, darkTraces, layoutPayload, configPayload);
        }

        if (!cancelled && token === renderTokenRef.current) {
          setPlotStatus("ready");
          setPlotError(null);
        }
      } catch (err) {
        if (!cancelled && token === renderTokenRef.current) {
          setPlotStatus("error");
          setPlotError(err instanceof Error ? err.message : "Failed to render chart");
        }
      }
    };

    renderQueueRef.current = renderQueueRef.current.then(runPlot, runPlot);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (cancelled) return;
        loadPlotly()
          .then((Plotly) => {
            if (!cancelled && containerRef.current && Plotly.Plots?.resize) {
              Plotly.Plots.resize(containerRef.current);
            }
          })
          .catch(() => {});
      });
      observer.observe(el);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [spec, showJson, isMultiSeries, retryNonce]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/65 shadow-xl shadow-black/30 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <BarChart3 className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="text-xs font-semibold text-slate-100">
              Interactive Declarative Plotly Chart
            </h3>
            <p className="text-[11px] text-slate-400">
              Pydantic v2 validated · hydrated from verified out-of-band dataset (zero{" "}
              <code>exec()</code>)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {spec.provenance?.dataset_ref_id && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              {spec.provenance.dataset_ref_id.slice(0, 18)}…
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            <Code2 className="h-3 w-3" />
            {showJson ? "Chart View" : "JSON Spec"}
          </button>
        </div>
      </div>

      <div className="p-3">
        {showJson ? (
          <pre className="max-h-[420px] overflow-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3 font-mono text-[11px] text-sky-200">
            {JSON.stringify(spec, null, 2)}
          </pre>
        ) : (
          <div className="relative">
            {plotStatus === "loading" && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-950/40 text-xs text-slate-400">
                Rendering interactive chart…
              </div>
            )}
            {plotStatus === "error" && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>
                    Chart render failed{plotError ? `: ${plotError}` : "."} Switch to JSON Spec or retry.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-900/50 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-800/60"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry Chart
                </button>
              </div>
            )}
            <div ref={containerRef} className="min-h-[390px] w-full" />
          </div>
        )}
      </div>
    </div>
  );
}