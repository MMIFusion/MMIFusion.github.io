// Full-resolution 8-bit descriptors. Storage is bounded by fixed-size histograms.
(function (root) {
  'use strict';

  // Order statistics are interpolated at (n - 1)q, including even-length medians.
  function quantile(histogram, count, q) {
    const position = (count - 1) * q;
    const lower = Math.floor(position), upper = Math.ceil(position);
    let seen = 0, a = 0;
    for (let i = 0; i < histogram.length; i++) {
      const next = seen + histogram[i];
      if (seen <= lower && lower < next) a = i;
      if (upper < next) return a + (position - lower) * (i - a);
      seen = next;
    }
  }

  function distribution(hist, n) {
    let total = 0, uniformity = 0;
    for (let k = 0; k < 256; k++) {
      total += k * hist[k];
      uniformity += (hist[k] / n) ** 2;
    }
    const median = quantile(hist, n, .5), mean = total / n;
    // Twice the absolute deviation is an integer even for half-integer medians.
    const deviations = new Uint32Array(511);
    let m2 = 0, m3 = 0, m4 = 0, best = 0, mass = 0, subtotal = 0;
    let min = 255, max = 0;
    for (let k = 0; k < 256; k++) {
      if (!hist[k]) continue;
      min = Math.min(min, k);
      max = Math.max(max, k);
      deviations[Math.abs(2 * (k - median))] += hist[k];
      const delta = k - mean, contribution = hist[k] / n * delta * delta;
      m2 += contribution;
      m3 += contribution * delta;
      m4 += contribution * delta * delta;
      mass += hist[k];
      subtotal += hist[k] * k;
      if (mass < n) {
        const diff = subtotal / mass - (total - subtotal) / (n - mass);
        best = Math.max(best, (mass / n) * ((n - mass) / n) * diff * diff);
      }
    }
    return {
      med: median, iqr: quantile(hist, n, .75) - quantile(hist, n, .25),
      mad: quantile(deviations, n, .5) / 2, skew: m2 ? m3 / m2 ** 1.5 : null,
      kurt: m2 ? m4 / (m2 * m2) - 3 : null, 'hist-u': uniformity,
      'otsu-eta': m2 ? Math.min(1, best / m2) : 0,
      mic: max + min ? (max - min) / (max + min) : null,
    };
  }

  // Pool unit lattice offsets E, S, SE, SW before symmetrization and normalization.
  function texture(counts) {
    const metricIds = ['glcm-con','glcm-hom','glcm-asm','glcm-cor','glcm-en',
      'glcm-max','glcm-den','glcm-iv','glcm-shade','glcm-prom'];
    let total = 0;
    for (const count of counts) total += 2 * count;
    if (!total) return Object.fromEntries(metricIds.map(key => [key,null]));

    const differences = new Float64Array(16), sums = new Float64Array(31), rows = new Float64Array(16);
    let contrast = 0, homogeneity = 0, asm = 0, entropy = 0, maxCount = 0, inverseVariance = 0;
    let sumOfLevels = 0;
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        const n = counts[i * 16 + j] + counts[j * 16 + i];
        if (!n) continue;
        const p = n / total, delta = Math.abs(i - j), delta2 = delta * delta;
        rows[i] += n;
        sums[i+j] += n;
        differences[delta] += n;
        sumOfLevels += i * n;
        contrast += p * delta2;
        homogeneity += p / (1 + delta2);
        asm += p * p;
        entropy -= p * Math.log2(p);
        maxCount = Math.max(maxCount,n);
        if (delta) inverseVariance += p / delta2;
      }
    }
    const mean = sumOfLevels/total;
    let variance = 0, covariance = 0, shade = 0, prominence = 0, differenceEntropy = 0;
    for (let i = 0; i < 16; i++) {
      variance += rows[i]/total * (i-mean)**2;
      for (let j = 0; j < 16; j++) {
        const n = counts[i * 16 + j] + counts[j * 16 + i];
        covariance += n/total * (i-mean) * (j-mean);
      }
      const p = differences[i]/total;
      if (p) differenceEntropy -= p * Math.log2(p);
    }
    for (let k = 0; k < sums.length; k++) {
      if (!sums[k]) continue;
      const d = k - 2*mean, p = sums[k]/total;
      shade += p * d**3;
      prominence += p * d**4;
    }
    // A mirrored sum distribution has exactly zero third central moment.
    const mirror = 4*mean;
    if (Number.isInteger(mirror) && sums.every((n,k) => n === (sums[mirror-k] || 0))) shade = 0;
    return {'glcm-con': contrast, 'glcm-hom': homogeneity, 'glcm-asm': asm,
      'glcm-cor': variance ? Math.max(-1,Math.min(1,covariance/variance)) : null,
      'glcm-en': entropy, 'glcm-max': maxCount/total, 'glcm-den': differenceEntropy,
      'glcm-iv': inverseVariance, 'glcm-shade': shade, 'glcm-prom': prominence};
  }

  function blockEnhancement(f, w, h) {
    const size = 8, cols = Math.floor(w / size), rows = Math.floor(h / size);
    if (!cols || !rows) return null;
    let total = 0;
    for (let y = 0; y < rows * size; y += size) {
      for (let x = 0; x < cols * size; x += size) {
        let min = 255, max = 0;
        for (let dy = 0; dy < size; dy++) {
          const start = (y + dy) * w + x;
          for (let i = start; i < start + size; i++) {
            min = Math.min(min, f[i]);
            max = Math.max(max, f[i]);
          }
        }
        total += 20 * Math.log((max + 1) / (min + 1));
      }
    }
    return total / (rows * cols);
  }

  function measure(f, w, h) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || f.length !== w * h)
      throw Error('图像尺寸无效');
    const hist = new Uint32Array(256), lbp = new Uint32Array(256), pairs = new Uint32Array(256);
    const interior = Math.max(0, w - 2) * Math.max(0, h - 2);
    let tv = 0, brenner = 0, tenengrad = 0, lap = 0, lap2 = 0, modified = 0, noise = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, v = f[i], bin = (v >> 4) * 16;
        hist[v]++;
        if (x) {
          tv += Math.abs(v - f[i-1]);
          pairs[bin + (f[i-1] >> 4)]++;
        }
        if (y) {
          tv += Math.abs(v - f[i-w]);
          pairs[bin + (f[i-w] >> 4)]++;
          if (x) pairs[bin + (f[i-w-1] >> 4)]++;
          if (x+1 < w) pairs[bin + (f[i-w+1] >> 4)]++;
        }
        if (x >= 2) brenner += (v - f[i-2]) ** 2;
        if (!x || !y || x+1 === w || y+1 === h) continue;
        const nw = f[i-w-1], north = f[i-w], ne = f[i-w+1], west = f[i-1];
        const sw = f[i+w-1], south = f[i+w], se = f[i+w+1], east = f[i+1];
        const gx = ne + 2*east + se - nw - 2*west - sw;
        const gy = sw + 2*south + se - nw - 2*north - ne;
        tenengrad += gx*gx + gy*gy;
        const xx = west - 2*v + east, yy = north - 2*v + south;
        lap += xx + yy;
        lap2 += (xx + yy) ** 2;
        modified += Math.abs(xx) + Math.abs(yy);
        noise += Math.abs(nw + ne + sw + se + 4*v - 2*(north + south + west + east));
        const pattern = (nw >= v) | ((north >= v) << 1) | ((ne >= v) << 2) | ((east >= v) << 3) |
          ((se >= v) << 4) | ((south >= v) << 5) | ((sw >= v) << 6) | ((west >= v) << 7);
        lbp[pattern]++;
      }
    }
    let patternEntropy = 0;
    for (const count of lbp) if (count) {
      const p = count / interior;
      patternEntropy -= p * Math.log2(p);
    }
    return Object.assign(distribution(hist, f.length), {
      eme: blockEnhancement(f, w, h), tv: tv / f.length,
      bren: w > 2 ? brenner / ((w-2) * h) : null,
      ten: interior ? tenengrad / interior : null,
      'lap-var': interior ? Math.max(0, lap2 / interior - (lap / interior) ** 2) : null,
      sml: interior ? modified / interior : null,
      immer: interior ? Math.sqrt(Math.PI / 2) * noise / (6 * interior) : null,
      'lbp-en': interior ? patternEntropy : null,
    }, texture(pairs));
  }

  root.MMIFusionSingleExtra = {measure};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MMIFusionSingleExtra;
})(globalThis);
