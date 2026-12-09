import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Plus,
  Trash2,
  Search,
  Hash,
  Coins,
  Loader2,
  Edit3,
  ShoppingCart,
  ExternalLink,
  AlertTriangle,
  Car,
} from 'lucide-react';
import type { InventoryPart, CarData } from '@autotrack/shared';

export const Inventory: React.FC = () => {
  const { apiFetch } = useAuth();
  const [parts, setParts] = useState<InventoryPart[]>([]);
  const [cars, setCars] = useState<CarData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterLowStockOnly, setFilterLowStockOnly] = useState(false);
  const [filterCarId, setFilterCarId] = useState<number | 'all'>('all');

  // Modal State for Add / Edit
  const [showModal, setShowModal] = useState(false);
  const [editingPart, setEditingPart] = useState<InventoryPart | null>(null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [price, setPrice] = useState(0);
  const [stock, setStock] = useState(0);
  const [minStock, setMinStock] = useState(0);
  const [compatibleCarIds, setCompatibleCarIds] = useState<number[]>([]);
  const [purchaseUrl, setPurchaseUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchInventoryData = async () => {
    try {
      const [inventoryData, carsData] = await Promise.all([
        apiFetch('/api/inventory'),
        apiFetch('/api/cars').catch(() => []),
      ]);
      setParts(inventoryData);
      setCars(carsData);
    } catch (err: any) {
      setError(err.message || 'Error al cargar el inventario');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventoryData();
  }, []);

  const isPartLowStock = (part: InventoryPart): boolean => {
    const threshold = part.min_stock ?? 0;
    return part.stock === 0 || (threshold > 0 && part.stock <= threshold);
  };

  const openAddModal = () => {
    setEditingPart(null);
    setName('');
    setBrand('');
    setPartNumber('');
    setPrice(0);
    setStock(0);
    setMinStock(1);
    setCompatibleCarIds([]);
    setPurchaseUrl('');
    setShowModal(true);
  };

  const openEditModal = (part: InventoryPart) => {
    setEditingPart(part);
    setName(part.name);
    setBrand(part.brand || '');
    setPartNumber(part.part_number || '');
    setPrice(part.price);
    setStock(part.stock);
    setMinStock(part.min_stock ?? 0);
    setCompatibleCarIds((part.compatible_cars || []).map((c) => c.id));
    setPurchaseUrl(part.purchase_url || '');
    setShowModal(true);
  };

  const toggleCompatibleCar = (carId: number) => {
    setCompatibleCarIds((prev) =>
      prev.includes(carId) ? prev.filter((id) => id !== carId) : [...prev, carId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const body = {
      name,
      brand,
      partNumber,
      price: Number(price),
      stock: Number(stock),
      minStock: Number(minStock),
      compatibleCarIds,
      purchaseUrl,
    };

    try {
      if (editingPart) {
        const updatedPart = await apiFetch(`/api/inventory/${editingPart.id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        setParts(parts.map((p) => (p.id === editingPart.id ? updatedPart : p)));
      } else {
        const newPart = await apiFetch('/api/inventory', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setParts([newPart, ...parts]);
      }
      setShowModal(false);
    } catch (err: any) {
      setError(err.message || 'Error al guardar la pieza');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePart = async (partId: number) => {
    if (!confirm('¿Seguro que deseas eliminar esta pieza del inventario?')) return;

    try {
      await apiFetch(`/api/inventory/${partId}`, {
        method: 'DELETE',
      });
      setParts(parts.filter((p) => p.id !== partId));
    } catch (err: any) {
      alert(err.message || 'Error al eliminar la pieza');
    }
  };

  const handleAdjustStock = async (part: InventoryPart, adjustment: number) => {
    const newStock = part.stock + adjustment;
    if (newStock < 0) return;

    try {
      const updatedPart = await apiFetch(`/api/inventory/${part.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: part.name,
          brand: part.brand,
          partNumber: part.part_number,
          price: part.price,
          stock: newStock,
          minStock: part.min_stock ?? 0,
        }),
      });
      setParts(parts.map((p) => (p.id === part.id ? updatedPart : p)));
    } catch (err: any) {
      alert(err.message || 'Error al ajustar el stock');
    }
  };

  const lowStockCount = parts.filter(isPartLowStock).length;

  const filteredParts = parts.filter((part) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      part.name.toLowerCase().includes(term) ||
      (part.brand && part.brand.toLowerCase().includes(term)) ||
      (part.part_number && part.part_number.toLowerCase().includes(term));

    if (!matchesSearch) return false;
    if (filterLowStockOnly && !isPartLowStock(part)) return false;
    if (filterCarId !== 'all') {
      const compat = part.compatible_cars || [];
      if (!compat.some((c) => c.id === filterCarId)) return false;
    }
    return true;
  });

  return (
    <div className="animate-fade-in">
      <main className="container" style={{ paddingTop: '20px' }}>
        {/* Inventory Header */}
        <div className="inventory-header">
          <div>
            <h2 style={{ fontSize: '2rem', fontWeight: 800 }}>Inventario de Piezas</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
              Gestiona tus repuestos, alertas de stock mínimo y compatibilidad por vehículo.
            </p>
          </div>
          <button className="btn-primary" onClick={openAddModal}>
            <Plus size={18} /> Registrar Pieza
          </button>
        </div>

        {/* Low Stock Alert Banner */}
        {lowStockCount > 0 && (
          <div
            className="notifications-panel"
            style={{
              marginBottom: '20px',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#fcd34d' }}>
              <AlertTriangle size={18} style={{ color: 'var(--warning)', flexShrink: 0 }} />
              <span>
                Tienes <strong>{lowStockCount}</strong> {lowStockCount === 1 ? 'pieza' : 'piezas'} sin stock o en nivel de stock mínimo.
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              onClick={() => setFilterLowStockOnly(!filterLowStockOnly)}
            >
              {filterLowStockOnly ? 'Ver todas las piezas' : 'Filtrar stock bajo'}
            </button>
          </div>
        )}

        {/* Search & Filter controls */}
        <div
          className="glass-card search-bar-container"
          style={{
            padding: '16px',
            marginBottom: '24px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            alignItems: 'center',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '16px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="form-control"
              placeholder="Buscar por nombre, marca o referencia..."
              style={{ paddingLeft: '48px', width: '100%', background: 'rgba(0,0,0,0.2)' }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {cars.length > 0 && (
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '190px', background: 'rgba(0,0,0,0.2)' }}
              value={filterCarId}
              onChange={(e) => setFilterCarId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">🚗 Todos los vehículos</option>
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  🚗 {c.brand} {c.model} ({c.license_plate})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={`btn ${filterLowStockOnly ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '10px 14px', fontSize: '0.85rem' }}
            onClick={() => setFilterLowStockOnly(!filterLowStockOnly)}
          >
            <AlertTriangle size={15} /> Stock bajo ({lowStockCount})
          </button>
        </div>

        {/* Loading / Empty States */}
        {loading ? (
          <div className="empty-state">
            <Loader2 className="animate-spin" size={48} style={{ color: 'var(--primary)' }} />
            <p>Cargando inventario...</p>
          </div>
        ) : error ? (
          <div className="glass-card" style={{ borderColor: 'var(--danger)', color: '#ff8a8a', padding: '20px', textAlign: 'center' }}>
            <p>{error}</p>
            <button className="btn-secondary" style={{ marginTop: '12px' }} onClick={fetchInventoryData}>
              Reintentar
            </button>
          </div>
        ) : filteredParts.length === 0 ? (
          <div className="glass-card empty-state">
            <div className="empty-icon" style={{ fontSize: '4rem' }}>📦</div>
            <h3>No se encontraron piezas</h3>
            <p style={{ maxWidth: '400px', margin: '0 auto 16px' }}>
              {searchTerm || filterLowStockOnly || filterCarId !== 'all'
                ? 'Ninguna pieza coincide con los filtros activos.'
                : 'Registra piezas de repuesto o consumibles para tenerlos listos al realizar tus mantenimientos.'}
            </p>
            {!searchTerm && !filterLowStockOnly && filterCarId === 'all' && (
              <button className="btn-primary" onClick={openAddModal}>
                <Plus size={18} /> Añadir mi primera pieza
              </button>
            )}
          </div>
        ) : (
          <div className="inventory-grid">
            {filteredParts.map((part) => {
              const lowStock = isPartLowStock(part);
              const compatCars = part.compatible_cars || [];

              return (
                <div
                  key={part.id}
                  className="glass-card inventory-card"
                  style={
                    part.stock === 0
                      ? { borderColor: 'rgba(239, 68, 68, 0.35)' }
                      : lowStock
                      ? { borderColor: 'rgba(245, 158, 11, 0.4)' }
                      : undefined
                  }
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
                      <h4 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{part.name}</h4>
                      <span
                        style={{
                          fontSize: '0.8rem',
                          color: 'var(--primary-hover)',
                          background: 'rgba(138, 43, 226, 0.1)',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(138, 43, 226, 0.2)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {part.brand || 'Genérica'}
                      </span>
                    </div>

                    {lowStock && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '12px',
                          marginBottom: '10px',
                          background: part.stock === 0 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                          color: part.stock === 0 ? 'var(--danger)' : 'var(--warning)',
                          border: `1px solid ${part.stock === 0 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                        }}
                      >
                        <AlertTriangle size={12} />
                        {part.stock === 0 ? 'Agotada' : `Stock bajo (mín. ${part.min_stock})`}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Hash size={14} style={{ color: 'var(--text-muted)' }} />
                        <span>
                          Ref: <strong>{part.part_number || 'N/E'}</strong>
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Coins size={14} style={{ color: 'var(--text-muted)' }} />
                        <span>
                          Precio Unitario: <strong>{Number(part.price).toFixed(2)} €</strong>
                        </span>
                      </div>
                      {part.purchase_url && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                          <ShoppingCart size={14} style={{ color: 'var(--text-muted)' }} />
                          <a
                            href={part.purchase_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: 'var(--primary-hover)',
                              textDecoration: 'underline',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontWeight: 500,
                            }}
                          >
                            Comprar pieza <ExternalLink size={12} />
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Compatible Vehicles Tags */}
                    {compatCars.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                        {compatCars.map((c) => (
                          <span
                            key={c.id}
                            style={{
                              fontSize: '0.73rem',
                              padding: '2px 8px',
                              borderRadius: '10px',
                              background: 'rgba(59, 130, 246, 0.12)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: '#93c5fd',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Car size={11} /> {c.brand} {c.model}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Stock Tracker */}
                    <div className="inventory-stock">
                      <div>
                        <span style={{ fontSize: '0.88rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block' }}>
                          Stock Disponible
                        </span>
                        {(part.min_stock ?? 0) > 0 && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            Aviso en ≤ {part.min_stock} uds.
                          </span>
                        )}
                      </div>
                      <div className="stock-controls">
                        <button className="stock-btn" onClick={() => handleAdjustStock(part, -1)} disabled={part.stock <= 0}>
                          -
                        </button>
                        <span
                          style={{
                            fontSize: '1.1rem',
                            fontWeight: 700,
                            minWidth: '24px',
                            textAlign: 'center',
                            color: part.stock === 0 ? 'var(--danger)' : lowStock ? 'var(--warning)' : 'var(--text-primary)',
                          }}
                        >
                          {part.stock}
                        </span>
                        <button className="stock-btn" onClick={() => handleAdjustStock(part, 1)}>
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.05)', paddingTop: '12px', marginTop: '12px' }}>
                    <button
                      className="btn-secondary"
                      style={{ padding: '8px 12px', display: 'flex', gap: '6px' }}
                      onClick={() => openEditModal(part)}
                    >
                      <Edit3 size={14} /> Editar
                    </button>
                    <button
                      className="btn-secondary"
                      style={{
                        padding: '8px 12px',
                        background: 'rgba(239, 68, 68, 0.05)',
                        borderColor: 'rgba(239, 68, 68, 0.1)',
                        color: 'var(--danger)',
                      }}
                      onClick={() => handleDeletePart(part.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Add / Edit Piece Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingPart ? 'Editar Pieza' : 'Registrar Nueva Pieza'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="part-name">Nombre de la pieza *</label>
                <input
                  type="text"
                  id="part-name"
                  className="form-control"
                  placeholder="Ej. Filtro de Aceite, Pastillas Brembo, Batería 12V"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="part-brand">Marca</label>
                  <input
                    type="text"
                    id="part-brand"
                    className="form-control"
                    placeholder="Ej. Bosch, Brembo, Tudor"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="part-ref">Número de Referencia / Modelo</label>
                  <input
                    type="text"
                    id="part-ref"
                    className="form-control"
                    placeholder="Ej. F-026-407-067"
                    value={partNumber}
                    onChange={(e) => setPartNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="part-price">Precio Unitario estimado (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    id="part-price"
                    className="form-control"
                    placeholder="0.00"
                    value={price || ''}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    min={0}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="part-stock">Stock Actual</label>
                  <input
                    type="number"
                    id="part-stock"
                    className="form-control"
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                    min={0}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="part-min-stock">Alerta de Stock Mínimo (avisar cuando sea ≤)</label>
                <input
                  type="number"
                  id="part-min-stock"
                  className="form-control"
                  placeholder="0 (sin alerta por umbral)"
                  value={minStock}
                  onChange={(e) => setMinStock(Math.max(0, Number(e.target.value)))}
                  min={0}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Si pones p. ej. 1, AutoTrack te avisará cuando quede 1 unidad o se agote.
                </span>
              </div>

              {cars.length > 0 && (
                <div className="form-group">
                  <label>Vehículos Compatibles (Opcional)</label>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      padding: '10px',
                      background: 'rgba(0,0,0,0.2)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-glass)',
                    }}
                  >
                    {cars.map((c) => {
                      const selected = compatibleCarIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`btn ${selected ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ padding: '5px 10px', fontSize: '0.8rem', borderRadius: '14px' }}
                          onClick={() => toggleCompatibleCar(c.id)}
                        >
                          {selected ? '✓ ' : ''}
                          {c.brand} {c.model} ({c.license_plate})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="part-purchase-url">Enlace de Compra (URL)</label>
                <input
                  type="url"
                  id="part-purchase-url"
                  className="form-control"
                  placeholder="Ej. https://www.autodoc.es/..."
                  value={purchaseUrl}
                  onChange={(e) => setPurchaseUrl(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Guardando...' : editingPart ? 'Guardar Cambios' : 'Registrar Pieza'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
