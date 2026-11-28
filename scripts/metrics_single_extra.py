import numpy as np


def single_extra_texture(gray):
    """16 gray levels; symmetric co-occurrence matrix pooled over four offsets."""
    quantized = gray.astype(np.uint16) // 16
    oriented = [
        (quantized[:, :-1], quantized[:, 1:]),
        (quantized[:-1], quantized[1:]),
        (quantized[:-1, :-1], quantized[1:, 1:]),
        (quantized[:-1, 1:], quantized[1:, :-1]),
    ]
    matrix = np.zeros(256, dtype=np.int64)
    for first, second in oriented:
        matrix += np.bincount((16 * first + second).ravel(), minlength=256)
    matrix = matrix.reshape(16, 16)
    mass = 2 * matrix.sum()
    if not mass:
        return dict.fromkeys(('GLCM-CON', 'GLCM-HOM', 'GLCM-ASM', 'GLCM-COR', 'GLCM-EN'))
    probability = (matrix + matrix.T) / mass
    i, j = np.indices(probability.shape)
    d2 = (i - j) ** 2
    mean = np.sum(probability * i)
    variance = np.sum(probability * (i - mean) ** 2)
    positive = probability[probability > 0]
    correlation = np.sum(probability * (i - mean) * (j - mean)) / variance if variance else None
    return {'GLCM-CON': np.sum(probability * d2),
            'GLCM-HOM': np.sum(probability / (1 + d2)),
            'GLCM-ASM': np.sum(probability ** 2),
            'GLCM-COR': float(np.clip(correlation, -1, 1)) if correlation is not None else None,
            'GLCM-EN': -np.sum(positive * np.log2(positive))}


def single_extra_measure(gray):
    """Extra statistics for a single 8-bit gray image. Undefined values are None."""
    gray = np.asarray(gray)
    if gray.ndim != 2 or gray.size == 0 or gray.dtype != np.uint8:
        raise ValueError('Expected a nonempty 2D uint8 grayscale image')
    height, width = gray.shape
    levels = np.arange(256)
    probabilities = np.bincount(gray.ravel(), minlength=256) / gray.size
    mean = np.dot(levels, probabilities)
    delta = levels - mean
    m2 = np.dot(delta ** 2, probabilities)
    quantiles = np.quantile(gray, [.25, .5, .75])
    med = quantiles[1]

    # Between-class variance for all thresholds that separate two nonempty classes.
    # Integer cumulative counts avoid rounding near the last occupied gray level.
    counts = np.bincount(gray.ravel(), minlength=256)
    below = counts.cumsum()
    sums = (levels * counts).cumsum()
    valid = (below > 0) & (below < gray.size)
    w0 = below[valid] / gray.size
    if valid.any():
        mean0 = sums[valid] / below[valid]
        mean1 = (sums[-1] - sums[valid]) / (gray.size - below[valid])
        between = np.max(w0 * (1 - w0) * (mean0 - mean1) ** 2)
    else:
        between = 0.
    low, high = int(gray.min()), int(gray.max())
    result = {'MED': med, 'IQR': quantiles[2] - quantiles[0],
              'MAD': np.median(np.abs(gray - med)),
              'SKEW': np.dot(delta ** 3, probabilities) / m2 ** 1.5 if m2 else None,
              'KURT': np.dot(delta ** 4, probabilities) / m2 ** 2 - 3 if m2 else None,
              'HIST-U': np.sum(probabilities ** 2), 'OTSU-ETA': min(1., between / m2) if m2 else 0.,
              'MIC': (high - low) / (high + low) if high + low else None}
    rows, cols = height // 8, width // 8
    if rows and cols:
        blocks = gray[:rows * 8, :cols * 8].reshape(rows, 8, cols, 8)
        maxima = blocks.max(axis=(1, 3)).astype(float)
        minima = blocks.min(axis=(1, 3)).astype(float)
        result['EME'] = 20 * np.log((maxima + 1) / (minima + 1)).mean()
    else:
        result['EME'] = None

    image = gray.astype(np.int32)
    result['TV'] = (np.abs(np.diff(image, axis=0)).sum() + np.abs(np.diff(image, axis=1)).sum()) / gray.size
    result['BREN'] = np.mean((image[:, 2:] - image[:, :-2]) ** 2) if width >= 3 else None
    if min(height, width) < 3:
        result.update(dict.fromkeys(('TEN', 'LAP-VAR', 'SML', 'IMMER', 'LBP-EN')))
    else:
        nw, n, ne = image[:-2, :-2], image[:-2, 1:-1], image[:-2, 2:]
        w, c, e = image[1:-1, :-2], image[1:-1, 1:-1], image[1:-1, 2:]
        sw, s, se = image[2:, :-2], image[2:, 1:-1], image[2:, 2:]
        gx, gy = ne + 2*e + se - nw - 2*w - sw, sw + 2*s + se - nw - 2*n - ne
        result['TEN'] = np.mean(gx*gx + gy*gy)
        xx, yy = w - 2*c + e, n - 2*c + s
        result['LAP-VAR'] = (xx + yy).var()
        result['SML'] = np.mean(np.abs(xx) + np.abs(yy))
        mask_response = nw + ne + sw + se + 4*c - 2*(n + s + e + w)
        result['IMMER'] = np.sqrt(np.pi / 2) * np.mean(np.abs(mask_response)) / 6
        codes = np.zeros(c.shape, dtype=np.uint8)
        for bit, neighbor in enumerate((nw, n, ne, e, se, s, sw, w)):
            codes |= (neighbor >= c).astype(np.uint8) << bit
        frequencies = np.bincount(codes.ravel())
        p = frequencies[frequencies > 0] / codes.size
        result['LBP-EN'] = -np.sum(p * np.log2(p))
    result.update(single_extra_texture(gray))
    return result
