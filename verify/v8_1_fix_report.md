# v8.1 file permission fix

`main.ts` now sets each copied output file to `0644` immediately after `copyFileSync`. This lets the owner overwrite `dashboard/a-model.js` and `dashboard/f-app.js` when the source files are `0444`.

- The normal build with system Node v24.22.1 exited 0. All output files matched `out8/` byte for byte.
- Read-only Git archives used `0444` files, `0555` directories, Node v22.21.0, the default `/input/snapshot.json`, and fresh `MAKEFUN_OUTPUT_DIR` directories. Base commit `3a97ad9` exited 1 with `EACCES` on `dashboard/a-model.js`. The fixed build exited 0. Both rewritten files had mode `0644`, and every output file matched `out8/` byte for byte.
- The requested `nobody` run remains unverified. The sandbox maps only UID 0, and switching to UID 65534 failed with `Invalid argument`. The read-only checks ran as UID 0 with no effective Linux capabilities and reproduced the original permission failure.

| File | SHA-256 in both fixed builds and `out8/` |
| --- | --- |
| `board.json` | `548760f96c3728dcca0e8f06ed4ad538845a81ea95c51c9f4f49027d8df570e4` |
| `dossier.json` | `2b5678ad9acb252edfcaec747babd12b098aa767c5c27c1ab3d2652273da386d` |
