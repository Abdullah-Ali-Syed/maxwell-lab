// Runs 1D FDTD validations off the main thread.
import { run1D } from './fdtd1d';
import type { Medium } from './em';

export type WorkerReq =
  | { type: 'run'; id: number; medium: Medium; f: number; n: number }
  | { type: 'sweep'; id: number; medium: Medium; f: number; ns: number[] };

self.onmessage = (e: MessageEvent<WorkerReq>) => {
  const q = e.data;
  if (q.type === 'run') {
    const t = performance.now();
    const r = run1D({ medium: q.medium, f: q.f, cellsPerLambda: q.n });
    (self as unknown as Worker).postMessage({ type: 'run', id: q.id, r, ms: performance.now() - t }, [r.z.buffer, r.mag.buffer, r.phase.buffer]);
  } else {
    for (const n of q.ns) {
      const r = run1D({ medium: q.medium, f: q.f, cellsPerLambda: n });
      (self as unknown as Worker).postMessage({
        type: 'sweep', id: q.id, n,
        alphaNum: r.alphaNum, alphaTrue: r.alphaTrue, betaNum: r.betaNum, betaTrue: r.betaTrue,
        gammaNum: r.gammaNum, gammaTrue: r.gammaTrue,
      });
    }
    (self as unknown as Worker).postMessage({ type: 'sweepDone', id: q.id });
  }
};
