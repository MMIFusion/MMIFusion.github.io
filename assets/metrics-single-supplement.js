/* Focus autocorrelation and the single-image naturalness component of TMQI. */
(function (root) {
  'use strict';

  function focusCorrelation(image, width, height) {
    if (width < 3) return null;
    let total = 0;
    for (let y = 0; y < height; y++) {
      const end = (y + 1) * width;
      for (let i = y * width; i < end - 2; i++) {
        total += image[i] * (image[i + 1] - image[i + 2]);
      }
      total += image[end - 2] * image[end - 1];
    }
    return total;
  }

  function naturalness(image, width, height) {
    const block = 11, area = block * block;
    if (Math.min(width, height) < block) return null;
    let sum = 0, deviations = 0;
    for (const value of image) sum += value;
    for (let y = 0; y + block <= height; y += block) {
      for (let x = 0; x + block <= width; x += block) {
        let total = 0, squares = 0;
        for (let dy = 0; dy < block; dy++) {
          const start = (y + dy) * width + x;
          for (let i = start; i < start + block; i++) {
            total += image[i];
            squares += image[i] * image[i];
          }
        }
        deviations += Math.sqrt((area * squares - total * total) / (area * (area - 1)));
      }
    }
    const blocks = Math.floor(height / block) * Math.floor(width / block);
    const contrast = deviations / (blocks * 64.29);
    if (contrast <= 0 || contrast >= 1) return 0;
    const mode = 3.4 / (3.4 + 9.1);
    const brightnessZ = (sum / image.length - 115.94) / 27.99;
    const logScore = -0.5 * brightnessZ * brightnessZ + 3.4 * Math.log(contrast / mode)
      + 9.1 * (Math.log1p(-contrast) - Math.log1p(-mode));
    return Math.exp(Math.min(0, logScore));
  }

  function measure(image, width, height) {
    return {'voll-f4': focusCorrelation(image, width, height), 'tmqi-n': naturalness(image, width, height)};
  }
  root.MMIFusionSingleSupplement = {measure};
  if (typeof module === 'object' && module.exports) module.exports = root.MMIFusionSingleSupplement;
})(globalThis);
