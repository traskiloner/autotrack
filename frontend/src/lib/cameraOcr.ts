import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { parseReceiptOcrText, type ParsedReceiptData } from '@autotrack/shared/receiptOcr';

/**
 * Captures a photo using the native Capacitor Camera plugin on Android (allowing camera or gallery),
 * or falls back to a browser file picker with camera capture hint on Web.
 */
export async function pickOrCaptureImage(): Promise<File | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const photo = await Camera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: CameraSource.Prompt,
        promptLabelHeader: 'Seleccionar imagen',
        promptLabelPhoto: 'Elegir de la galería',
        promptLabelPicture: 'Hacer foto con la cámara',
        promptLabelCancel: 'Cancelar',
      });

      if (!photo.webPath) return null;
      const response = await fetch(photo.webPath);
      const blob = await response.blob();
      const ext = photo.format === 'png' ? 'png' : 'jpg';
      const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
      return new File([blob], `captura-${Date.now()}.${ext}`, { type: mime });
    } catch {
      // User cancelled or camera unavailable
      return null;
    }
  }

  return new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png';
    input.capture = 'environment';
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.onchange = () => {
      const file = input.files?.[0] || null;
      cleanup();
      resolve(file);
    };

    input.addEventListener('cancel', () => {
      cleanup();
      resolve(null);
    });

    input.click();
  });
}

export interface ReceiptScanResult {
  file: File;
  parsed: ParsedReceiptData;
  rawText: string;
}

/**
 * Lazy-loads Tesseract.js on demand (so it adds 0 KB to initial app startup)
 * and extracts structured fuel / invoice fields from an image file.
 */
export async function scanReceiptImageFile(
  file: File,
  onStatus?: (statusText: string) => void
): Promise<ReceiptScanResult> {
  onStatus?.('Cargando motor OCR...');
  const Tesseract = await import('tesseract.js');
  onStatus?.('Analizando texto del ticket...');

  const result = await Tesseract.recognize(file, 'spa', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onStatus?.(`Leyendo ticket (${Math.round(m.progress * 100)}%)...`);
      }
    },
  });

  const rawText = result?.data?.text || '';
  const parsed = parseReceiptOcrText(rawText);
  return {
    file,
    parsed,
    rawText,
  };
}
