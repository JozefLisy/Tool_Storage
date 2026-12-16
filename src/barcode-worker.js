import { decodeBarcode } from './barcode.js';

self.onmessage = ({ data }) => self.postMessage(decodeBarcode(data));
