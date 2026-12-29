# Passport reader model

`ocrb_int.traineddata`: a Tesseract model trained on OCR-B, the typeface of the
two machine-readable lines of a passport. Used by `src/passports/`.

- Source: https://github.com/Shreeshrii/tessdata_ocrb (Apache-2.0, see `LICENSE`), unchanged.
- SHA-256: `814f0d862538249d4122db8d41807b08fd7c31181455df7f596a2ed5ce4434ee`

It is kept here so that the API never downloads anything to read a passport.
