import { Capacitor } from '@capacitor/core';
import type { PublicCarBookData } from '@autotrack/shared';

function escapeHtmlText(str?: string | number | null): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMaintenanceBookReportHtml(data: PublicCarBookData): string {
  const { car, hide_prices, maintenances, generated_at } = data;
  const totalMaintCost = hide_prices
    ? null
    : maintenances.reduce((sum, m) => sum + Number(m.cost || 0), 0);

  const rowsHtml =
    maintenances.length === 0
      ? '<p style="color:#666;">No hay intervenciones registradas.</p>'
      : maintenances
          .map((m) => {
            const dateStr = new Date(m.date).toLocaleDateString('es-ES', { timeZone: 'UTC' });
            const checklistHtml =
              m.checklist && m.checklist.length > 0
                ? `<div class="sub"><strong>Puntos verificados:</strong> ${m.checklist.map(escapeHtmlText).join(' · ')}</div>`
                : '';
            const partsHtml =
              m.parts && m.parts.length > 0
                ? `<div class="sub"><strong>Recambios:</strong> ${m.parts
                    .map((p) => {
                      const pricePart =
                        !hide_prices && p.price && p.price > 0
                          ? ` (${(Number(p.price) * (p.quantity || 1)).toFixed(2)} €)`
                          : '';
                      return `${escapeHtmlText(p.part_name)}${p.brand ? ` [${escapeHtmlText(p.brand)}]` : ''}${
                        p.quantity > 1 ? ` x${p.quantity}` : ''
                      }${pricePart}`;
                    })
                    .join(', ')}</div>`
                : '';

            return `
              <div class="card">
                <div class="card-head">
                  <div>
                    <strong>${escapeHtmlText(dateStr)}</strong> · ${Number(m.mileage).toLocaleString('es-ES')} km
                    ${m.category ? `<span class="badge">${escapeHtmlText(m.category)}</span>` : ''}
                  </div>
                  ${!hide_prices && m.cost !== null ? `<div class="cost">${Number(m.cost).toFixed(2)} €</div>` : ''}
                </div>
                <div class="desc">${escapeHtmlText(m.description)}</div>
                ${m.details ? `<div class="details">${escapeHtmlText(m.details)}</div>` : ''}
                ${checklistHtml}
                ${partsHtml}
              </div>
            `;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Libro de Mantenimiento - ${escapeHtmlText(car.brand)} ${escapeHtmlText(car.model)} (${escapeHtmlText(car.license_plate)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #111827; max-width: 860px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #8a2be2; padding-bottom: 16px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 24px; }
    .plate { display: inline-block; font-family: monospace; font-weight: 700; background: #f3f4f6; border: 1px solid #d1d5db; padding: 3px 10px; border-radius: 6px; margin-top: 6px; }
    .specs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-bottom: 24px; font-size: 13px; }
    .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; page-break-inside: avoid; }
    .card-head { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #4b5563; margin-bottom: 6px; }
    .badge { background: #ede9fe; color: #6d28d9; padding: 2px 8px; border-radius: 10px; font-size: 11px; margin-left: 8px; font-weight: 600; }
    .cost { font-weight: 700; color: #059669; font-size: 14px; }
    .desc { font-weight: 700; font-size: 15px; margin-bottom: 4px; }
    .details { font-size: 13px; color: #374151; white-space: pre-wrap; margin-bottom: 6px; }
    .sub { font-size: 12px; color: #4b5563; margin-top: 6px; border-top: 1px dashed #e5e7eb; padding-top: 6px; }
    .footer { margin-top: 28px; font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Libro de Mantenimiento · ${escapeHtmlText(car.brand)} ${escapeHtmlText(car.model)}</h1>
      <span class="plate">${escapeHtmlText(car.license_plate)}</span>
    </div>
    <div style="text-align:right; font-size:13px; color:#4b5563;">
      <div><strong>Generado:</strong> ${new Date(generated_at).toLocaleDateString('es-ES')}</div>
      <div><strong>Intervenciones:</strong> ${maintenances.length}</div>
      ${totalMaintCost !== null ? `<div><strong>Inversión total:</strong> ${totalMaintCost.toFixed(2)} €</div>` : ''}
    </div>
  </div>
  <div class="specs">
    <div><strong>Año:</strong> ${car.year}</div>
    <div><strong>Kilometraje actual:</strong> ${Number(car.mileage).toLocaleString('es-ES')} km</div>
    <div><strong>Color:</strong> ${escapeHtmlText(car.color || 'N/E')}</div>
    <div><strong>Bastidor (VIN):</strong> ${escapeHtmlText(car.vin || 'N/E')}</div>
    <div><strong>Código Motor:</strong> ${escapeHtmlText(car.engine_code || 'N/E')}</div>
    <div><strong>Aceite / Neumáticos:</strong> ${escapeHtmlText([car.oil_type, car.tire_size].filter(Boolean).join(' · ') || 'N/E')}</div>
  </div>
  <h2 style="font-size:18px; margin-bottom:12px;">Historial Verificado de Intervenciones</h2>
  ${rowsHtml}
  <div class="footer">Generado por AutoTrack — Historial digital de mantenimiento del vehículo</div>
</body>
</html>`;
}

/**
 * Exports or prints the clean vehicle maintenance book report.
 * On Web desktop, opens a dedicated print window (PDF save / print).
 * On Android WebView (where window.print() is restricted), shares or downloads the report file cleanly.
 */
export async function exportOrPrintMaintenanceReport(data: PublicCarBookData): Promise<void> {
  const html = buildMaintenanceBookReportHtml(data);
  const safeFileName = `libro_mantenimiento_${data.car.brand}_${data.car.model}_${data.car.license_plate}`
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .toLowerCase();

  if (Capacitor.isNativePlatform()) {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const file = new File([blob], `${safeFileName}.html`, { type: 'text/html' });
    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Libro de Mantenimiento - ${data.car.brand} ${data.car.model}`,
          files: [file],
        });
        return;
      } catch {
        // Fallback to download below
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  const printWin = window.open('', '_blank');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  } else {
    window.print();
  }
}
