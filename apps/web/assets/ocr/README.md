# Bundled Korean OCR

- Model: official PaddlePaddle `korean_PP-OCRv5_mobile_rec_onnx`, revision `5c6f574b8e2230adf4287b33e736d71b9fabd28e`, Apache-2.0.
- `korean-rec.onnx` is the unmodified `inference.onnx` from that revision (about 13.4 MB).
- `korean-dict.txt` contains the official Korean model's `PostProcess.character_dict` in its original order, one entry per line.
- `provenance.json` records source URLs and checksums.
- [`prepare-ocr-assets.mjs`](../../scripts/prepare-ocr-assets.mjs) checks these files against `provenance.json`, then copies the model and dictionary selected in [`ocr-model.config.mjs`](../../ocr-model.config.mjs) (the fine-tuned model by default) with ONNX Runtime Web's installed WASM runtime to `public/ocr`. Licenses and notices are distributed in the same directory.

Run `pnpm --filter @dfragon/web prepare:ocr-assets` from the repository root after [setting up the model](../../../../packages/models/README.md#받기).
