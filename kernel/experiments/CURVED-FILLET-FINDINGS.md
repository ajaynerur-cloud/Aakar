# Curved-edge variable fillet - attempt and findings (NOT integrated, nothing in the app uses it)

Prototype: curved-variable-fillet-prototype.js (run with node from kernel/test context; it needs test/_earcut.js and dist/aakar-kernel.js).
Case: circular rim between a plane (top) and a cylinder (side), radius varying around the rim.

What it does: at stations along the edge it solves the rolling ball numerically against the real face surfaces (centre at distance r from both faces, in the plane normal to the edge), takes the two contact points and the arc between them, and builds a closed tool solid (arc strips + air-side lead-ins) which is cut from the body.

Results
* constant radius: valid body, volume within the tessellation error of the exact torus round (K.roundEdge already does this exactly).
* variable radius: works only with very few stations (<= 24, crude, volume error several %). With a usable number of stations the boolean fails ("non-manifold ... duplicate half-edge").
* Not parameter sensitive: lead-in size, lift off the face, station count 32..128, amplitude down to 1e-6 all fail.
* Cause (diagnosed): kernel booleans work on TESSELLATIONS. The tool's contact curve lies on the exact cylinder, but the body's cylinder is a 24-gon, so the near-tangent blend facets cut it at shallow angles and produce slivers. Constant radius survives only because every station is identical. An exact blend needs an exact free-form blend surface and surface-surface intersection with exact tangent trimming, which this kernel does not have.
* Option not built: align stations to the body's own cylinder tessellation (works only for plane/cylinder rims, accuracy limited by that tessellation).

Straight-edge exact variable fillet (cone / two cones) is in delta23-25 and is unaffected.
