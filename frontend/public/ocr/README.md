# English receipt OCR data

`eng.traineddata` is the integerized English **tessdata_best** LSTM model
distributed by Tesseract.js in
[`@tesseract.js-data/eng@1.0.0`](https://github.com/naptha/tessdata),
from `4.0.0_best_int/eng.traineddata.gz` (decompressed locally),
distributed under the included Apache 2.0 license. This model, the worker,
and the WebAssembly core are served by SplitBite itself. Receipt images and
recognized text are processed in the browser, not sent to an OCR service.

Bundled model SHA-256:
`5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747`.

`runtime/` is generated from the locked npm dependencies by
`scripts/prepare-ocr.mjs` before development, build, and preview.
