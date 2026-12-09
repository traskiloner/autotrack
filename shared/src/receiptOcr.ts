export interface ParsedReceiptData {
  date?: string;
  liters?: number;
  pricePerLiter?: number;
  totalCost?: number;
  mileage?: number;
}

function parseDecimal(raw: string): number | undefined {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  const val = Number(normalized);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

/**
 * Extracts structured fields (date, liters, pricePerLiter, totalCost, mileage)
 * from OCR text of Spanish/European gas station receipts and workshop invoices.
 */
export function parseReceiptOcrText(rawText: string): ParsedReceiptData {
  if (!rawText || typeof rawText !== 'string') return {};

  const result: ParsedReceiptData = {};
  const text = rawText.replace(/\r/g, '\n');

  // 1. Date: YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const isoMatch = text.match(/\b(20\d{2})[-/.](0[1-9]|1[0-2])[-/.](0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    result.date = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  } else {
    const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2}|\d{2})\b/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const month = dmyMatch[2].padStart(2, '0');
      const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
      result.date = `${year}-${month}-${day}`;
    }
  }

  // 2. Liters: e.g. "LITROS: 42,35", "VOLUMEN 38.50 L", "42,35 L", "42,35 LTS"
  const labeledLiters =
    text.match(/(?:litros?|volumen|cantidad|suministro)\s*[:=]?\s*(\d{1,4}[.,]\d{1,3})/i) ||
    text.match(/\b(\d{1,3}[.,]\d{2,3})\s*(?:litros?|lts?|l)\b(?!\s*\/\s*100)/i);
  if (labeledLiters) {
    const l = parseDecimal(labeledLiters[1]);
    if (l && l > 0.5 && l < 1000) {
      result.liters = Number(l.toFixed(2));
    }
  }

  // 3. Price per liter: e.g. "1,549 €/L", "PRECIO/L: 1.489", "P.V.P. 1,529", "EUR/L 1,619"
  const priceMatch =
    text.match(/(?:precio(?:\s*\/?\s*l(?:itro)?)?|p\.?v\.?p\.?|eur\s*\/\s*l|€\s*\/\s*l)\s*[:=]?\s*(\d[.,]\d{2,4})/i) ||
    text.match(/\b(\d[.,]\d{3})\s*(?:€|eur)?\s*\/\s*l\b/i) ||
    text.match(/\b([012][.,]\d{3})\s*(?:€|eur)\b/i);
  if (priceMatch) {
    const p = parseDecimal(priceMatch[1]);
    if (p && p >= 0.4 && p <= 5) {
      result.pricePerLiter = Number(p.toFixed(3));
    }
  }

  // 4. Total cost: e.g. "TOTAL: 65,60", "IMPORTE: 54,20 €", "TOTAL A PAGAR 240,50 EUR"
  const totalRegex = /(?:total(?:\s+a\s+pagar|\s+factura|\s+ticket|\s+eur)?|importe(?:\s+total)?)\s*[:=]?\s*(?:€|eur)?\s*(\d{1,6}[.,]\d{2})\b/gi;
  let totalCandidate: number | undefined;
  let match: RegExpExecArray | null;
  while ((match = totalRegex.exec(text)) !== null) {
    const val = parseDecimal(match[1]);
    if (val && (!totalCandidate || val >= totalCandidate)) {
      totalCandidate = val;
    }
  }
  if (totalCandidate) {
    result.totalCost = Number(totalCandidate.toFixed(2));
  }

  // Cross-fill missing fuel values if 2 of 3 are present
  if (result.liters && result.pricePerLiter && !result.totalCost) {
    result.totalCost = Number((result.liters * result.pricePerLiter).toFixed(2));
  } else if (result.totalCost && result.pricePerLiter && !result.liters && result.totalCost < 500) {
    result.liters = Number((result.totalCost / result.pricePerLiter).toFixed(2));
  } else if (result.totalCost && result.liters && !result.pricePerLiter && result.liters > 0) {
    const computedPrice = result.totalCost / result.liters;
    if (computedPrice >= 0.4 && computedPrice <= 5) {
      result.pricePerLiter = Number(computedPrice.toFixed(3));
    }
  }

  // 5. Mileage: e.g. "KM: 125.430", "KILOMETROS: 125430", "125.430 KM"
  const mileageMatch =
    text.match(/(?:kil[oó]metros?|kms?|od[oó]metro)\s*[:=]\s*(\d{1,3}(?:[.\s]\d{3})+|\d{3,7})\b/i) ||
    text.match(/(?<!cada\s)(?<!\/\s*)\b(\d{2,3}\.\d{3}|\d{4,7})\s*(?:kms?|kil[oó]metros?)\b/i);
  if (mileageMatch) {
    const cleanKm = Number(mileageMatch[1].replace(/[.\s]/g, ''));
    if (Number.isInteger(cleanKm) && cleanKm >= 100 && cleanKm <= 2_000_000) {
      result.mileage = cleanKm;
    }
  }

  return result;
}
