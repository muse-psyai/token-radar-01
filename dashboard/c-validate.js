// The radar's validation checks, attached to the shared model (a-model.js) as
// RadarModel.analyse - recomputed from the shipped inputs on every load:
// leave-one-out over every peer, and a time split at 2024-12-19, each scored
// for the base predictor and for the full board formula (base x the peer's
// own momentum x maturity). The board's range is the central half of the
// full formula's leave-one-out ratios.
(() => {
  const M = typeof window !== 'undefined' ? window.RadarModel : require('./a-model.js');
  const SPLIT_DATE = '2024-12-19';
  const multErr = (pred, actual) => Math.max(pred / actual, actual / pred);
  const peerFactors = (inputs, p) =>
    M.momentumFactor(p.change_7d) * M.maturityFactor(M.monthsListed(p.listed_at, inputs.as_of));

  let cacheFor = null;
  let cacheVal = null;
  function analyse(inputs) {
    if (cacheFor === inputs) return cacheVal;
    const pts = M.peerPoints(inputs);
    const fit = M.fitCurve(pts);
    const loo = { c: [], i: [], cf: [], inf: [], ratios: [] };
    for (const p of pts) {
      const rest = pts.filter((q) => q !== p);
      const predC = M.curveAt(M.fitCurve(rest), p.tvl);
      const predI = incumbentPredictor(rest)(p);
      const f = peerFactors(inputs, p);
      loo.c.push(multErr(predC, p.mcap));
      loo.i.push(multErr(predI, p.mcap));
      loo.cf.push(multErr(predC * f, p.mcap));
      loo.inf.push(multErr(predI * f, p.mcap));
      loo.ratios.push(p.mcap / (predC * f));
    }
    for (const k of ['c', 'i', 'cf', 'inf', 'ratios']) loo[k].sort((a, b) => a - b);
    const dated = pts.filter((p) => p.listed_at !== null);
    const train = dated.filter((p) => p.listed_at < SPLIT_DATE);
    const test = dated.filter((p) => p.listed_at >= SPLIT_DATE);
    const trainFit = M.fitCurve(train);
    const trainInc = incumbentPredictor(train);
    const splitErr = (pred) => test.map((p) => multErr(pred(p), p.mcap)).sort((a, b) => a - b);
    const ts = {
      c: splitErr((p) => M.curveAt(trainFit, p.tvl)),
      i: splitErr((p) => trainInc(p)),
      cf: splitErr((p) => M.curveAt(trainFit, p.tvl) * peerFactors(inputs, p)),
      inf: splitErr((p) => trainInc(p) * peerFactors(inputs, p)),
    };
    cacheVal = { pts, fit, anchor100: M.curveAt(fit, 100000000),
      bandQ1: M.quartile(loo.ratios, 1), bandQ3: M.quartile(loo.ratios, 3),
      looCurve: M.median(loo.c), looIncumbent: M.median(loo.i),
      looFullCurve: M.median(loo.cf), looFullInc: M.median(loo.inf),
      splitDate: SPLIT_DATE, splitTrain: train.length, splitTest: test.length,
      tsCurve: M.median(ts.c), tsIncumbent: M.median(ts.i),
      tsFullCurve: M.median(ts.cf), tsFullInc: M.median(ts.inf) };
    // Calibration: a band set only from the training peers' own leave-one-out
    // ratios (full formula), then read against the later cohort's caps.
    const trainRatios = [];
    for (const p of train) {
      const rest = train.filter((q) => q !== p);
      trainRatios.push(p.mcap / (M.curveAt(M.fitCurve(rest), p.tvl) * peerFactors(inputs, p)));
    }
    trainRatios.sort((a, b) => a - b);
    cacheVal.calibQ1 = M.quartile(trainRatios, 1);
    cacheVal.calibQ3 = M.quartile(trainRatios, 3);
    cacheVal.calibCover = 0; cacheVal.calibBelow = 0; cacheVal.calibAbove = 0;
    for (const p of test) {
      const r = p.mcap / (M.curveAt(trainFit, p.tvl) * peerFactors(inputs, p));
      if (r < cacheVal.calibQ1) cacheVal.calibBelow++;
      else if (r > cacheVal.calibQ3) cacheVal.calibAbove++;
      else cacheVal.calibCover++;
    }
    cacheFor = inputs;
    return cacheVal;
  }

  function winsorise(ratio) { return Math.min(4, Math.max(0.02, ratio)); }
  function incumbentPredictor(pts) {
    const global = pts.map((p) => winsorise(p.mcap / p.tvl)).sort((a, b) => a - b);
    const gMed = M.median(global);
    const byCat = new Map();
    for (const p of pts) {
      const arr = byCat.get(p.category) || [];
      arr.push(winsorise(p.mcap / p.tvl));
      byCat.set(p.category, arr);
    }
    for (const arr of byCat.values()) arr.sort((a, b) => a - b);
    return (p) => {
      const cat = byCat.get(p.category);
      if (!cat || cat.length === 0) return p.tvl * gMed;
      return p.tvl * ((cat.length * M.median(cat) + 6 * gMed) / (cat.length + 6));
    };
  }

  M.analyse = analyse;
})();
