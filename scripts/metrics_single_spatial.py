import numpy as np


def spatial_entropy(counts):
    positive = counts[counts > 0]
    if not positive.size:
        return None
    probabilities = positive / positive.sum()
    return float(-np.dot(probabilities, np.log2(probabilities)))


def spatial_gradients(gray):
    boundary = interior = nb = ni = 0
    blur = []
    for plane in (gray, gray.T):
        height, width = plane.shape
        if width < 2:
            continue
        slope = remaining = 0.
        step = max(1, 180000 // width)
        for y in range(0, height, step):
            slab = plane[y:y+step].astype(np.int32)
            diff = np.diff(slab, axis=1)
            square = diff ** 2
            grid = square[:, 7::8]
            b = int(grid.sum())
            boundary += b
            nb += grid.size
            interior += int(square.sum()) - b
            ni += square.size - grid.size
            if width >= 10:
                before = np.abs(diff[:, 4:-4])
                # Difference between adjacent nine-tap box means, valid footprint.
                after = np.abs(slab[:, 9:] - slab[:, :-9]) / 9
                slope += before.sum()
                remaining += np.minimum(before,after).sum()
        if slope:
            blur.append(float(remaining/slope))
    height, width = gray.shape
    xx = yy = xy = 0
    hist = np.zeros(18)
    step = max(1, 180000 // width)
    if width >= 3:
        for y in range(1, height-1, step):
            end = min(y+step,height-1)
            slab = gray[y-1:end+1].astype(np.int32)
            dx = slab[1:-1,2:] - slab[1:-1,:-2]
            dy = slab[2:,1:-1] - slab[:-2,1:-1]
            xx += (dx*dx).sum()
            xy += (dx*dy).sum()
            yy += (dy*dy).sum()
            angles = np.mod(np.arctan2(dy.astype(float),dx),np.pi)
            bins = np.floor(angles*(18/np.pi)).astype(np.intp) % 18
            hist += np.bincount(bins.ravel(),np.hypot(dx,dy).astype(float).ravel(),minlength=18)
    return {'BLUR-9': max(blur) if blur else None,
            'BEF-8': 3*max(0,boundary/nb-interior/ni)/np.log2(min(gray.shape)) if min(gray.shape)>=8 and nb and ni else None,
            'COHER': min(1.,np.hypot(float(xx-yy),2.*xy)/(xx+yy)) if xx+yy else None,
            'ORI-EN': spatial_entropy(hist)}


def spatial_runs(gray):
    if min(gray.shape) < 2:
        return {'GLRLM-SRE': None, 'GLRLM-LRE': None}
    q = gray // 16
    if q.shape[0] > q.shape[1]:
        q = q.T
    count, long_sum, short_sum = 0, 0., 0.
    def close(lengths):
        nonlocal count,long_sum,short_sum
        length = lengths.astype(float)
        squares = length * length
        count += length.size
        long_sum += squares.sum()
        short_sum += (1/squares).sum()
    height,width = q.shape
    for row in q:
        cuts = np.flatnonzero(row[1:] != row[:-1]) + 1
        close(np.diff(np.r_[0,cuts,width]))
    # Transport run lengths from the preceding row, retiring each finished run once.
    for shift in (-1,0,1):
        prev_slice = slice(max(0,-shift),width-max(0,shift))
        next_slice = slice(max(0,shift),width-max(0,-shift))
        lengths = np.ones(width,dtype=np.int32)
        for y in range(1,height):
            match = q[y,next_slice] == q[y-1,prev_slice]
            active = lengths[prev_slice]
            close(active[~match])
            if shift:
                close(lengths[:1] if shift < 0 else lengths[-1:])
            updated = np.ones_like(lengths)
            updated[next_slice] = np.where(match,active+1,1)
            lengths = updated
        close(lengths)
    return {'GLRLM-SRE': short_sum/count, 'GLRLM-LRE': long_sum/count}


def spatial_wavelets(gray):
    h,w = gray.shape
    hh = np.zeros(511,dtype=np.int64)
    fine = coarse = 0.
    # Plane pairs for noise and complete 4×4 squares for a common two-level domain.
    step = max(4, (180000 // w // 4)*4)
    for y in range(0,h-h%2,step):
        p = gray[y:min(h-h%2,y+step),:w-w%2].astype(np.int32)
        a,b,c,d = p[::2,::2],p[::2,1::2],p[1::2,::2],p[1::2,1::2]
        diag = a-b-c+d
        hh += np.bincount(np.abs(diag).ravel(),minlength=511)
        usable = np.s_[:2*(a.shape[0]//2), :2*(a.shape[1]//2)]
        detail = (a+b-c-d)**2 + (a-b+c-d)**2 + diag**2
        fine += detail[usable].sum() / 4
        approx = (a+b+c+d)[usable] / 2
        aa,bb,cc,dd = approx[::2,::2],approx[::2,1::2],approx[1::2,::2],approx[1::2,1::2]
        coarse += np.sum((aa+bb-cc-dd)**2 + (aa-bb+cc-dd)**2 + (aa-bb-cc+dd)**2) / 4
    n = hh.sum()
    sigma = None
    if n:
        middle = np.searchsorted(hh.cumsum(),[(n-1)//2,n//2],side='right')
        sigma = middle.mean() / (2*0.6744897501960817)
    return {'HAAR-FINE':fine/(fine+coarse) if fine+coarse else None,'HH-MAD':sigma}


def spatial_blocks(gray):
    height,width = gray.shape
    n = (height//8)*(width//8)
    if not n:
        return dict.fromkeys(('DCT-EN','DCT-HF','RMS-8','EN-8'))
    k = np.arange(8)
    basis = np.cos(np.pi/16*np.outer(k,2*k+1))*.5
    basis[0] /= np.sqrt(2)
    energy = np.zeros((8,8))
    rms = entropy = 0.
    terms = np.zeros(65)
    p = np.arange(1,65)/64
    terms[1:] = -p*np.log2(p)
    for y in range(0,height-7,8):
        for x in range(0,width-7,8*512):
            slab = gray[y:y+8,x:min(width-width%8,x+8*512)]
            blocks = slab.reshape(8,-1,8).transpose(1,0,2)
            # Subtract a constant per block to eliminate DC leakage in flat tiles.
            centered = blocks.astype(float)-blocks[:,:1,:1]
            dct = basis @ centered @ basis.T
            energy += (dct**2).sum(axis=0)
            rms += centered.std(axis=(1,2)).sum()
            groups = blocks + np.arange(blocks.shape[0])[:,None,None]*256
            frequencies = np.bincount(groups.ravel(), minlength=blocks.shape[0]*256)
            entropy += terms[frequencies].sum()
    energy[0,0] = 0
    total = energy.sum()
    high = energy[k[:,None]+k >= 8].sum()
    return {'DCT-EN': spatial_entropy(energy),'DCT-HF': high/total if total else None,
            'RMS-8': rms/n,'EN-8': entropy/n}


def single_spatial_measure(gray):
    """Twelve spatial and transform statistics for a 2-D uint8 image."""
    gray = np.asarray(gray)
    if gray.ndim!=2 or gray.size==0 or gray.dtype!=np.uint8:
        raise ValueError('Expected a nonempty 2D uint8 grayscale image')
    return {**spatial_gradients(gray),**spatial_runs(gray),
            **spatial_wavelets(gray),**spatial_blocks(gray)}
