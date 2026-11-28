// The radar's validation checks, attached to the shared model (a-model.js) as
// RadarModel.analyse: the size curve's fit, the held-out range the board
// carries, and the two checks that scored the curve against the model it
// replaced. The page and the program load this file right after a-model.js,
// so the numbers the method section shows are computed by this same code.
//   incumbent = the previous model as a predictor: each category's median
//               market-cap / TVL ratio, winsorised to [0.02, 4] and shrunk
//               toward the global median, (n x category + 6 x global)/(n + 6)
//   checks    = leave-one-out over every peer (each predicted from a fit made
//               without it), and a time split at 2024-12-19 (fit on the peers
//               listed before it, tested on the peers listed on or after it)
// Both checks predict recorded market caps in this one snapshot; launch
// prices are not observable, so they compare models, not prophecies.
(() => {
  const M = typeof window !== 'undefined' ? window.RadarModel : require('./a-model.js');
  const SPLIT_DATE = '2024-12-19';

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
  const multErr = (pred, actual) => Math.max(pred / actual, actual / pred);

  let cacheFor = null;
  let cacheVal = null;
  function analyse(inputs) {
    if (cacheFor === inputs) return cacheVal;
    const pts = M.peerPoints(inputs);
    const fit = M.fitCurve(pts);
    const looCurve = [], looInc = [], ratios = [];
    for (const p of pts) {
      const rest = pts.filter((q) => q !== p);
      const predC = M.curveAt(M.fitCurve(rest), p.tvl);
      const predI = incumbentPredictor(rest)(p);
      looCurve.push(multErr(predC, p.mcap));
      looInc.push(multErr(predI, p.mcap));
      ratios.push(p.mcap / predC);
    }
    looCurve.sort((a, b) => a - b);
    looInc.sort((a, b) => a - b);
    ratios.sort((a, b) => a - b);
    const dated = pts.filter((p) => p.listed_at !== null);
    const train = dated.filter((p) => p.listed_at < SPLIT_DATE);
    const test = dated.filter((p) => p.listed_at >= SPLIT_DATE);
    const trainFit = M.fitCurve(train);
    const trainInc = incumbentPredictor(train);
    const tsCurve = test.map((p) => multErr(M.curveAt(trainFit, p.tvl), p.mcap)).sort((a, b) => a - b);
    const tsInc = test.map((p) => multErr(trainInc(p), p.mcap)).sort((a, b) => a - b);
    cacheVal = { pts, fit, anchor100: M.curveAt(fit, 100000000),
      bandQ1: M.quartile(ratios, 1), bandQ3: M.quartile(ratios, 3),
      looCurve: M.median(looCurve), looIncumbent: M.median(looInc),
      splitDate: SPLIT_DATE, splitTrain: train.length, splitTest: test.length,
      tsCurve: M.median(tsCurve), tsIncumbent: M.median(tsInc) };
    cacheFor = inputs;
    return cacheVal;
  }

  M.analyse = analyse;
})();
