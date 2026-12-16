import {
  BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer,
  MultiFormatOneDReader, RGBLuminanceSource,
} from '@zxing/library';

// A UPC-A also reads as EAN-13. Keep the leading zero instead of shortening a GTIN.
const hints = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF,
  ]],
  [DecodeHintType.TRY_HARDER, true],
]);

function readRows(gray, width, height) {
  const source = new RGBLuminanceSource(gray, width, height);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  try {
    return new MultiFormatOneDReader(hints).decode(bitmap, hints).getText();
  } catch {
    return '';
  }
}

export function decodeBarcode({ data, width, height }) {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (data[p] + 2 * data[p + 1] + data[p + 2]) >> 2;
  }
  const code = readRows(gray, width, height);
  if (code) return code;

  // A phone can photograph a label sideways. ZXing already reads both row directions.
  const rotated = new Uint8ClampedArray(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rotated[x * height + y] = gray[y * width + x];
  }
  return readRows(rotated, height, width);
}
