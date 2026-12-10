import 'server-only';
import QRCode from 'qrcode';
import { isValidPublicUrl } from '@/lib/qr-url';

function assertPrintable(url: string) {
  if (!isValidPublicUrl(url)) throw new Error('Refusing to encode an invalid or unsafe URL');
}
export async function qrSvg(url: string): Promise<string> {
  assertPrintable(url);
  return QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
}
export async function qrPng(url: string): Promise<Buffer> {
  assertPrintable(url);
  return QRCode.toBuffer(url, { type: 'png', margin: 2, width: 1024, errorCorrectionLevel: 'M' });
}
