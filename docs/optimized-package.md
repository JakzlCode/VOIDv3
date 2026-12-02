# Standalone optimization candidate

From the development tree, run `node scripts/build-optimized.mjs` with the existing pinned project dependencies, Node 22.13 or later, tar and xz on the build machine. The builder validates the full HTML and compares its decoded assets with an intermediate standalone build before publishing. It creates a new candidate directory if the target file already exists. End users need the HTML alone.

The normal source-download link in Credits downloads a .tar.xz archive. Extract it with an xz-capable archive utility. It contains the modular source, assets, notices, dependency source archives, tests, build scripts and dependency lockfile. The uncompressed tar must match the normal builder’s source download byte for byte. Large license downloads, source and WebAssembly use inert text templates in the HTML. The browser reads each payload when the associated function needs it. The application uses the same WebAssembly as Stage 5.

## Repeat a comparison

Run `npm test` for the automated regressions. The following commands produce measurements with synthetic local workloads. Use a separate process for each build, on the same computer, with no other benchmarks running. Use the original modular source with its matching artifact. The baseline backup contains that source. Extract it into a temporary directory and provide its pinned dependencies.

```sh
node --expose-gc tests/optimization-benchmark.mjs ARTIFACT CPU.json SOURCE_ROOT
node --experimental-vm-modules --expose-gc tests/optimization-workloads.mjs SOURCE_ROOT ARTIFACT WORKLOADS.json
node tests/optimization-panel-benchmark.mjs SOURCE_ROOT PANELS.json
node --expose-gc tests/stage4-benchmark.mjs SOURCE_ROOT LABEL
python3 scripts/optimization-inventory.py ARTIFACT INVENTORY.json
```

The benchmarks record samples and medians. Explicit collection applies to the labelled Node heap measurements. Browser paint, hardware responsiveness, live relay delay and real-world page readiness require a separate browser run. See the optimization report for the acceptance procedure.
