#!/bin/sh
# b66 (owner 2026-12-14 "loading was slow"): the shipped three.js r187 files are minified copies of node_modules/three
# (MIT; licence comments kept). Run from game/ after npm install: sh tools/minify_vendor.sh
set -e
E="npx --yes esbuild@0.25.0"
$E node_modules/three/build/three.core.js --minify --format=esm --legal-comments=inline --outfile=vendor/three.core.js
$E node_modules/three/build/three.module.js --minify --format=esm --legal-comments=inline --outfile=vendor/three.module.js
for f in loaders/GLTFLoader utils/BufferGeometryUtils utils/SkeletonUtils environments/RoomEnvironment; do
  $E node_modules/three/examples/jsm/$f.js --minify --format=esm --legal-comments=inline --outfile=vendor/addons/$f.js
done
