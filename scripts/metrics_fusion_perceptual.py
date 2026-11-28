"""Perceptual and feature-information measures for registered 8-bit planes."""
import numpy as np


def perceptual_phase_covariance(x, y):
    """Local normalized mutual information from two corresponding sets of 3×3 features."""
    def marginals(raw):
        delta = raw - raw.min(axis=1, keepdims=True)
        total = delta.sum(axis=1, keepdims=True)
        p = np.divide(delta,total,out=np.full_like(delta,1/9),where=total>0)
        coords = np.arange(9)
        mu = p @ coords
        sd = np.sqrt(np.maximum(0,p @ (coords*coords) - mu*mu))
        return p, np.cumsum(p,axis=1), sd

    def entropy_terms(v):
        return -v*np.log2(np.where(v!=0,np.abs(v),1))
    p,P,sx = marginals(x)
    q,Q,sy = marginals(y)
    dp,dq = p-1/9,q-1/9
    z = np.sqrt(np.sum(dp**2,axis=1)*np.sum(dq**2,axis=1))
    c = np.divide(np.sum(dp*dq,axis=1),z,out=np.zeros_like(z),where=z>0)
    upper = np.minimum(P[:,:,None],Q[:,None,:])
    lower = np.maximum(0,P[:,:,None]+Q[:,None,:]-1)
    extreme = np.where(c[:,None,None]>=0,upper,lower)
    cov = np.sum(extreme-P[:,:,None]*Q[:,None,:],axis=(1,2))
    mix = np.divide(c*sx*sy,cov,out=np.zeros_like(c),where=np.abs(cov)>1e-14)
    independent = p[:,:,None]*q[:,None,:]
    bounded = np.diff(np.diff(np.pad(extreme,((0,0),(1,0),(1,0))),axis=1),axis=2)
    joint = independent + mix[:,None,None]*(bounded-independent)
    marginal = np.sum(entropy_terms(p)+entropy_terms(q),axis=1)
    score = np.divide(2*(marginal-np.sum(entropy_terms(joint),axis=(1,2))),marginal,
                      out=np.zeros_like(c),where=marginal>0)
    return np.where(np.all(x==y,axis=1),1,score)


def perceptual_fmi(planes):
    if min(planes[0].shape)<3: return None
    windows = [np.lib.stride_tricks.sliding_window_view(p,(3,3)) for p in planes]
    h,w = windows[0].shape[:2]
    total = 0.
    for y in range(0,h,24):
        for x in range(0,w,40):
            a,b,f = [v[y:y+24,x:x+40].swapaxes(-1,-2).reshape(-1,9).astype(float) for v in windows]
            total += np.sum(perceptual_phase_covariance(a,f))+np.sum(perceptual_phase_covariance(b,f))
    return total/(2*h*w)


def perceptual_dct(image):
    out = image.astype(float)
    for axis in (1,0):
        temp = np.moveaxis(out,axis,-1)
        n = temp.shape[-1]
        order = np.r_[np.arange(0,n,2),np.arange(1,n,2)[::-1]]
        phase = np.exp(-1j*np.pi*np.arange(n)/(2*n))
        scale = np.full(n,np.sqrt(2/n)); scale[0]=np.sqrt(1/n)
        temp = np.real(np.fft.fft(temp[...,order],axis=-1)*phase)*scale
        out = np.moveaxis(temp,-1,axis)
    return np.floor(out*1e8+.5)/1e8



def perceptual_meyer_tiles(p):
    """One discrete Meyer level, symmetric extension, then [cA,cH;cV,cD]."""
    half=np.array([-1.009999956941423e-12, 8.519459636796214e-09, -1.111944952595278e-08, -1.0798819539621958e-08, 6.066975741351135e-08, -1.0866516536735883e-07, 8.200680650386481e-08, 1.1783004497663934e-07, -5.506340565252278e-07, 1.1307947017916706e-06, -1.489549216497156e-06, 7.367572885903746e-07, 3.20544191334478e-06, -1.6312699734552807e-05, 6.554305930575149e-05, -0.0006011502343516092, -0.002704672124643725, 0.002202534100911002, 0.006045814097323304, -0.006387718318497156, -0.011061496392513451, 0.015270015130934803, 0.017423434103729693, -0.03213079399021176, -0.024348745906078023, 0.0637390243228016, 0.030655091960824263, -0.13284520043622938, -0.035087555656258346, 0.44459300275757724, 0.7445855923188063])
    lo=np.r_[0.,half,half[-2::-1]]
    hi=lo[::-1]*np.where(np.arange(62)%2,1,-1)
    def split(x,axis):
        x=np.moveaxis(x,axis,-1)
        n=x.shape[-1]; count=(n+61)//2
        # Pad 60 at the leading edge so output k reads input 2k+1-j.
        padded=np.pad(x,[(0,0),(60,61)],mode='symmetric')
        low=sum(weight*padded[...,61-j:61-j+2*count:2] for j,weight in enumerate(lo))
        high=sum(weight*padded[...,61-j:61-j+2*count:2] for j,weight in enumerate(hi))
        return np.moveaxis(low,-1,axis),np.moveaxis(high,-1,axis)
    ll,hl=split(p.astype(float),1)
    approx,horiz=split(ll,0);vert,detail=split(hl,0)
    tiled=np.block([[approx,horiz],[vert,detail]])
    lo,hi=tiled.min(),tiled.max()
    return np.floor((tiled-lo)/(hi-lo)*1e12+.5)/1e12 if hi>lo else np.ones_like(tiled)


def perceptual_haar(planes):
    def features(p):
        p = np.pad(p.astype(float),((0,p.shape[0]%2),(0,p.shape[1]%2)))
        p = (p[::2,::2]+p[1::2,::2]+p[::2,1::2]+p[1::2,1::2])/4
        h,w = p.shape
        for direction in (0,1):
            bands = []
            for side in (2,4,8):
                half=side//2
                buf=np.pad(p,half)
                integral=np.pad(buf,((1,0),(1,0))).cumsum(axis=0).cumsum(axis=1)
                def box(top,left,bottom,right):
                    return (integral[bottom:bottom+h,right:right+w]-integral[top:top+h,right:right+w]-
                            integral[bottom:bottom+h,left:left+w]+integral[top:top+h,left:left+w])
                whole=box(1,1,side+1,side+1)
                part=box(1,1,side+1,half+1) if direction else box(1,1,half+1,side+1)
                bands.append(np.abs(2*part-whole)/side)
            yield bands
    total=np.zeros(2); weights=np.zeros(2)
    for a,b,f in zip(*(features(p) for p in planes)):
        for k,src in enumerate((a,b)):
            sim=sum((2*u*v+30)/(u*u+v*v+30) for u,v in zip(src[:2],f[:2]))/2
            weight=np.maximum(src[2],f[2])
            weights[k]+=weight.sum();total[k]+=np.sum(weight/(1+np.exp(-4.2*sim)))
    if (weights==0).any():return None
    s=total/weights
    return float(np.mean((np.log(s/(1-s))/4.2)**2))


def perceptual_blur(p,k,same=False):
    if same:
        side=len(k)//2
        p=np.pad(p,side)
    h,w=p.shape;n=len(k)
    a=sum(v*p[:,j:j+w-n+1] for j,v in enumerate(k))
    return sum(v*a[j:j+h-n+1] for j,v in enumerate(k))


def perceptual_viff(planes):
    if min(planes[0].shape)<41:return None
    a,b,f=[p.astype(float) for p in planes]
    noise=.005*255**2
    score=0.
    for level,weight in enumerate((1,0,.15,1)):
        n=(16>>level)+1
        k=np.exp(-.5*((np.arange(n)-(n-1)/2)/(n/5))**2);k/=k.sum()
        if level: a,b,f=[perceptual_blur(p,k)[::2,::2] for p in (a,b,f)]
        if not weight:continue
        mf=perceptual_blur(f,k); vf=np.maximum(0,perceptual_blur(f*f,k)-mf*mf)
        def model(p):
            m=perceptual_blur(p,k);v=perceptual_blur(p*p,k)-m*m
            c=perceptual_blur(p*f,k)-m*mf
            v=np.where(v<1e-10,0,v);g=np.where((v>0)&(vf>=1e-10),np.maximum(0,c/(v+1e-10)),0)
            r=np.maximum(1e-10,vf-g*c)
            return g,np.log1p(g*g*v/(r+noise))/np.log(10)+1e-7,np.log1p(v/noise)/np.log(10)+1e-7
        ga,na,da=model(a);gb,nb,db=model(b)
        mix=(ga < gb-1e-10).astype(float)
        score+=weight*np.sum(mix*na+(1-mix)*nb)/np.sum(mix*da+(1-mix)*db)
    return score/2.15


def perceptual_csf(planes):
    if any(p.min()==p.max() and p.max()!=0 for p in planes):return None,None
    a,b,f=[np.floor((p.astype(float)-float(p.min()))*255/(float(p.max())-float(p.min()))+.5) if p.max()!=0 else np.zeros_like(p,dtype=float) for p in planes]
    h,w=f.shape
    x=np.arange(w);y=np.arange(h)
    r=np.hypot(np.minimum(y,h-y)[:,None],np.minimum(x,w-x)[None,:])
    cb=np.exp(-(r/(15*15.387))**2)-.7622*np.exp(-(r/(15*1.3456))**2)
    r=r/4
    cv=2.6*(.0192+.144*r)*np.exp(-(.144*r)**1.1)
    def contrast(p):
        filtered=np.fft.ifft2(np.fft.fft2(p)*cb).real
        def bl(s):
            k=np.exp(-.5*(np.arange(-15,16)/s)**2)/(s*np.sqrt(2*np.pi))
            return perceptual_blur(filtered,k,same=True)
        small,large=bl(2),bl(4)
        c=np.abs(np.divide(small,large,out=np.ones_like(small),where=large!=0)-1)
        return np.divide(c**3,c*c+.0001,out=np.zeros_like(c),where=c>1e-12)
    ca,cb_map,cf=[contrast(p) for p in (a,b,f)]
    def match(p):
        hi=np.maximum(p,cf)
        return np.divide(np.minimum(p,cf),hi,out=np.ones_like(hi),where=hi!=0)
    aa=ca**2;bb=cb_map**2;mask=aa+bb>1e-24
    qcb=np.mean((aa*match(ca)+bb*match(cb_map))[mask]/(aa+bb)[mask]) if mask.any() else None
    def blocks(p):
        padded=np.pad(p,((0,(-h)%16),(0,(-w)%16)))
        return np.sum(padded.reshape((h+15)//16,16,(w+15)//16,16),axis=(1,3))
    numerator=0.;denominator=0.
    for p in (a,b):
        pad=np.pad(p,1)
        dx=pad[:-2,2:]+2*pad[1:-1,2:]+pad[2:,2:]-pad[:-2,:-2]-2*pad[1:-1,:-2]-pad[2:,:-2]
        dy=pad[2:,:-2]+2*pad[2:,1:-1]+pad[2:,2:]-pad[:-2,:-2]-2*pad[:-2,1:-1]-pad[:-2,2:]
        activity=blocks((dx*dx+dy*dy)**2.5)
        error=np.fft.ifft2(np.fft.fft2(p-f)*cv).real
        numerator+=np.sum(activity*blocks(error*error)/256);denominator+=activity.sum()
    return qcb,numerator/denominator if denominator else None


def fusion_perceptual_measure(a,b,f,allow_large_fft=False):
    planes=(a,b,f)
    has_patch=min(a.shape)>=3
    fft_fits=allow_large_fft or (a.size<=2073600 and max(a.shape)<=8192)
    qcb,qcv=perceptual_csf(planes) if fft_fits else (None,None)
    return {'FMI-PIXEL':perceptual_fmi(planes),
            'FMI-GRAD':perceptual_fmi([np.gradient(p.astype(float),axis=1) for p in planes]) if has_patch else None,
            'FMI-DCT':perceptual_fmi([perceptual_dct(p) for p in planes]) if has_patch and fft_fits else None,
            'FMI-WAVELET':perceptual_fmi([perceptual_meyer_tiles(p) for p in planes]) if has_patch and fft_fits else None,
            'HaarPSI':perceptual_haar(planes),'VIFF':perceptual_viff(planes),'QCB':qcb,'QCV':qcv}
