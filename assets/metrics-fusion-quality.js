/* Grayscale full-reference IQA, with the two fusion sources pooled as stated in the catalogue. */
(function (root) {
  'use strict';

  const scaleWeights = [0.096, 0.596, 0.289, 0.019];
  const gaussian = Array.from({length: 11}, (_, i) => Math.exp(-((i - 5) ** 2) / 4.5));
  const gaussianTotal = gaussian.reduce((sum, value) => sum + value);
  for (let i = 0; i < gaussian.length; ++i) gaussian[i] /= gaussianTotal;

  function gradients(input, w, h) {
    const out = new Float64Array(w * h);
    const stride = w + 2;
    const padded = new Float64Array(stride * (h + 2));
    for (let y = 0; y < h; ++y) {
      padded.set(input.subarray(y * w, (y + 1) * w), (y + 1) * stride + 1);
    }
    for (let y = 0; y < h; ++y) {
      for (let x = 0; x < w; ++x) {
        const i = (y + 1) * stride + x + 1;
        const tl = padded[i - stride - 1], tr = padded[i - stride + 1];
        const bl = padded[i + stride - 1], br = padded[i + stride + 1];
        const gx = tr + padded[i + 1] + br - tl - padded[i - 1] - bl;
        const gy = bl + padded[i + stride] + br - tl - padded[i - stride] - tr;
        out[y * w + x] = Math.sqrt(gx * gx + gy * gy) / 3;
      }
    }
    return out;
  }

  function halfMean(img, w, h) {
    const nw = Math.ceil(w / 2);
    const out = new Float64Array(nw * Math.ceil(h / 2));
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = y * w + x;
        let value = img[i];
        if (x + 1 < w) value += img[i + 1];
        if (y + 1 < h) {
          value += img[i + w];
          if (x + 1 < w) value += img[i + w + 1];
        }
        out[(y / 2) * nw + x / 2] = value / 4;
      }
    }
    return out;
  }

  function multiScaleGradients(planes, w, h) {
    if (Math.min(w, h) < 17) return null;
    const weighted = [0, 0];
    for (let level = 0; level < scaleWeights.length; ++level) {
      const [a, b, f] = planes.map(p => gradients(p, w, h));
      for (const [j, source] of [a, b].entries()) {
        let mean = 0, sumSquares = 0;
        for (let i = 0; i < f.length; ++i) {
          const x = source[i], y = f[i];
          const sim = 1 - (x - y) ** 2 / (x*x + y*y - 0.5*x*y + 170);
          const change = sim - mean;
          mean += change / (i + 1);
          sumSquares += change * (sim - mean);
        }
        weighted[j] += scaleWeights[level] * sumSquares / f.length;
      }
      if (level + 1 < scaleWeights.length) {
        planes = planes.map(p => halfMean(p, w, h));
        w = Math.ceil(w / 2); h = Math.ceil(h / 2);
      }
    }
    return (Math.sqrt(weighted[0]) + Math.sqrt(weighted[1])) / 2;
  }

  // Keep only complete Gaussian windows. Two passes compute E[X] and E[X²].
  function localVariances(pixels, w, h) {
    const nw = w - 10, nh = h - 10;
    const first = new Float64Array(11*nw), second = new Float64Array(11*nw);
    const variance = new Float64Array(nw*nh);
    for (let y = 0; y < h; ++y) {
      const slot = (y % 11)*nw;
      for (let x = 0; x < nw; ++x) {
        let a = 0, b = 0;
        for (let k = 0; k < 11; ++k) {
          const value = pixels[y*w + x + k];
          a += gaussian[k] * value;
          b += gaussian[k] * value * value;
        }
        first[slot+x] = a; second[slot+x] = b;
      }
      if (y < 10) continue;
      const slots = gaussian.map((_, k) => ((y-10+k) % 11)*nw);
      for (let x = 0; x < nw; ++x) {
        let a = 0, b = 0;
        for (let k = 0; k < 11; ++k) {
          a += gaussian[k] * first[slots[k]+x]; b += gaussian[k] * second[slots[k]+x];
        }
        variance[(y-10)*nw+x] = Math.max(0, b - a*a);
      }
    }
    return variance;
  }

  function varianceQuality(planes, w, h) {
    if (Math.min(w, h) < 11 || (w - 10) * (h - 10) < 2) return null;
    const fusion = localVariances(planes[2], w, h);
    const n = fusion.length;
    const meanF = fusion.reduce((sum, x) => sum + x, 0) / n;
    let score = 0;
    for (const input of [planes[0], planes[1]]) {
      const source = localVariances(input, w, h);
      const meanS = source.reduce((sum, x) => sum + x, 0) / n;
      let cov = 0, varianceSum = 0;
      for (let i = 0; i < n; ++i) {
        const x = source[i] - meanS, y = fusion[i] - meanF;
        cov += x * y; varianceSum += x*x + y*y;
      }
      const meanAgreement = (2*meanS*meanF + 6.5025)/(meanS*meanS + meanF*meanF + 6.5025);
      score += meanAgreement * (2*cov + (n-1)*58.5225)/(varianceSum + (n-1)*58.5225);
    }
    return score / 2;
  }

  const lumaQuant = [
    16,11,10,16,24,40,51,61, 12,12,14,19,26,58,60,55, 14,13,16,24,40,57,69,56,
    14,17,22,29,51,87,80,62, 18,22,37,56,68,109,103,77, 24,35,55,64,81,104,113,92,
    49,64,78,87,103,121,120,101, 72,92,95,98,112,100,103,99
  ];
  const csf = lumaQuant.map(q => Number((25.73509 / q).toFixed(6)));
  const maskingWeights = lumaQuant.map(q => Number(((10/q)**2).toFixed(6)));
  const cosines = Float64Array.from({length: 64}, (_, i) => {
    const k = i >> 3, x = i % 8;
    return (k === 0 ? Math.sqrt(1/8) : 0.5) * Math.cos(Math.PI * (2*x+1)*k/16);
  });

  function blockSpectrum(pixels, start, stride, scratch, coefficients, quadrants) {
    let sum = 0, sq = 0;
    quadrants.fill(0);
    for (let y = 0; y < 8; ++y) {
      const row = start + y*stride;
      for (let x = 0; x < 8; ++x) {
        const p = pixels[row+x];
        sum += p; sq += p*p;
        quadrants[2*(y>>2) + (x>>2)] += p;
      }
      for (let k = 0; k < 8; ++k) {
        let dot = 0;
        for (let x = 0; x < 8; ++x) dot += pixels[row+x] * cosines[k*8+x];
        scratch[y*8+k] = dot;
      }
    }
    let energy = 0;
    for (let v = 0; v < 8; ++v) {
      for (let u = 0; u < 8; ++u) {
        let dot = 0;
        for (let y = 0; y < 8; ++y) dot += cosines[v*8+y] * scratch[y*8+u];
        const i = v*8+u;
        coefficients[i] = i === 0 ? sum / 8 : dot;
        if (i) energy += dot*dot*maskingWeights[i];
      }
    }
    const totalVariation = sq - sum*sum/64;
    if (totalVariation === 0) return 0;
    let within = sq;
    for (const q of quadrants) within -= q*q/16;
    // The reference estimates the 4×4 and 8×8 sample variances with their own degrees of freedom.
    return Math.sqrt(energy * 1.05 * Math.max(0, within) / totalVariation) / 32;
  }

  function blockQuality(planes, w, h) {
    const blocks = Math.floor(w/8) * Math.floor(h/8);
    if (!blocks) return [null, null];
    const spectra = planes.map(() => new Float64Array(64));
    const scratch = new Float64Array(64), quadrants = new Float64Array(4);
    let error = 0, visible = 0;
    for (let y = 0; y + 8 <= h; y += 8) {
      for (let x = 0; x + 8 <= w; x += 8) {
        const masks = planes.map((p, j) => blockSpectrum(p, y*w+x, w, scratch, spectra[j], quadrants));
        for (let s = 0; s < 2; ++s) {
          const masking = Math.max(masks[s], masks[2]);
          for (let i = 0; i < 64; ++i) {
            const amplitude = Math.abs(spectra[s][i] - spectra[2][i]);
            const residual = i === 0 ? amplitude : Math.max(0, amplitude - masking/maskingWeights[i]);
            error += (amplitude*csf[i])**2;
            visible += (residual*csf[i])**2;
          }
        }
      }
    }
    return [error, visible].map(e => e === 0 ? Infinity : 10 * Math.log10(255**2 * 128 * blocks / e));
  }

  const pyramidKernel = [0.05, 0.25, 0.4, 0.25, 0.05];
  const normKernel = [
    4,4,5,4,4, 4,3,4,3,4, 5,4,5,4,5, 4,3,4,3,4, 4,4,5,4,4
  ];
  const luminance = Float64Array.from({length: 256}, (_, i) => (5 + 175*(i/255)**2.2)**(1/2.6));

  function boundaryTable(length, repeatEdge) {
    const indices = new Int32Array(length+4);
    for (let i = -2; i < length+2; ++i) {
      let j = i;
      if (j < 0) j = -j - (repeatEdge ? 1 : 0);
      if (j >= length) j = 2*length - j - (repeatEdge ? 1 : 2);
      indices[i+2] = j;
    }
    return indices;
  }

  function pyramidReduce(input, w, h) {
    const nw = Math.ceil(w/2), nh = Math.ceil(h/2);
    const ix = boundaryTable(w,true), iy = boundaryTable(h,true);
    const tmp = new Float64Array(nw*h), out = new Float64Array(nw*nh);
    for (let y = 0; y < h; ++y) {
      for (let x = 0; x < nw; ++x) {
        let sum = 0;
        for (let k = 0; k < 5; ++k) sum += pyramidKernel[k] * input[y*w + ix[2*x+k]];
        tmp[y*nw+x] = sum;
      }
    }
    for (let y = 0; y < nh; ++y) {
      for (let x = 0; x < nw; ++x) {
        let sum = 0;
        for (let k = 0; k < 5; ++k) sum += pyramidKernel[k] * tmp[iy[2*y+k]*nw+x];
        out[y*nw+x] = sum;
      }
    }
    return out;
  }

  function expandedValue(plane, center, left, right, odd) {
    return odd ? 0.5*(plane[center] + plane[right]) :
      0.1*plane[left] + 0.8*plane[center] + 0.1*plane[right];
  }

  function pyramidBand(input, coarse, w, h) {
    const nw = Math.ceil(w/2), nh = Math.ceil(h/2);
    const tmp = new Float64Array(w*nh);
    for (let y = 0; y < nh; ++y) {
      for (let x = 0; x < w; ++x) {
        const j = x >> 1, row = y*nw;
        tmp[y*w+x] = expandedValue(coarse, row+j, row+Math.max(0,j-1), row+Math.min(nw-1,j+1), x%2);
      }
    }
    const band = new Float64Array(w*h);
    for (let y = 0; y < h; ++y) {
      const j = y >> 1, left = w*Math.max(0,j-1), right = w*Math.min(nh-1,j+1);
      for (let x = 0; x < w; ++x) {
        band[y*w+x] = input[y*w+x] - expandedValue(tmp, j*w+x, left+x, right+x, y%2);
      }
    }
    return band;
  }

  function normalizeBand(band, w, h, level, last) {
    const sigma = last ? 4.86 : 0.17;
    const result = new Float64Array(band.length);
    if (level >= 5) {
      for (let i = 0; i < band.length; ++i) result[i] = band[i] / (sigma + Math.abs(band[i]));
      return result;
    }
    const absolute = Float64Array.from(band, Math.abs);
    const ix = boundaryTable(w,false), iy = boundaryTable(h,false);
    for (let y = 0; y < h; ++y) {
      for (let x = 0; x < w; ++x) {
        let sum = 0;
        for (let j = 0; j < 5; ++j) {
          const row = iy[y+j]*w;
          for (let k = 0; k < 5; ++k) sum += normKernel[5*j+k] * absolute[row+ix[x+k]];
        }
        result[y*w+x] = band[y*w+x] / (sigma + sum/100);
      }
    }
    return result;
  }

  function pyramidDistance(planes, w, h) {
    const levels = Math.floor(Math.log2(Math.min(w,h))) - 2;
    if (levels < 1) return null;
    const current = planes.map(p => {
      const mapped = new Float64Array(p.length);
      for (let i = 0; i < p.length; ++i) mapped[i] = luminance[p[i]];
      return mapped;
    });
    const sums = [0,0];
    for (let j = 0; j < levels; ++j) {
      const last = j === levels-1;
      // Transform one input at a time so high-resolution images do not retain three sets of bands.
      function nextBand(s) {
        const p = current[s];
        const coarse = last ? null : pyramidReduce(p,w,h);
        current[s] = coarse;
        return normalizeBand(last ? p : pyramidBand(p,coarse,w,h), w,h,j,last);
      }
      const fusion = nextBand(2);
      for (let s = 0; s < 2; ++s) {
        const source = nextBand(s);
        let sq = 0;
        for (let i = 0; i < w*h; ++i) sq += (source[i] - fusion[i])**2;
        sums[s] += (sq/(w*h))**0.3;
      }
      w = Math.ceil(w/2); h = Math.ceil(h/2);
    }
    return ((sums[0]/levels)**(1/0.6) + (sums[1]/levels)**(1/0.6)) / 2;
  }

  function measure(a,b,f,w,h) {
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 ||
        ![a,b,f].every(p => p && p.length === w*h)) throw Error('三幅灰度图需尺寸相同且非空');
    const planes = [a,b,f].map(p => p.subarray ? p : Float64Array.from(p));
    const [hvs, masked] = blockQuality(planes,w,h);
    return {
      'ms-gmsd': multiScaleGradients(planes,w,h), qilv: varianceQuality(planes,w,h),
      nlpd: pyramidDistance(planes,w,h), 'psnr-hvs': hvs, 'psnr-hvs-m': masked
    };
  }
  root.MMIFusionQuality = {measure};
  if (typeof module === 'object' && module.exports) module.exports = root.MMIFusionQuality;
})(typeof globalThis !== 'undefined' ? globalThis : this);
