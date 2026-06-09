# Gazebo & Pergola Wind + Snow Screening Calculator

A free, single-file, browser-based **preliminary screening calculator** for open-roof structures (gazebos, pergolas, and similar kit structures). It estimates wind pressures using the ASCE 7 open-building / free-roof method, snow loads per ASCE 7 Chapter 7, screens wood members per NDS allowable stress design, and summarizes anchorage demands — then produces a printable screening report.

**[Use the tool live → windcalculations.com](https://www.windcalculations.com)**

A free tool by **Oasis Engineering LLC** ([info@oasisengineering.com](mailto:info@oasisengineering.com)).

> ## ⚠️ Disclaimer — read first
>
> This tool is for **preliminary screening and education only**. It is **not engineering advice**, **not a construction document**, and **not a sealed or certified design**. No engineer has reviewed your inputs or results. Building codes, adopted ASCE 7 editions, design wind speeds, snow loads, and local amendments vary by jurisdiction and change over time — confirm all requirements with your local building department (AHJ).
>
> **Any real design decision — anchoring, reinforcing, or certifying a structure — requires a licensed Professional Engineer** who reviews your actual site, slab, members, connections, and local code requirements. The software is provided *as is*, without warranty of any kind. By using it you accept full responsibility for verifying all results. See [LICENSE](LICENSE).

## What it does

- **Wind (open / free roof):** net design pressures p = qh·G·C_N with G = 0.85, using components & cladding net pressure coefficients from ASCE 7-16/-22 Fig. 30.7-2 (pitched free roofs, = ASCE 7-10 Fig. 30.8-2), linearly interpolated on roof slope, stepped on effective wind area vs the zone width *a*, with clear / obstructed / envelope flow options. Global uplift uses the MWFRS free-roof load cases from Fig. 27.3-5 (with a conservative legacy Cn screen and an area-weighted option also selectable). Velocity pressure per ASCE 7-16 or 7-22 with correct per-edition Kd handling, the ±16 psf C&C minimum, and an h/L applicability flag.
- **Snow:** AHJ roof-snow direct entry, or ground-snow conversion Pf = 0.7·Ce·Ct·Is·Pg with the slope factor Cs (Fig. 7.4-1, slippery/non-slippery) and the Sec. 7.3.4 low-slope minimum. Roof live load Lr = 20·R1·R2 (Sec. 4.8). Snow and roof live combine as max(S, Lr). Unbalanced snow is flagged, not computed.
- **Wood members (screening):** rafters, beams, and posts checked against five ASD load cases (D+S, D+Lr, D+0.6W↓, D+0.45W↓+0.75S, 0.6W↑−0.6D) with NDS adjustment factors (automatic CD per load case: snow 1.15, roof live 1.25, wind 1.6; user CM, Ct, CF, Cr, CL), the NDS 3.7.1 column stability factor, and the NDS 3.9.2 bending + compression interaction. Strength and deflection verdicts are reported separately.
- **Anchorage:** per-anchor tension (direct net uplift + overturning) and shear at both strength and ASD levels, an anchor capacity check, and an *informational, upper-bound* single-anchor concrete breakout screen (ACI 318-19 Ch. 17 simplifications — it does **not** replace a real anchor design).
- **Output:** KPI dashboard, zone diagram, member/connection tables, copyable lead summary, JSON export, and a printable report with method citations and scope conditions.

### Honest limitations

- A **hip** free roof is not directly tabulated in ASCE 7; the pitched free-roof figures are used as the closest analog and this is disclosed in the report.
- Member checks use simplified tributary load distribution and user-entered sections/design values.
- The concrete breakout number is an upper bound that ignores group effects, pullout, side-face blowout, pryout, and seismic.
- Coefficients are engineer-overridable on purpose: the tool is a screening aid, the engineer of record is the authority.

## Verification

The computation core is exercised by `tests/verify.cjs` — ~50 checks that independently re-derive Kz, velocity pressure, zone width, interpolated C_N values (including the ASCE figures' own θ = 14.9° worked-example interpolation), zone pressures, MWFRS load cases, gross uplift, anchorage demands, Pf/Cs/Ps, Lr, per-load-case member ratios, the NDS 3.7.1 CP factor, the 3.9.2 interaction, the breakout screen, overrides, and method options.

```bash
node tests/verify.cjs
```

## Hosting

The tool is one self-contained `index.html` — no build step, no dependencies, no server-side code, no data collection (everything runs in the visitor's browser).

**GitHub Pages**

1. Push this folder to a GitHub repository.
2. Repo → Settings → Pages → Source: *Deploy from a branch*.
3. Pick your branch and `/ (root)`, save. Your tool will be live at `https://<user>.github.io/<repo>/`.

**Your own website**

Upload `index.html` anywhere static files are served, or embed it:

```html
<iframe src="https://your-domain.com/path/to/index.html"
        style="width:100%;height:1400px;border:0" title="Gazebo screening calculator"></iframe>
```

## Customizing

- **Branding/contact:** search `index.html` for `EDIT YOUR BRANDING` to update the footer; the "Email Results" address is in the `emailResults()` function (currently info@oasisengineering.com).
- **Defaults:** the "Load Sample Inputs" values live in `loadSample()`.

## A note on ASCE 7 and NDS

ASCE 7 and the NDS are copyrighted standards (ASCE/SEI and AWC respectively). This tool references published coefficient values and equations for engineering review purposes; obtain the standards themselves for design use, and confirm the edition your jurisdiction has adopted.

## License

[MIT](LICENSE), © 2026 Oasis Engineering LLC — free to use, copy, and modify, **with no warranty of any kind**.
