# Image evaluation examples

## TNO · 农场 (Farm)

Alexander Toet / TNO, Soesterberg, The Netherlands. [TNO Image Fusion Dataset, version 2](https://doi.org/10.6084/m9.figshare.1008029.v2), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The two 472 × 371 inputs come from `Triclobs_images/Farm/Farm_IR.bmp` and `Farm_Vis.bmp`. MMIFusion converted the originals to 8-bit grayscale using round(0.299R + 0.587G + 0.114B) and stored lossless PNGs at their original dimensions. The single-image farm example is their rounded pixelwise mean.

## TNO · 行人 (Kaptein_1123)

The three 620 × 450 PNGs are the site maintainer’s supplied visible, infrared and fused files, respectively. MMIFusion preserved the exact supplied bytes as `entrance-vis.png`, `entrance-ir.png` and `entrance-fused.png`. The grayscale pixels in the visible and infrared inputs exactly match `Triclobs_images/Kaptein_1123/Kaptein_1123_Vis.bmp` and `Kaptein_1123_IR.bmp` from the TNO dataset above. The supplied fusion is the default for this scene.

## Fusion baselines

For every built-in scene, the lab can generate either the rounded pixelwise mean or the pixelwise maximum of the two 8-bit inputs. Synthetic pairs are 256 × 192 and include perpendicular ramps, checkers of two block sizes, all-black, all-white, mid-gray, and a black source paired with a white source. The black/white pair produces gray 128 by rounded mean and white 255 by maximum.
