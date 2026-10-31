# Mask probe 2 rejected before output

`ValueError: Background seed (395, 369) is not a candidate`

The manually selected seed landed on a purple hair boundary (RGB 110,107,139), not on the intended enclosed background. The tool refused it; no processed PNG was saved. Probe 3 uses the verified interior point (410,375), RGB 248,248,248 approximately. Thresholds are unchanged; previous parameters and this failed directory are retained.
