// Review 13 regression tests - Gazebo & Pergola Wind + Snow Screening Calculator (index.html)
//
//   npm install --no-save jsdom
//   node --test tests/review13.test.cjs
//   R13_HTML=/path/to/another/index.html node --test tests/review13.test.cjs     (run against a different copy)
//
// Every test drives the real page through its form fields and reads what the page computed and
// printed. Expected values are hand formulas written out in this file - no calculator function is
// called to produce an expectation.
//   CONTROL    - behaviour that was already right; passes on the reviewed commit and on the fix.
//   REGRESSION - fails on e45e8e5f7aefb01dcaa76577f6c2bb11085efd7a, passes with the Review 13 fix.
// Coefficients marked [TOOL-CN] are the calculator's own tabulated C_N values. They are used only
// to follow the arithmetic; they were NOT verified against the ASCE 7 figures in this review.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { open, near, norm } = require("./r13-dom.cjs");

const HTML = process.env.R13_HTML || path.join(__dirname, "..", "index.html");

// Synthetic flat 12 ft x 16 ft open roof; everything else is the page's shipped default
// (ASCE 7-16, V = 115 mph, Exposure C, h = 9.5 ft, D = 900 lb, 4 posts, 2 anchors per post,
//  base width 11 ft, lateral coeff 0.60 at 8.5 ft).
const FLAT = { roofType: "lowslope", slopeDeg: 0, roofLength: 16, roofWidth: 12, meanRoofHeight: 9.5, flowCond: "envelope" };

// ---- hand values for the baseline -------------------------------------------------------------
const AREA = 16 * 12, D = 900, DPSF = D / AREA;
const KH_C = 2.01 * Math.pow(15 / 900, 2 / 9.5);            // Exposure C, z floored at 15 ft
const Q = 0.00256 * KH_C * 115 * 115 * 0.85;                 // psf, after Kd
const QG = Q * 0.85;                                         // psf, q*G
const LATERAL = Q * 0.60 * AREA;                             // lb, the page's drag screen (strength)
const OT_LINE = LATERAL * 8.5 / 11;                          // lb per post line
const OT_ANCHOR = OT_LINE / (2 * 2);                         // 2 posts on the line x 2 anchors per post

async function page(over) {
  const c = await open(HTML);
  c.setAll(Object.assign({}, FLAT, over || {}));
  const { inputs, results } = c.window.__lastCalc;
  return { c, d: inputs, r: results, conn: label => results.superstructure.connections.find(x => x.label.startsWith(label)) };
}

// ================================= CONTROLS =================================

test("CONTROL wind: Kh, q and C&C zone pressures follow q*G*C_N", async () => {
  const { c, r } = await page();
  near(r.Kh, KH_C, 5e-4, "Kh"); near(r.Kh, 0.8489, 5e-4, "Kh");
  near(r.qDesign, Q, 0.01, "q after Kd"); near(r.qDesign, 24.43, 0.01, "q after Kd");
  // [TOOL-CN] 0 deg, envelope, effective area 10 sf > a^2 = 9 sf: uplift C_N = -1.2 / -1.8 / -1.8
  near(r.pz1s, -QG * 1.2, 0.01, "Z1 uplift"); near(r.pz2s, -QG * 1.8, 0.01, "Z2 uplift"); near(r.pz3s, -QG * 1.8, 0.01, "Z3 uplift");
  assert.ok(r.pz1s < 0 && r.pz2s < 0 && r.pz3s < 0, "uplift pressures carry a negative sign");
  assert.ok(r.pz1p > 0 && r.pz2p > 0 && r.pz3p > 0, "downward pressures carry a positive sign");
  c.close();
});

test("CONTROL global uplift reconciles: sum of direct anchor tension = gross - 0.9D (strength), 0.6*gross - 0.6D (ASD)", async () => {
  const { c, d, r } = await page();
  const gross = QG * 1.3 * AREA;                             // [TOOL-CN] worst average C_N = -1.3
  near(r.grossUsed, gross, 0.5, "gross uplift");
  near(r.directStrength * d.nAnchors, gross - 0.9 * D, 0.5, "sum direct strength");
  near(r.directASD * d.nAnchors, 0.6 * gross - 0.6 * D, 0.5, "sum direct ASD");
  c.close();
});

test("CONTROL dead load credit: doubling D lowers direct anchor tension by 0.9*900/8 lb", async () => {
  const a = await page(), b = await page({ deadLoadTotal: 1800 });
  near(a.r.directStrength - b.r.directStrength, 0.9 * 900 / 8, 0.05, "direct tension change");
  a.c.close(); b.c.close();
});

test("CONTROL lateral screen and overturning couple (statics)", async () => {
  const { c, r } = await page();
  near(r.lateral, LATERAL, 0.5, "lateral"); near(r.otLine, OT_LINE, 0.5, "OT per line"); near(r.otAnchorStrength, OT_ANCHOR, 0.5, "OT per anchor");
  near(r.otAnchorASD, 0.6 * OT_ANCHOR, 0.5, "OT per anchor ASD");
  c.close();
});

test("CONTROL snow basis and roof live load", async () => {
  const pf = 0.7 * 0.9 * 1.2 * 1.0 * 20;                     // 15.12 psf
  let x = await page();                                      // low-slope, ground basis: minimum Is*pg = 20 psf applies
  near(x.r.snowBalanced, 20, 0.01, "flat ground-basis snow"); near(x.r.lrUsed, 20, 0.01, "Lr flat"); x.c.close();
  x = await page({ snowBasis: "roof", snowLoad: 35 });       // roof basis: entered value used directly
  near(x.r.snowBalanced, 35, 0.01, "roof-basis snow"); x.c.close();
  x = await page({ roofType: "gable", slopeDeg: 20 });       // Cs = 1 - (20-15)/(70-15) for slippery, Ct 1.2
  near(x.r.snowBalanced, pf * (1 - 5 / 55), 0.01, "gable 20 deg snow");
  const F = 12 * Math.tan(20 * Math.PI / 180);               // Lr = 20*R1*R2, R2 = 1.2 - 0.05F
  near(x.r.lrUsed, 20 * (1.2 - 0.05 * F), 0.01, "Lr 20 deg"); x.c.close();
});

test("CONTROL capCheck basis conversion: strength wind demand x0.6 against an ASD capacity", async () => {
  let x = await page({ gussetCap: 1000, connBasis: "ASD" });
  let g = x.conn("Gusset");
  near(g.demand, LATERAL / 4, 0.5, "gusset strength demand"); near(g.check.demandAtCapBasis, 0.6 * LATERAL / 4, 0.5, "gusset at ASD"); near(g.check.ratio, 0.6 * LATERAL / 4 / 1000, 1e-3, "ratio");
  x.c.close();
  x = await page({ gussetCap: 1000, connBasis: "Strength" });
  g = x.conn("Gusset");
  near(g.check.demandAtCapBasis, LATERAL / 4, 0.5, "gusset at strength");
  x.c.close();
});

const FULL = { panelCap: 60, panelBasis: "ASD", rtbCap: 300, beamPostCap: 2000, postMountCap: 2500, gussetCap: 1000, connBasis: "ASD",
  anchorBasis: "ASD", anchorTension: 2000, anchorShear: 2000, slabThickness: 4, edgeDistance: 4, superGate: "sealed", snowCapacity: 30 };
const printedDecision = c => norm([...c.el("report").querySelectorAll("h3")].find(h => /Decision/.test(h.textContent)).nextElementSibling.textContent);

test("CONTROL every capacity entered and passing -> Proceed; dropping one required connection capacity -> MISSING + Conditional in the print", async () => {
  let x = await page(FULL);
  assert.equal(x.r.superstructure.status, "pass"); assert.equal(x.r.decisionClass, "pass");
  assert.match(printedDecision(x.c), /^Proceed with defined engineering scope/);
  x.c.close();
  for (const drop of ["postMountCap", "rtbCap", "beamPostCap", "gussetCap", "panelCap"]) {
    x = await page(Object.assign({}, FULL, { [drop]: 0 }));
    assert.equal(x.r.superstructure.status, "missing", drop); assert.equal(x.r.decisionClass, "warn", drop);
    assert.match(printedDecision(x.c), /^Conditional proposal recommended/, drop);
    const rows = x.c.rowsUnder("report", /Panel and Connection Screen/).slice(1);
    assert.equal(rows.filter(r => /MISSING/.test(r[r.length - 1])).length, 1, drop + ": exactly one printed row reads MISSING");
    x.c.close();
  }
  x = await page(Object.assign({}, FULL, { anchorShear: 0 }));  // anchor capacity incomplete
  assert.equal(x.r.anchorStatus, "missing"); assert.equal(x.r.decisionClass, "warn"); x.c.close();
});

test("CONTROL AHJ-acceptance path with the superstructure check off stays an anchorage-scope Proceed", async () => {
  const x = await page(Object.assign({}, FULL, { superGate: "ahj", superMode: "ignore" }));
  assert.equal(x.r.decisionClass, "pass");
  assert.match(printedDecision(x.c), /AHJ superstructure acceptance is selected/);
  x.c.close();
});

// ================================ REGRESSIONS ================================

test("REGRESSION R13-G1 post mount demand is per POST: it does not change with anchors per post", async () => {
  const perPostFloor = (QG * 1.3 * AREA - 0.9 * D) / 4 + OT_LINE / 2;   // direct + lateral overturning per post, lb (strength)
  const seen = [];
  for (const app of [1, 2, 4]) {
    const x = await page({ anchorsPerPost: app, postMountCap: 700, connBasis: "ASD" });
    const pm = x.conn("Post mount");
    seen.push(pm.demand);
    assert.ok(pm.demand >= perPostFloor - 0.5, `anchorsPerPost=${app}: mount demand ${pm.demand.toFixed(1)} lb is below the per-post tension ${perPostFloor.toFixed(1)} lb`);
    assert.equal(pm.check.status, "fail", `anchorsPerPost=${app}: 700 lb ASD mount must fail (0.6 x ${perPostFloor.toFixed(0)} = ${(0.6 * perPostFloor).toFixed(0)} lb)`);
    x.c.close();
  }
  near(seen[1], seen[0], 0.5, "2 anchors/post vs 1"); near(seen[2], seen[0], 0.5, "4 anchors/post vs 1");
});

test("REGRESSION R13-G2 roof-to-beam bracket demand is not less than the rafter's own uplift end reaction", async () => {
  // clear flow: [TOOL-CN] zone-3 uplift C_N = -1.7 at 0 deg (area 10 sf > a^2); rafter 2 ft o.c. x 6 ft simple span
  const rafterEnd = (QG * 1.7 - 0.9 * DPSF) * 2 * 6 / 2;     // lb, W - 0.9D
  let x = await page({ flowCond: "clear", rtbCap: 100, connBasis: "ASD" });
  const b = x.conn("Roof-to-beam");
  assert.ok(b.demand >= rafterEnd - 0.5, `bracket demand ${b.demand.toFixed(1)} lb < rafter end reaction ${rafterEnd.toFixed(1)} lb`);
  assert.equal(b.check.status, "fail", "100 lb ASD bracket must fail against 0.6 x 186.5 = 111.9 lb");
  x.c.close();
  // control inside the same test: envelope flow, global average (5182.8/24 = 216 lb) exceeds the rafter reaction
  x = await page({ rtbCap: 100, connBasis: "ASD" });
  near(x.conn("Roof-to-beam").demand, QG * 1.3 * AREA / 24, 0.5, "envelope: global average governs");
  x.c.close();
});

test("REGRESSION R13-G3 anchor tension includes the MWFRS windward/leeward eccentricity, with consistent signs", async () => {
  // Statics, two post lines b = 11 ft apart, roof halves W/2 = 6 ft wide (resultants W/4 from centre):
  //   windward line = (up - 0.9D)/2 + qG*(CNL - CNW)*A*W/(8b) + OT_LINE
  //   leeward line  = (up - 0.9D)/2 - qG*(CNL - CNW)*A*W/(8b) - OT_LINE
  const couple = (cnw, cnl) => QG * (cnl - cnw) * AREA * 12 / 8 / 11;          // lb per line, + = windward heavier
  const lines = (cnw, cnl, ot) => { const u = (-QG * (cnw + cnl) / 2 * AREA - 0.9 * D) / 2, k = couple(cnw, cnl); return [u + k + ot, u - k - ot]; };

  // (a) envelope flow, shipped lateral screen. [TOOL-CN] Case A obstructed CNW -1.6 / CNL -1.0: the
  //     windward half is heavier, so the roof couple ADDS to the lateral overturning tension.
  const [windA] = lines(-1.6, -1.0, OT_LINE);
  near(windA, 4687.2, 0.5, "hand windward line, Case A obstructed");
  let x = await page();
  near(x.r.tensionStrength, windA / 4, 0.6, "critical anchor tension, envelope (strength)");
  // ASD line = (0.6up - 0.6D)/2 + 0.6*couple + 0.6*OT = 0.6 x strength line - 0.03D (0.6D credit instead of 0.6 x 0.9D)
  near(x.r.tensionASD, (0.6 * windA - 0.03 * D) / 4, 0.6, "critical anchor tension, envelope (ASD: 0.6W - 0.6D)");
  x.c.close();

  // (b) clear flow with the lateral force set to zero. [TOOL-CN] Case B clear CNW +0.2 / CNL -1.2:
  //     the leeward line takes (up - 0.9D)/2 + couple, more than twice the uniform share.
  const [, leeB] = lines(0.2, -1.2, 0);
  near(leeB, 1352.8, 0.5, "hand leeward line, Case B clear, no lateral");
  x = await page({ flowCond: "clear", lateralCoeff: 0 });
  near(x.r.tensionStrength, leeB / 4, 0.6, "critical anchor tension, clear flow without lateral force");
  x.c.close();

  // controls: no demand is lowered. Clear flow with the shipped lateral screen - the couple acts on
  // the line the lateral force pushes DOWN, so uniform share + lateral overturning still governs.
  x = await page({ flowCond: "clear" });
  near(x.r.tensionStrength, (QG * 0.5 * AREA - 0.9 * D) / 8 + OT_ANCHOR, 0.6, "clear flow, shipped lateral: unchanged");
  assert.ok(Math.max(...lines(0.2, -1.2, OT_LINE), ...lines(1.1, -0.3, OT_LINE)) < (QG * 0.5 * AREA - 0.9 * D) / 2 + OT_LINE, "hand check: neither clear case exceeds the uniform + lateral line");
  x.c.close();
  // legacy-Cn option has no CNW/CNL split, so nothing is added there
  x = await page({ globalMethod: "cn" });
  near(x.r.tensionStrength, (Q * 2.0 * AREA - 0.9 * D) / 8 + OT_ANCHOR, 0.6, "legacy Cn anchor tension unchanged");
  x.c.close();
});

test("REGRESSION R13-G4 'Proceed' is not shown when the superstructure check is off or the snow rating is unknown (sealed-data path)", async () => {
  let x = await page(Object.assign({}, FULL, { superMode: "ignore" }));
  assert.notEqual(x.r.decisionClass, "pass", "superstructure check off");
  assert.doesNotMatch(printedDecision(x.c), /Entered superstructure capacities and trial anchorage pass/);
  x.c.close();
  x = await page(Object.assign({}, FULL, { snowCapacity: 0 }));
  assert.notEqual(x.r.decisionClass, "pass", "snow rating unknown");
  assert.match(printedDecision(x.c), /snow rating is not entered/);
  x.c.close();
});

test("REGRESSION R13-G5 manufacturer moment capacity is compared with the largest ASD moment", async () => {
  // rafter 2 ft o.c., 6 ft simple span, roof snow 40 psf, zone-3 downward 37.38 psf (strength) [TOOL-CN +1.8]
  const wSnow = (DPSF + 40) * 2, wComb = (DPSF + 0.45 * QG * 1.8 + 0.75 * 40) * 2;
  const mSnow = wSnow * 36 / 8, mComb = wComb * 36 / 8;      // 402.2 and 463.6 lb-ft
  assert.ok(mComb > mSnow);
  let x = await page({ snowBasis: "roof", snowLoad: 40, rafterCap: 420 });
  let raf = x.r.superstructure.members[0];
  near(raf.cap.demand, mComb, 0.6, "moment compared with the capacity"); assert.equal(raf.cap.status, "fail"); assert.equal(raf.strengthStatus, "fail");
  x.c.close();
  x = await page({ snowBasis: "roof", snowLoad: 20, rafterCap: 420 });   // control: the same case governs both ways
  raf = x.r.superstructure.members[0];
  near(raf.cap.ratio, (DPSF + 0.45 * QG * 1.8 + 0.75 * 20) * 2 * 36 / 8 / 420, 2e-3, "control ratio"); assert.equal(raf.cap.status, "pass");
  x.c.close();
});

test("REGRESSION R13-G7 Kz is not taken below 15 ft in Exposure D (C and B unchanged)", async () => {
  let x = await page({ exposure: "D" });
  near(x.r.Kh, 2.01 * Math.pow(15 / 700, 2 / 11.5), 5e-4, "Kh Exposure D, ASCE 7-16"); x.c.close();
  x = await page({ exposure: "D", codeEd: "ASCE7-22" });
  near(x.r.Kh, 2.41 * Math.pow(15 / 1935, 2 / 11.5), 5e-4, "Kh Exposure D, ASCE 7-22"); x.c.close();
  x = await page({ exposure: "C" }); near(x.r.Kh, 0.8489, 5e-4, "Kh Exposure C"); x.c.close();
  x = await page({ exposure: "B" }); near(x.r.Kh, 2.01 * Math.pow(30 / 1200, 2 / 7), 5e-4, "Kh Exposure B left at the 30 ft floor"); x.c.close();
});

test("REGRESSION R13-G8 printed connection table states the capacity basis, the converted demand and the ratio", async () => {
  const x = await page(Object.assign({}, FULL, { postMountCap: 5000 }));
  const rows = x.c.rowsUnder("report", /Panel and Connection Screen/);
  const pm = rows.find(r => /^Post mount/.test(r[0]));
  const text = pm.join(" | ");
  assert.match(text, /Strength/, "demand basis printed"); assert.match(text, /5000 ASD/, "capacity basis printed");
  const chk = x.conn("Post mount").check;
  assert.ok(text.includes(chk.demandAtCapBasis.toFixed(1)), "demand at capacity basis printed"); assert.ok(text.includes("= " + chk.ratio.toFixed(2)), "ratio printed");
  x.c.close();
});

test("REGRESSION R13-G6/G9 print discloses the low-slope method and does not cite a 7-16 figure number for ASCE 7-22", async () => {
  let x = await page();
  assert.match(x.c.text("report"), /low-slope\/flat option is ALSO screened with the pitched free-roof coefficients/);
  x.c.close();
  x = await page({ codeEd: "ASCE7-22" });
  assert.doesNotMatch(x.c.text("report"), /ASCE 7-22 Fig\. 30\.7-2/);
  x.c.close();
  x = await page({ roofType: "gable", slopeDeg: 20 });       // control: no low-slope sentence for a pitched roof
  assert.doesNotMatch(x.c.text("report"), /low-slope\/flat option is ALSO/);
  x.c.close();
});
