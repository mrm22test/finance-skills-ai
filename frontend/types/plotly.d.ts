declare module "plotly.js-dist-min" {
  const Plotly: {
    newPlot: (
      root: HTMLElement,
      data: Record<string, unknown>[],
      layout?: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<void>;
    react?: (
      root: HTMLElement,
      data: Record<string, unknown>[],
      layout?: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<void>;
    Plots?: {
      resize: (root: HTMLElement) => void;
    };
    purge: (root: HTMLElement) => void;
  };
  export default Plotly;
}
