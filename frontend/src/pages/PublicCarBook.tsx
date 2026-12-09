import React, { useEffect, useState } from 'react';
import { Calendar, Milestone, ShieldCheck, Loader2, AlertTriangle, Printer, ArrowLeft } from 'lucide-react';
import type { PublicCarBookData } from '@autotrack/shared';
import { getApiBaseUrl, buildPublicCarPhotoUrl } from '../lib/mediaUrl';
import { exportOrPrintMaintenanceReport } from '../lib/pdfReport';

interface PublicCarBookProps {
  token: string;
  onExit?: () => void;
}

export const PublicCarBook: React.FC<PublicCarBookProps> = ({ token, onExit }) => {
  const [data, setData] = useState<PublicCarBookData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadPublicBook = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${getApiBaseUrl()}/api/public/car/${encodeURIComponent(token)}`);
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.message || 'Este libro de mantenimiento no existe o ha caducado.');
        }
        const json = (await res.json()) as PublicCarBookData;
        setData(json);
      } catch (err: any) {
        setError(err.message || 'No se pudo cargar el libro de mantenimiento.');
      } finally {
        setLoading(false);
      }
    };
    loadPublicBook();
  }, [token]);

  if (loading) {
    return (
      <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
        <Loader2 className="animate-spin" size={48} style={{ color: 'var(--primary)', marginBottom: '16px' }} />
        <p style={{ color: 'var(--text-secondary)' }}>Cargando libro de mantenimiento digital...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container" style={{ paddingTop: '60px', maxWidth: '600px' }}>
        <div className="glass-card" style={{ textAlign: 'center', borderColor: 'var(--danger)' }}>
          <AlertTriangle size={48} style={{ color: 'var(--warning)', marginBottom: '12px' }} />
          <h2 style={{ marginBottom: '8px' }}>Enlace no disponible</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>{error}</p>
          {onExit && (
            <button className="btn-primary" onClick={onExit}>
              <ArrowLeft size={16} /> Ir a AutoTrack
            </button>
          )}
        </div>
      </div>
    );
  }

  const { car, hide_prices, maintenances } = data;
  const photoUrl = buildPublicCarPhotoUrl(car.image_path, token);
  const totalInvestment = hide_prices
    ? null
    : maintenances.reduce((sum, m) => sum + Number(m.cost || 0), 0);

  return (
    <div className="container animate-fade-in" style={{ paddingTop: '28px', paddingBottom: '60px', maxWidth: '960px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#86efac', padding: '6px 14px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
          <ShieldCheck size={16} /> Libro de Mantenimiento Digital · Solo Lectura
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={() => exportOrPrintMaintenanceReport(data)} style={{ padding: '8px 16px', fontSize: '0.88rem' }}>
            <Printer size={16} /> Descargar / Imprimir Informe
          </button>
          {onExit && (
            <button className="btn-secondary" onClick={onExit} style={{ padding: '8px 14px', fontSize: '0.88rem' }}>
              Ir a AutoTrack
            </button>
          )}
        </div>
      </div>

      <div className="glass-card" style={{ marginBottom: '28px', overflow: 'hidden', padding: 0 }}>
        {photoUrl && (
          <div style={{ width: '100%', height: '240px', overflow: 'hidden', borderBottom: '1px solid var(--border-glass)' }}>
            <img src={photoUrl} alt={`${car.brand} ${car.model}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
            <div>
              <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '6px' }}>
                {car.brand} {car.model}
              </h1>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="car-plate">{car.license_plate}</span>
                <span style={{ color: 'var(--text-secondary)' }}>Año {car.year}</span>
                {car.color && <span style={{ color: 'var(--text-secondary)' }}>· Color: {car.color}</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Kilometraje registrado</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary-hover)' }}>
                {Number(car.mileage).toLocaleString('es-ES')} km
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {maintenances.length} {maintenances.length === 1 ? 'intervención registrada' : 'intervenciones registradas'}
                {totalInvestment !== null ? ` · ${totalInvestment.toFixed(2)} €` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '16px', fontSize: '0.88rem' }}>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem' }}>Bastidor (VIN)</span>
              <strong style={{ fontFamily: 'monospace' }}>{car.vin || 'No especificado'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem' }}>Código de Motor</span>
              <strong>{car.engine_code || 'No especificado'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem' }}>Neumáticos</span>
              <strong>{car.tire_size || 'No especificado'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem' }}>Aceite Recomendado</span>
              <strong>{car.oil_type || 'No especificado'}</strong>
            </div>
          </div>
        </div>
      </div>

      <h3 style={{ fontSize: '1.35rem', marginBottom: '16px' }}>Historial de Mantenimientos</h3>
      {maintenances.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          Este vehículo aún no tiene intervenciones registradas.
        </div>
      ) : (
        <div className="timeline">
          {maintenances.map((maint) => (
            <div key={maint.id} className="timeline-item">
              <div className="timeline-marker"></div>
              <div className="timeline-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <span className="timeline-date" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={14} />
                    {new Date(maint.date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>•</span>
                  <span className="timeline-date" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Milestone size={14} />
                    {Number(maint.mileage).toLocaleString('es-ES')} km
                  </span>
                  {maint.category && (
                    <span style={{ fontSize: '0.76rem', padding: '2px 8px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}>
                      {maint.category}
                    </span>
                  )}
                </div>
                {!hide_prices && maint.cost !== null && (
                  <span className="timeline-cost">{Number(maint.cost).toFixed(2)} €</span>
                )}
              </div>

              <div className="timeline-body">
                <p style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: maint.details ? '6px' : '8px' }}>
                  {maint.description}
                </p>
                {maint.details && (
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', marginBottom: '10px' }}>
                    {maint.details}
                  </p>
                )}

                {maint.checklist && maint.checklist.length > 0 && (
                  <div className="timeline-checklist-display" style={{ marginBottom: '10px' }}>
                    <div className="timeline-checklist-title">Puntos Verificados</div>
                    <div className="timeline-checklist-grid">
                      {maint.checklist.map((item, idx) => (
                        <div key={idx} className="timeline-checklist-item checked">
                          <span style={{ color: 'var(--success)' }}>✓</span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {maint.parts && maint.parts.length > 0 && (
                  <div className="timeline-parts">
                    <div className="timeline-parts-title">Piezas y Recambios</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      {maint.parts.map((part) => (
                        <span key={part.id} className="part-tag">
                          {part.part_name}
                          {part.brand ? ` (${part.brand})` : ''}
                          {part.quantity > 1 ? ` x${part.quantity}` : ''}
                          {!hide_prices && part.price && part.price > 0
                            ? ` - ${(Number(part.price) * part.quantity).toFixed(2)}€`
                            : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
