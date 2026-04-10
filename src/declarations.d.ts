declare module 'javascript-lp-solver' {
  const solver: {
    Solve: (model: unknown) => Record<string, number>
  }

  export default solver
}
