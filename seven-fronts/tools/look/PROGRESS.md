# Look, second round (30 December)
- Trees: `bake.cjs` (serves the raw Poly Haven models from a local server, one JSON list of `trees-bake.json`) -> a<f>.png / n<f>.png per tree, then `tools/lighting/plants.py trees`
  with the list written by `trees.py <repo>`, `trees.py <repo> 2` sets every kind to its brightness, then `tools/lighting/manifest.py`. Sources (all CC0, Poly Haven): jacaranda_tree and
  tree_small_02 as oaks, searsia_lucida clusters on a trunk of our own as eucalyptus, acacia and citrus, pine_sapling_small as umbrella pine; the cypress is procedural.
  Which species stands where: `species()` in `src/world-decor.js`.
- Campaign map: `globe.py` (NASA GIBS pictures) -> lights, lightsw, relief, clouds in `assets/globe`; shader in `src/globe.js`.
- Paths point to the cloud machine.
