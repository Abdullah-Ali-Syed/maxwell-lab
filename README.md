# Maxwell Lab

**From four equations to a propagating wave: an interactive, numerically validated field guide to Maxwell's equations and the lossless and lossy wave equations.**

Everything runs in the browser: no server, no plotting libraries, and the solvers are written from scratch in TypeScript.

## Modules

| # | Module | What it shows |
|---|--------|---------------|
| 01 | **Maxwell's equations, live** | The four laws in integral and differential form. Flux and circulation are summed numerically (720 points) and checked against the enclosed charge or current. Probe ∇·E and ∇×B anywhere. Includes Faraday's law with a solenoid, and the charging-capacitor argument for the displacement current. |
| 02 | **Deriving the wave equation** | A step-by-step curl-of-curl derivation for **E** and **B**, lossless and lossy, ending at the Helmholtz equation and γ = α + jβ. |
| 03 | **Plane-wave lab** | A 3D uniform plane wave in any (ε, μ, σ) medium, either unbounded or incident from vacuum with the exact Γ and τ. Linear or circular polarisation. |
| 04 | **FDTD sandbox** | A 2D TMz Yee solver with a Berenger split-field PML. Paint dielectrics, lossy material and PEC. Scenarios include diffraction, Young's slits, Snell, TIR, waveguides, a lens and a photonic-crystal waveguide. |
| 05 | **Lossy media explorer** | α, β, δ and θη from 1 kHz to 1 THz for real materials, with the good-conductor and good-dielectric approximations shown where they break down. |
| 06 | **Validation** | 1D FDTD (SI units) against the closed-form α, β and Γ, plus a grid-convergence sweep that shows the Yee scheme's second-order accuracy. |

## Physics notes

* Phasor convention: e^{jωt}, so ∂/∂t → jω.
* Lossy wave equation: ∇²E = μσ ∂E/∂t + με ∂²E/∂t² → ∇²E = jωμ(σ + jωε) E = γ²E.
* α is evaluated in a cancellation-free form, so it stays accurate when σ/ωε ≪ 1.
* The 1D validation fits Γ using the discrete Yee wavenumber, so numerical dispersion in the vacuum region does not bias the reflection estimate.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions**.
