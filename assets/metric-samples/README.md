# TNO paired examples

Original dataset: Alexander Toet, [TNO Image Fusion Dataset, version 2](https://doi.org/10.6084/m9.figshare.1008029.v2). Owner: TNO, Soesterberg, The Netherlands. Dataset license: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| Example | Archive paths | Output size |
| --- | --- | --- |
| tno (Farm) | Triclobs_images/Farm/Farm_IR.bmp and Farm_Vis.bmp | 472 × 371 |
| bench | DHV_images/bench/IR_37rad.bmp and VIS_37dhvR.bmp | 280 × 280 |

MMIFusion converted each source to 8-bit grayscale using round(0.299R + 0.587G + 0.114B) and lossless PNG, at the original dimensions. Each fused PNG was generated as floor((IR + VIS + 1) / 2), after grayscale conversion. It is a demonstration baseline.
