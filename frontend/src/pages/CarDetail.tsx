import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Plus, Trash2, Calendar, Milestone, Coins, Layers, Wrench, AlertTriangle, Loader2, Check, Bell, BellOff, Fuel, Droplet, TrendingUp, X, FileText, Edit3, Eye, Shield, Clock } from 'lucide-react';
import type {
  Maintenance,
  CarData,
  Alert,
  InventoryPart,
  FuelLog,
  CarShareUser,
} from '@autotrack/shared';
import {
  calculateAverageDailyMileage,
  evaluateAlertRemaining,
  getNextVehicleRevisionSummary,
} from '@autotrack/shared/maintenanceSummary';

interface CarDetailProps {
  carId: number;
  onBack: () => void;
}

interface PartInput {
  partName: string;
  brand: string;
  partNumber: string;
  quantity: number;
  price: number;
  inventoryPartId?: number;
}

const CHECKLIST_TEMPLATES = [
  {
    name: 'Aceite y Filtros',
    category: 'Aceite y Filtros',
    items: [
      'Aceite de Motor',
      'Filtro de Aceite',
      'Filtro de Aire',
      'Filtro de Habitáculo',
      'Nivel de Refrigerante',
      'Nivel de Líquido de Frenos'
    ]
  },
  {
    name: 'Revisión de Frenos',
    category: 'Frenos',
    items: [
      'Pastillas de Freno Delanteras',
      'Pastillas de Freno Traseras',
      'Discos de Freno Delanteros/Traseros',
      'Líquido de Frenos (Humedad)'
    ]
  },
  {
    name: 'Mantenimiento Mayor / Anual',
    category: 'Motor',
    items: [
      'Aceite y Filtro de Motor',
      'Filtro de Aire y Habitáculo',
      'Bujías / Calentadores',
      'Estado de Batería y Alternador',
      'Fugas de Líquidos',
      'Presión y Desgaste de Neumáticos',
      'Pastillas y Discos de Freno'
    ]
  },
  {
    name: 'Inspección Pre-ITV',
    category: 'Otros',
    items: [
      'Luces Exteriores (Cruce, Intermitentes, Freno)',
      'Eficacia de Limpiaparabrisas y Nivel de Líquido',
      'Neumáticos (Profundidad de dibujo > 1.6mm)',
      'Cinturones de Seguridad y Anclajes',
      'Inspección Visual de Suspensión y Dirección',
      'Bocina / Claxon'
    ]
  }
];

export const CarDetail: React.FC<CarDetailProps> = ({ carId, onBack }) => {
  const { apiFetch, user: currentUser } = useAuth();
  const [car, setCar] = useState<CarData | null>(null);
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [inventoryParts, setInventoryParts] = useState<InventoryPart[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tab State
  const [activeTab, setActiveTab] = useState<'maintenance' | 'alerts' | 'fuel' | 'share'>('maintenance');

  // Sharing States
  const [shares, setShares] = useState<CarShareUser[]>([]);
  const [shareIdentifier, setShareIdentifier] = useState('');
  const [shareRole, setShareRole] = useState<'editor' | 'viewer'>('editor');
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);

  // Default Periodic Oil Alert Quick Add State
  const [oilInterval, setOilInterval] = useState<number>(15000);
  const [creatingOilAlert, setCreatingOilAlert] = useState(false);

  // Document Preview State
  const [previewDocUrl, setPreviewDocUrl] = useState<string | null>(null);

  // New Checklist Item State
  const [newChecklistItem, setNewChecklistItem] = useState('');

  // Maintenance Form State
  const [showMaintModal, setShowMaintModal] = useState(false);
  const [editingMaintId, setEditingMaintId] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [details, setDetails] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [mileage, setMileage] = useState(0);
  const [cost, setCost] = useState(0);
  const [parts, setParts] = useState<PartInput[]>([]);
  const [category, setCategory] = useState('Otros');
  const [documentPath, setDocumentPath] = useState('');
  const [checklist, setChecklist] = useState<string[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [submittingMaint, setSubmittingMaint] = useState(false);

  // Edit Car Modal States
  const [showEditCarModal, setShowEditCarModal] = useState(false);
  const [editBrand, setEditBrand] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editYear, setEditYear] = useState(new Date().getFullYear());
  const [editLicensePlate, setEditLicensePlate] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editMileage, setEditMileage] = useState(0);
  const [editEngineCode, setEditEngineCode] = useState('');
  const [editVin, setEditVin] = useState('');
  const [editTireSize, setEditTireSize] = useState('');
  const [editOilType, setEditOilType] = useState('');
  const [savingCar, setSavingCar] = useState(false);

  // New Alert / Revision Form State
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [editingAlertId, setEditingAlertId] = useState<number | null>(null);
  const [alertDesc, setAlertDesc] = useState('');
  const [alertTargetDate, setAlertTargetDate] = useState('');
  const [alertTargetMileage, setAlertTargetMileage] = useState('');
  const [alertIsPeriodic, setAlertIsPeriodic] = useState(false);
  const [alertIntervalKm, setAlertIntervalKm] = useState('');
  const [alertIntervalMonths, setAlertIntervalMonths] = useState('');
  const [submittingAlert, setSubmittingAlert] = useState(false);

  // Optional Next Revision Scheduling inside Maintenance Modal
  const [scheduleNextFromMaint, setScheduleNextFromMaint] = useState(false);
  const [maintNextDate, setMaintNextDate] = useState('');
  const [maintNextMileage, setMaintNextMileage] = useState('');
  const [maintNextIsPeriodic, setMaintNextIsPeriodic] = useState(false);
  const [maintNextIntervalKm, setMaintNextIntervalKm] = useState('');
  const [maintNextIntervalMonths, setMaintNextIntervalMonths] = useState('');

  // Fuel Form State (Create & Edit)
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [editingFuelId, setEditingFuelId] = useState<number | null>(null);
  const [fuelDate, setFuelDate] = useState(new Date().toISOString().split('T')[0]);
  const [fuelMileage, setFuelMileage] = useState(0);
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelPricePerLiter, setFuelPricePerLiter] = useState('');
  const [fuelTotalCost, setFuelTotalCost] = useState('');
  const [fuelIsFull, setFuelIsFull] = useState(true);
  const [submittingFuel, setSubmittingFuel] = useState(false);


  const fetchData = async () => {
    try {
      setLoading(true);
      const carData = await apiFetch(`/api/cars/${carId}`);
      setCar(carData);
      setMileage(carData.mileage); // pre-populate mileage in maintenance form
      setFuelMileage(carData.mileage); // pre-populate mileage in fuel form

      const maintData = await apiFetch(`/api/cars/${carId}/maintenance`);
      setMaintenances(maintData);

      const alertsData = await apiFetch(`/api/cars/${carId}/alerts`);
      setAlerts(alertsData);

      const inventoryData = await apiFetch('/api/inventory');
      setInventoryParts(inventoryData);

      const fuelData = await apiFetch(`/api/cars/${carId}/fuel`);
      setFuelLogs(fuelData);
    } catch (err: any) {
      setError(err.message || 'Error al cargar los detalles del coche');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [carId]);

  const openEditCarModal = () => {
    if (!car) return;
    setEditBrand(car.brand);
    setEditModel(car.model);
    setEditYear(car.year);
    setEditLicensePlate(car.license_plate);
    setEditColor(car.color || '');
    setEditMileage(car.mileage);
    setEditEngineCode(car.engine_code || '');
    setEditVin(car.vin || '');
    setEditTireSize(car.tire_size || '');
    setEditOilType(car.oil_type || '');
    setShowEditCarModal(true);
  };

  const handleSaveCar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCar(true);
    setError(null);

    try {
      const updatedCar = await apiFetch(`/api/cars/${carId}`, {
        method: 'PUT',
        body: JSON.stringify({
          brand: editBrand,
          model: editModel,
          year: Number(editYear),
          licensePlate: editLicensePlate,
          color: editColor,
          mileage: Number(editMileage),
          engineCode: editEngineCode,
          vin: editVin,
          tireSize: editTireSize,
          oilType: editOilType,
        }),
      });

      setCar(updatedCar);
      setShowEditCarModal(false);
    } catch (err: any) {
      setError(err.message || 'Error al guardar los cambios del vehículo');
    } finally {
      setSavingCar(false);
    }
  };

  const fetchShares = async () => {
    try {
      const data = await apiFetch(`/api/cars/${carId}/shares`);
      setShares(data);
    } catch (err) {
      console.error('Error fetching shares:', err);
    }
  };

  const handleShareCar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareIdentifier.trim()) return;

    setSharing(true);
    setShareError(null);
    setShareSuccess(null);

    try {
      const newUser = await apiFetch(`/api/cars/${carId}/share`, {
        method: 'POST',
        body: JSON.stringify({
          identifier: shareIdentifier,
          canEdit: shareRole === 'editor',
        }),
      });
      setShares([...shares, newUser]);
      setShareIdentifier('');
      setShareSuccess(`Vehículo compartido correctamente con rol ${shareRole === 'editor' ? 'Editor' : 'Visualizador'}`);
    } catch (err: any) {
      setShareError(err.message || 'Error al compartir el vehículo');
    } finally {
      setSharing(false);
    }
  };

  const handleToggleShareRole = async (targetUserId: number, currentCanEdit: boolean) => {
    try {
      const updated = await apiFetch(`/api/cars/${carId}/share/${targetUserId}`, {
        method: 'PUT',
        body: JSON.stringify({ canEdit: !currentCanEdit }),
      });
      setShares(shares.map(s => s.id === targetUserId ? { ...s, can_edit: updated.can_edit } : s));
    } catch (err: any) {
      alert(err.message || 'Error al cambiar el rol del usuario');
    }
  };

  const handleUnshareCar = async (targetUserId: number) => {
    if (!confirm('¿Deseas revocar el acceso a este usuario?')) return;

    try {
      await apiFetch(`/api/cars/${carId}/share/${targetUserId}`, {
        method: 'DELETE',
      });
      setShares(shares.filter(s => s.id !== targetUserId));
    } catch (err: any) {
      alert(err.message || 'Error al revocar acceso');
    }
  };

  const handleCreateDefaultOilAlert = async (selectedKm: number) => {
    if (!car) return;
    setCreatingOilAlert(true);
    try {
      const targetKm = car.mileage + selectedKm;
      const newAlert = await apiFetch(`/api/cars/${carId}/alerts`, {
        method: 'POST',
        body: JSON.stringify({
          description: `Cambio de aceite y revisión periódica (cada ${selectedKm.toLocaleString()} km)`,
          targetMileage: targetKm,
          isPeriodic: true,
          intervalKm: selectedKm,
        }),
      });
      setAlerts([...alerts, newAlert]);
    } catch (err: any) {
      alert(err.message || 'Error al crear la alerta de cambio de aceite');
    } finally {
      setCreatingOilAlert(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'share' && car?.user_id === currentUser?.id) {
      fetchShares();
    }
  }, [activeTab, car, currentUser]);

  const handleFuelLitersChange = (val: string) => {
    setFuelLiters(val);
    const l = Number(val);
    const p = Number(fuelPricePerLiter);
    if (l > 0 && p > 0) {
      setFuelTotalCost((l * p).toFixed(2));
    }
  };

  const handleFuelPriceChange = (val: string) => {
    setFuelPricePerLiter(val);
    const l = Number(fuelLiters);
    const p = Number(val);
    if (l > 0 && p > 0) {
      setFuelTotalCost((l * p).toFixed(2));
    }
  };

  const handleAddPartRow = () => {
    setParts([...parts, { partName: '', brand: '', partNumber: '', quantity: 1, price: 0 }]);
  };

  const handleRemovePartRow = (index: number) => {
    setParts(parts.filter((_, idx) => idx !== index));
  };

  const handlePartChange = (index: number, field: keyof PartInput, value: any) => {
    const newParts = [...parts];
    newParts[index] = {
      ...newParts[index],
      [field]: value,
    };
    setParts(newParts);

    // Automatically recalculate total maintenance cost if part prices change
    if (field === 'price' || field === 'quantity') {
      const partsCostSum = newParts.reduce((sum, part) => {
        const p = Number(part.price) || 0;
        const q = Number(part.quantity) || 1;
        return sum + (p * q);
      }, 0);
      setCost(Number(partsCostSum.toFixed(2)));
    }
  };

  const handleExportCSV = () => {
    if (!car) return;
    const headers = ['Fecha', 'Kilometraje (km)', 'Descripción', 'Categoría', 'Costo (€)'];
    const rows = maintenances.map((m) => [
      new Date(m.date).toLocaleDateString('es-ES', { timeZone: 'UTC' }),
      m.mileage,
      `"${m.description.replace(/"/g, '""')}"`,
      m.category || 'Otros',
      m.cost
    ]);
    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `historial_${car.brand}_${car.model}_${car.license_plate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  const openEditMaintenance = (maint: Maintenance) => {
    setEditingMaintId(maint.id);
    setDescription(maint.description);
    setDetails(maint.details || '');
    setMileage(maint.mileage);
    setCost(maint.cost);
    setDate(new Date(maint.date).toISOString().split('T')[0]);
    setCategory(maint.category || 'Otros');
    setDocumentPath(maint.document_path || '');
    setChecklist(typeof maint.checklist === 'string' ? JSON.parse(maint.checklist) : (maint.checklist || []));
    setParts(maint.parts.map(p => ({
      partName: p.part_name,
      brand: p.brand || '',
      partNumber: p.part_number || '',
      quantity: p.quantity,
      price: p.price,
    })));
    setShowMaintModal(true);
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingMaint(true);
    setError(null);

    const filteredParts = parts.filter((p) => p.partName.trim() !== '');

    try {
      if (editingMaintId) {
        await apiFetch(`/api/maintenance/${editingMaintId}`, {
          method: 'PUT',
          body: JSON.stringify({
            description,
            details,
            date,
            mileage: Number(mileage),
            cost: Number(cost),
            category,
            documentPath,
            checklist,
          }),
        });
      } else {
        await apiFetch(`/api/cars/${carId}/maintenance`, {
          method: 'POST',
          body: JSON.stringify({
            description,
            details,
            date,
            mileage: Number(mileage),
            cost: Number(cost),
            category,
            documentPath,
            checklist,
            parts: filteredParts.map(p => ({
              partName: p.partName,
              brand: p.brand,
              partNumber: p.partNumber,
              quantity: Number(p.quantity),
              price: Number(p.price),
              inventoryPartId: p.inventoryPartId,
            })),
          }),
        });

        if (scheduleNextFromMaint && (maintNextDate || maintNextMileage)) {
          await apiFetch(`/api/cars/${carId}/alerts`, {
            method: 'POST',
            body: JSON.stringify({
              description,
              targetDate: maintNextDate || undefined,
              targetMileage: maintNextMileage ? Number(maintNextMileage) : undefined,
              isPeriodic: maintNextIsPeriodic,
              intervalKm: maintNextIsPeriodic && maintNextIntervalKm ? Number(maintNextIntervalKm) : undefined,
              intervalMonths: maintNextIsPeriodic && maintNextIntervalMonths ? Number(maintNextIntervalMonths) : undefined,
            }),
          });
        }
      }

      // Re-fetch all data to ensure inventory list is synced with new stock and mileage
      await fetchData();

      setShowMaintModal(false);
      setEditingMaintId(null);
      setDescription('');
      setDetails('');
      setDate(new Date().toISOString().split('T')[0]);
      setCost(0);
      setParts([]);
      setCategory('Otros');
      setDocumentPath('');
      setChecklist([]);
      setUploadedFileName('');
      setScheduleNextFromMaint(false);
      setMaintNextDate('');
      setMaintNextMileage('');
      setMaintNextIsPeriodic(false);
      setMaintNextIntervalKm('');
      setMaintNextIntervalMonths('');
    } catch (err: any) {
      setError(err.message || 'Error al guardar el mantenimiento');
    } finally {
      setSubmittingMaint(false);
    }
  };

  const handleDeleteMaintenance = async (maintId: number) => {
    if (!confirm('¿Deseas eliminar este registro de mantenimiento? Esta acción no se puede deshacer.')) return;

    try {
      await apiFetch(`/api/maintenance/${maintId}`, {
        method: 'DELETE',
      });
      // Re-fetch all data to sync inventory stock and details
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error al eliminar el mantenimiento');
    }
  };

  const resetAlertModal = () => {
    setEditingAlertId(null);
    setAlertDesc('');
    setAlertTargetDate('');
    setAlertTargetMileage('');
    setAlertIsPeriodic(false);
    setAlertIntervalKm('');
    setAlertIntervalMonths('');
  };

  const openNewAlertModal = () => {
    resetAlertModal();
    setShowAlertModal(true);
  };

  const openEditAlertModal = (alert: Alert) => {
    setEditingAlertId(alert.id);
    setAlertDesc(alert.description);
    setAlertTargetDate(alert.target_date ? new Date(alert.target_date).toISOString().split('T')[0] : '');
    setAlertTargetMileage(
      alert.target_mileage !== null && alert.target_mileage !== undefined ? String(alert.target_mileage) : ''
    );
    setAlertIsPeriodic(Boolean(alert.is_periodic));
    setAlertIntervalKm(alert.interval_km ? String(alert.interval_km) : '');
    setAlertIntervalMonths(alert.interval_months ? String(alert.interval_months) : '');
    setShowAlertModal(true);
  };

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingAlert(true);
    setError(null);

    try {
      const payload = {
        description: alertDesc,
        targetDate: alertTargetDate || undefined,
        targetMileage: alertTargetMileage !== '' ? Number(alertTargetMileage) : undefined,
        isPeriodic: alertIsPeriodic,
        intervalKm: alertIsPeriodic && alertIntervalKm ? Number(alertIntervalKm) : undefined,
        intervalMonths: alertIsPeriodic && alertIntervalMonths ? Number(alertIntervalMonths) : undefined,
      };

      if (editingAlertId) {
        const updatedAlert = await apiFetch(`/api/alerts/${editingAlertId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setAlerts(alerts.map((a) => (a.id === editingAlertId ? updatedAlert : a)));
      } else {
        const newAlert = await apiFetch(`/api/cars/${carId}/alerts`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAlerts([newAlert, ...alerts]);
      }

      setShowAlertModal(false);
      resetAlertModal();
    } catch (err: any) {
      setError(err.message || 'Error al guardar la revisión programada');
    } finally {
      setSubmittingAlert(false);
    }
  };

  const handleCompleteAlert = async (alertId: number) => {
    try {
      const targetAlert = alerts.find((a) => a.id === alertId);
      const updated = await apiFetch(`/api/alerts/${alertId}/complete`, {
        method: 'PUT',
      });
      const { nextAlert, ...completedAlert } = updated;
      let nextAlerts = alerts.map((a) => (a.id === alertId ? completedAlert : a));

      if (nextAlert) {
        nextAlerts = [nextAlert, ...nextAlerts];
      } else if (targetAlert && !targetAlert.is_periodic && /aceite|revisi[oó]n/i.test(targetAlert.description) && car) {
        const interval = 15000;
        const nextMileage = car.mileage + interval;
        const scheduleNext = confirm(
          `¡Enhorabuena por completar la revisión!\n\n¿Deseas programar automáticamente el próximo cambio de aceite / revisión periódica en +${interval.toLocaleString()} km (a los ${nextMileage.toLocaleString()} km)?`
        );
        if (scheduleNext) {
          try {
            const created = await apiFetch(`/api/cars/${carId}/alerts`, {
              method: 'POST',
              body: JSON.stringify({
                description: 'Cambio de aceite y revisión periódica (cada 15.000 km)',
                targetMileage: nextMileage,
                isPeriodic: true,
                intervalKm: interval,
              }),
            });
            nextAlerts = [created, ...nextAlerts];
          } catch (createErr) {
            console.error('Error auto-scheduling next alert:', createErr);
          }
        }
      }

      setAlerts(nextAlerts);
    } catch (err: any) {
      alert(err.message || 'Error al completar la alerta');
    }
  };

  const handleDeleteAlert = async (alertId: number) => {
    if (!confirm('¿Deseas eliminar este aviso/recordatorio?')) return;

    try {
      await apiFetch(`/api/alerts/${alertId}`, {
        method: 'DELETE',
      });
      setAlerts(alerts.filter((a) => a.id !== alertId));
    } catch (err: any) {
      alert(err.message || 'Error al eliminar la alerta');
    }
  };

  const openNewFuelModal = () => {
    setEditingFuelId(null);
    setFuelDate(new Date().toISOString().split('T')[0]);
    setFuelMileage(car?.mileage || 0);
    setFuelLiters('');
    setFuelPricePerLiter('');
    setFuelTotalCost('');
    setFuelIsFull(true);
    setShowFuelModal(true);
  };

  const openEditFuelLog = (log: FuelLog) => {
    setEditingFuelId(log.id);
    setFuelDate(new Date(log.date).toISOString().split('T')[0]);
    setFuelMileage(log.mileage);
    setFuelLiters(String(Number(log.liters)));
    setFuelPricePerLiter(String(Number(log.price_per_liter)));
    setFuelTotalCost(Number(log.total_cost).toFixed(2));
    setFuelIsFull(Boolean(log.is_full_tank));
    setShowFuelModal(true);
  };

  const handleAddFuelLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFuel(true);
    setError(null);

    try {
      const payload = {
        date: fuelDate,
        mileage: Number(fuelMileage),
        liters: Number(fuelLiters),
        pricePerLiter: Number(fuelPricePerLiter),
        totalCost: fuelTotalCost ? Number(fuelTotalCost) : undefined,
        isFullTank: fuelIsFull,
      };

      if (editingFuelId) {
        await apiFetch(`/api/fuel/${editingFuelId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`/api/cars/${carId}/fuel`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      // Re-fetch all data to ensure car mileage, fuel logs, and stats are synced
      await fetchData();

      setShowFuelModal(false);
      setEditingFuelId(null);
      setFuelDate(new Date().toISOString().split('T')[0]);
      setFuelLiters('');
      setFuelPricePerLiter('');
      setFuelTotalCost('');
      setFuelIsFull(true);
    } catch (err: any) {
      setError(err.message || 'Error al guardar el registro de combustible');
    } finally {
      setSubmittingFuel(false);
    }
  };

  const handleDeleteFuelLog = async (logId: number) => {
    if (!confirm('¿Deseas eliminar este registro de combustible?')) return;

    try {
      await apiFetch(`/api/fuel/${logId}`, {
        method: 'DELETE',
      });
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error al eliminar el repostaje');
    }
  };

  const getAverageDailyMileage = () => {
    if (!car) return 0;
    return calculateAverageDailyMileage(car.mileage, [...maintenances, ...fuelLogs]);
  };

  // Helper to determine active alerts status
  const getAlertStatus = (alert: Alert, currentMileage: number) => {
    if (alert.is_completed) return { label: 'Completado', type: 'completed' };

    let isDanger = false;
    let isWarning = false;
    let reasons: string[] = [];

    if (alert.target_date) {
      const diffTime = new Date(alert.target_date).getTime() - new Date().getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        isDanger = true;
        reasons.push('Vencido por fecha');
      } else if (diffDays <= 15) {
        isWarning = true;
        reasons.push(`Vence en ${diffDays} días`);
      }
    }

    if (alert.target_mileage) {
      const diffMileage = alert.target_mileage - currentMileage;
      if (diffMileage <= 0) {
        isDanger = true;
        reasons.push('Kilometraje superado');
      } else if (diffMileage <= 1000) {
        isWarning = true;
        reasons.push(`Faltan ${diffMileage.toLocaleString()} km`);
      }
    }

    if (isDanger) return { label: reasons.join(' / '), type: 'active-danger' };
    if (isWarning) return { label: reasons.join(' / '), type: 'active-warning' };

    let futureDetails = [];
    if (alert.target_date) {
      futureDetails.push(new Date(alert.target_date).toLocaleDateString('es-ES', { timeZone: 'UTC' }));
    }
    if (alert.target_mileage) {
      futureDetails.push(`${alert.target_mileage.toLocaleString()} km`);
    }
    return { label: `Programado: ${futureDetails.join(' o ')}`, type: 'normal' };
  };

  const getLogsWithConsumption = () => {
    const sortedLogs = [...fuelLogs].sort((a, b) => a.mileage - b.mileage);
    const result: (FuelLog & { consumption?: number })[] = [];
    
    for (let i = 0; i < sortedLogs.length; i++) {
      const current = sortedLogs[i];
      let consumption: number | undefined;
      
      if (current.is_full_tank && i > 0) {
        let prevFull: FuelLog | null = null;
        for (let j = i - 1; j >= 0; j--) {
          if (sortedLogs[j].is_full_tank) {
            prevFull = sortedLogs[j];
            break;
          }
        }
        if (prevFull) {
          const distance = current.mileage - prevFull.mileage;
          if (distance > 0) {
            consumption = (Number(current.liters) / distance) * 100;
          }
        }
      }
      result.push({ ...current, consumption });
    }
    
    return result.reverse();
  };

  const getAverageConsumption = (logsWithCons: (FuelLog & { consumption?: number })[]) => {
    const validCons = logsWithCons
      .map(l => l.consumption)
      .filter((c): c is number => c !== undefined && c > 0);
    if (validCons.length === 0) return 0;
    return validCons.reduce((sum, c) => sum + c, 0) / validCons.length;
  };

  const renderFuelChart = (logsWithCons: (FuelLog & { consumption?: number })[] | any[]) => {
    const chartLogs = [...logsWithCons]
      .reverse()
      .filter(l => l.consumption !== undefined && l.consumption > 0);

    if (chartLogs.length < 2) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '160px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Se necesitan al menos 2 llenados de tanque para mostrar el gráfico.
        </div>
      );
    }

    const values = chartLogs.map(l => l.consumption as number);
    const minVal = Math.min(...values) * 0.9;
    const maxVal = Math.max(...values) * 1.1;
    const valRange = maxVal - minVal || 1;

    const width = 500;
    const height = 150;
    const padding = 20;

    const points = chartLogs.map((log, index) => {
      const x = padding + (index / (chartLogs.length - 1)) * (width - 2 * padding);
      const y = height - padding - (((log.consumption as number) - minVal) / valRange) * (height - 2 * padding);
      return { x, y, val: log.consumption as number, date: log.date };
    });

    const dPath = `M ${points.map(p => `${p.x} ${p.y}`).join(' L ')}`;

    return (
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ overflow: 'visible' }}>
          <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="rgba(255,255,255,0.05)" strokeDasharray="3" />
          <line x1={padding} y1={height/2} x2={width - padding} y2={height/2} stroke="rgba(255,255,255,0.05)" strokeDasharray="3" />
          <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="rgba(255,255,255,0.1)" />

          <path d={dPath} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {points.map((p, idx) => (
            <g key={idx} className="chart-dot-group" style={{ cursor: 'pointer' }}>
              <circle cx={p.x} cy={p.y} r="4" fill="var(--primary)" stroke="#fff" strokeWidth="1.5" />
              <title>{`${p.val.toFixed(1)} L/100km - ${new Date(p.date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}`}</title>
            </g>
          ))}
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${padding}px`, color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '6px' }}>
          <span>{new Date(chartLogs[0].date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}</span>
          <span>Evolución Consumo (L/100km)</span>
          <span>{new Date(chartLogs[chartLogs.length - 1].date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}</span>
        </div>
      </div>
    );
  };

  const logsWithCons = getLogsWithConsumption();
  const avgFuelCons = getAverageConsumption(logsWithCons);
  const totalFuelCost = fuelLogs.reduce((sum, l) => sum + Number(l.total_cost), 0);
  const avgFuelPricePerLiter = fuelLogs.length > 0 ? fuelLogs.reduce((sum, l) => sum + Number(l.price_per_liter), 0) / fuelLogs.length : 0;

  const getTemporalAverages = () => {
    if (!car || fuelLogs.length === 0) {
      return { kmPerMonth: 0, costPerMonth: 0, litersPerMonth: 0 };
    }
    
    const sortedLogs = [...fuelLogs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const oldestLog = sortedLogs[0];
    const newestLog = sortedLogs[sortedLogs.length - 1];
    
    const timeDiffMs = new Date(newestLog.date).getTime() - new Date(oldestLog.date).getTime();
    let days = Math.ceil(timeDiffMs / (1000 * 60 * 60 * 24));
    
    if (days <= 0) {
      days = 30; // fallback to 1 month
    }
    
    const kmDiff = newestLog.mileage - oldestLog.mileage;
    const periodCost = fuelLogs.reduce((sum, l) => sum + Number(l.total_cost), 0);
    const periodLiters = fuelLogs.reduce((sum, l) => sum + Number(l.liters), 0);
    
    const kmPerDay = kmDiff > 0 ? kmDiff / days : (car.mileage - (oldestLog.mileage || 0)) / days || 0;
    const costPerDay = periodCost / days;
    const litersPerDay = periodLiters / days;
    
    return {
      kmPerMonth: kmPerDay * 30.4,
      costPerMonth: costPerDay * 30.4,
      litersPerMonth: litersPerDay * 30.4,
      days
    };
  };

  const temporalStats = getTemporalAverages();

  const totalSpent = maintenances.reduce((sum, m) => sum + Number(m.cost), 0);

  if (loading) {
    return (
      <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <Loader2 className="animate-spin" size={48} style={{ color: 'var(--primary)', marginBottom: '16px' }} />
        <p>Cargando detalles...</p>
      </div>
    );
  }

  if (error || !car) {
    return (
      <div className="container">
        <div className="glass-card" style={{ borderColor: 'var(--danger)', color: '#ff8a8a', padding: '24px', textAlign: 'center' }}>
          <p>{error || 'No se pudo cargar la información del vehículo'}</p>
          <button className="btn-secondary" style={{ marginTop: '16px' }} onClick={onBack}>
            <ArrowLeft size={16} /> Volver al panel
          </button>
        </div>
      </div>
    );
  }

  const isOwner = car.user_id === currentUser?.id;
  const canEdit = isOwner || car.access === 'editor';
  const isViewer = !isOwner && car.access === 'viewer';

  const avgDailyKm = getAverageDailyMileage();
  const nextRevision = getNextVehicleRevisionSummary(alerts, car.mileage, avgDailyKm);
  const nextRevisionColor =
    nextRevision?.severity === 'overdue'
      ? 'var(--danger)'
      : nextRevision?.severity === 'warning'
      ? 'var(--warning)'
      : '#f59e0b';
  const nextRevisionBg =
    nextRevision?.severity === 'overdue'
      ? 'rgba(239, 68, 68, 0.15)'
      : nextRevision?.severity === 'warning'
      ? 'rgba(245, 158, 11, 0.18)'
      : 'rgba(245, 158, 11, 0.12)';

  return (
    <>
      <div className="container animate-fade-in" style={{ paddingBottom: '60px' }}>
      {/* Header / Nav */}
      <div className="back-btn" onClick={onBack}>
        <ArrowLeft size={18} /> Volver al Dashboard
      </div>

      {/* Role Banner for Shared Access */}
      {!isOwner && isViewer && (
        <div style={{
          background: 'rgba(59, 130, 246, 0.1)',
          border: '1px solid rgba(59, 130, 246, 0.25)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 18px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          color: '#93c5fd',
          fontSize: '0.9rem'
        }}>
          <Eye size={20} style={{ flexShrink: 0 }} />
          <div>
            <strong>Modo Solo Lectura:</strong> Este vehículo ha sido compartido contigo con permisos de visualización. Puedes consultar el historial, consumos y alertas, pero no modificar datos ni registrar mantenimientos.
          </div>
        </div>
      )}
      {!isOwner && canEdit && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.1)',
          border: '1px solid rgba(16, 185, 129, 0.25)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 18px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          color: '#86efac',
          fontSize: '0.9rem'
        }}>
          <Edit3 size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Modo Editor:</strong> Tienes permisos de edición sobre este vehículo compartido. Puedes registrar mantenimientos, repostajes, programar alertas y editar los datos técnicos del coche.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px', marginBottom: '32px' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 800 }}>{car.brand} {car.model}</h1>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
            <span className="car-plate" style={{ fontSize: '1rem', padding: '6px 12px' }}>{car.license_plate}</span>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span style={{ color: 'var(--text-secondary)' }}>Año {car.year}</span>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span style={{ color: 'var(--text-secondary)' }}>Color: {car.color || 'N/E'}</span>
            {isOwner ? (
              <span style={{
                fontSize: '0.8rem',
                padding: '2px 8px',
                borderRadius: '12px',
                fontWeight: 600,
                background: 'rgba(138, 43, 226, 0.15)',
                color: 'var(--primary)',
                border: '1px solid rgba(138, 43, 226, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                <Shield size={12} /> Propietario
              </span>
            ) : (
              <span style={{
                fontSize: '0.8rem',
                padding: '2px 8px',
                borderRadius: '12px',
                fontWeight: 600,
                background: canEdit ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                color: canEdit ? 'var(--success)' : '#60a5fa',
                border: `1px solid ${canEdit ? 'rgba(16, 185, 129, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                {canEdit ? <Edit3 size={12} /> : <Eye size={12} />}
                {canEdit ? 'Rol: Editor' : 'Rol: Visualizador'}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {activeTab === 'maintenance' && canEdit && (
            <button className="btn-primary" onClick={() => {
              setMileage(car.mileage);
              setShowMaintModal(true);
            }}>
              <Plus size={18} /> Registrar Mantenimiento
            </button>
          )}
          {activeTab === 'alerts' && canEdit && (
            <button className="btn-primary" onClick={openNewAlertModal}>
              <Bell size={18} /> Programar Revisión / Alerta
            </button>
          )}
          {activeTab === 'fuel' && canEdit && (
            <button className="btn-primary" onClick={openNewFuelModal} style={{ background: 'var(--success)', boxShadow: '0 4px 15px var(--success-glow)' }}>
              <Fuel size={18} /> Registrar Repostaje
            </button>
          )}
          {canEdit && (
            <button className="btn-secondary" onClick={openEditCarModal}>
              <Edit3 size={18} /> Editar Detalles
            </button>
          )}
          <button className="btn-secondary" onClick={handleExportCSV}>
            📥 Exportar CSV
          </button>
          <button className="btn-secondary" onClick={handlePrintPDF}>
            🖨️ Imprimir PDF
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid" style={{ marginBottom: '40px' }}>
        <div className="glass-card stat-card">
          <div className="stat-icon" style={{ background: 'rgba(138, 43, 226, 0.15)', color: 'var(--primary)' }}>
            <Milestone size={28} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Kilometraje Actual</span>
            <span className="stat-value">{car.mileage.toLocaleString()} km</span>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--success)' }}>
            <Coins size={28} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Inversión en Mantenimiento</span>
            <span className="stat-value">{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</span>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
            <Layers size={28} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Revisiones Realizadas</span>
            <span className="stat-value">{maintenances.length}</span>
          </div>
        </div>

        <div
          className="glass-card stat-card"
          onClick={() => {
            if (!nextRevision && canEdit) {
              openNewAlertModal();
            } else {
              setActiveTab('alerts');
            }
          }}
          style={{
            cursor: 'pointer',
            borderColor:
              nextRevision?.severity === 'overdue'
                ? 'rgba(239, 68, 68, 0.45)'
                : nextRevision?.severity === 'warning'
                ? 'rgba(245, 158, 11, 0.4)'
                : undefined,
          }}
          title={nextRevision ? nextRevision.alert.description : 'Programar próxima revisión o cambio de aceite'}
        >
          <div className="stat-icon" style={{ background: nextRevisionBg, color: nextRevisionColor }}>
            <Wrench size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Próxima Revisión / Aceite</span>
            {nextRevision ? (
              <>
                <span
                  className="stat-value"
                  style={{
                    color:
                      nextRevision.severity === 'overdue'
                        ? 'var(--danger)'
                        : nextRevision.severity === 'warning'
                        ? 'var(--warning)'
                        : 'var(--text-primary)',
                  }}
                >
                  {nextRevision.primaryValue}
                </span>
                <span
                  className="stat-subtext"
                  style={{
                    color:
                      nextRevision.severity === 'overdue'
                        ? 'var(--danger)'
                        : nextRevision.severity === 'warning'
                        ? 'var(--warning)'
                        : 'hsl(263, 90%, 75%)',
                  }}
                >
                  {nextRevision.severity === 'overdue'
                    ? nextRevision.kmLabel || nextRevision.timeLabel
                    : nextRevision.remainingKm !== null && nextRevision.remainingKm > 0
                    ? nextRevision.timeLabel
                      ? `Faltan • ${nextRevision.timeLabel}`
                      : nextRevision.alert.target_mileage
                      ? `A los ${nextRevision.alert.target_mileage.toLocaleString()} km`
                      : 'Restantes'
                    : nextRevision.alert.target_date
                    ? `Fecha: ${new Date(nextRevision.alert.target_date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}`
                    : nextRevision.timeLabel}
                </span>
                <span className="stat-desc">{nextRevision.alert.description}</span>
              </>
            ) : (
              <>
                <span className="stat-value" style={{ fontSize: '1.25rem', color: 'var(--text-secondary)' }}>
                  Sin programar
                </span>
                <span className="stat-desc">
                  {canEdit ? 'Pulsa para programar revisión' : 'Sin avisos activos'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="tabs-nav animate-fade-in" style={{ display: 'flex', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '12px', marginBottom: '32px', flexWrap: 'wrap' }}>
        <button 
          type="button" 
          className={`btn ${activeTab === 'maintenance' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('maintenance')}
          style={{ padding: '8px 16px', fontSize: '0.9rem' }}
        >
          🔧 Historial de Mantenimientos
        </button>
        <button 
          type="button" 
          className={`btn ${activeTab === 'alerts' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('alerts')}
          style={{ padding: '8px 16px', fontSize: '0.9rem' }}
        >
          🔔 Alertas e Hitos Predictivos
        </button>
        <button 
          type="button" 
          className={`btn ${activeTab === 'fuel' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('fuel')}
          style={{ padding: '8px 16px', fontSize: '0.9rem' }}
        >
          ⛽ Consumo de Combustible
        </button>
        {isOwner && (
          <button 
            type="button" 
            className={`btn ${activeTab === 'share' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('share')}
            style={{ padding: '8px 16px', fontSize: '0.9rem' }}
          >
            👥 Compartir Acceso
          </button>
        )}
      </div>

      {/* Main Section: Two-Column Layout */}
      <div className="detail-layout" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '32px', alignItems: 'start' }}>
        
        {/* Left Side: Active Tab Content (spans 2 columns on large screens) */}
        <div style={{ gridColumn: 'span 2' }}>
          
          {/* TAB 1: MAINTENANCE TIMELINE */}
          {activeTab === 'maintenance' && (
            <div className="animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>
                Historial de Mantenimiento
              </h3>

              {maintenances.length === 0 ? (
                <div className="glass-card empty-state" style={{ padding: '60px 20px' }}>
                  <div className="empty-icon" style={{ fontSize: '3rem' }}>🔧</div>
                  <h4>No hay mantenimientos registrados</h4>
                  <p style={{ maxWidth: '400px', margin: '0 auto 12px' }}>
                    Aún no has anotado ninguna revisión o reparación para este coche.
                  </p>
                  <button className="btn-secondary" onClick={() => setShowMaintModal(true)}>
                    Registrar primer mantenimiento
                  </button>
                </div>
              ) : (
                <div className="timeline">
                  {maintenances.map((maint) => (
                    <div key={maint.id} className="timeline-item">
                      <div className="timeline-marker"></div>
                      
                      <div className="timeline-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span className="timeline-date" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Calendar size={14} />
                            {new Date(maint.date).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>•</span>
                          <span className="timeline-date" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Milestone size={14} />
                            {maint.mileage.toLocaleString()} km
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="timeline-cost">{Number(maint.cost).toFixed(2)} €</span>
                          {canEdit && (
                            <>
                              <button 
                                className="btn-secondary" 
                                style={{ padding: '6px', background: 'transparent', borderColor: 'transparent', color: 'var(--text-primary)' }}
                                onClick={() => openEditMaintenance(maint)}
                                title="Editar mantenimiento"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button 
                                className="btn-secondary" 
                                style={{ padding: '6px', background: 'transparent', borderColor: 'transparent', color: 'var(--text-muted)' }}
                                onClick={() => handleDeleteMaintenance(maint.id)}
                                title="Eliminar mantenimiento"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="timeline-body">
                        <p style={{ fontWeight: 500, fontSize: '1.05rem', marginBottom: maint.details ? '4px' : '8px' }}>{maint.description}</p>
                        {maint.details && (
                          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '12px', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                            {maint.details}
                          </p>
                        )}
                        
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
                          <span style={{ 
                            fontSize: '0.8rem', 
                            padding: '2px 8px', 
                            borderRadius: '6px', 
                            background: 'rgba(255,255,255,0.06)',
                            color: 'var(--text-secondary)',
                          }}>
                            Categoría: <strong>{maint.category || 'Otros'}</strong>
                          </span>
                          {maint.document_path && (
                            <button 
                              type="button"
                              className="btn-secondary" 
                              style={{ 
                                padding: '4px 8px', 
                                fontSize: '0.78rem', 
                                display: 'inline-flex', 
                                alignItems: 'center', 
                                gap: '4px',
                              }}
                              onClick={() => {
                                const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && window.location.port === '5173' ? 'http://localhost:5001' : '');
                                const currentToken = localStorage.getItem('token') || '';
                                const tokenQuery = currentToken ? `?token=${encodeURIComponent(currentToken)}` : '';
                                setPreviewDocUrl(`${baseUrl}${maint.document_path}${tokenQuery}`);
                              }}
                            >
                              📄 Ver Documento
                            </button>
                          )}
                        </div>

                        {(() => {
                          const list = typeof maint.checklist === 'string' ? JSON.parse(maint.checklist) : maint.checklist;
                          if (list && Array.isArray(list) && list.length > 0) {
                            return (
                              <div className="timeline-checklist-display" style={{ marginBottom: '12px' }}>
                                <div className="timeline-checklist-title">Puntos Verificados</div>
                                <div className="timeline-checklist-grid">
                                  {list.map((item, idx) => (
                                    <div key={idx} className="timeline-checklist-item checked">
                                      <span style={{ color: 'var(--success)' }}>✓</span>
                                      <span>{item}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })()}

                        {maint.parts && maint.parts.length > 0 && (
                          <div className="timeline-parts">
                            <div className="timeline-parts-title">Piezas Utilizadas</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                              {maint.parts.map((part) => (
                                <span key={part.id} className="part-tag">
                                  {part.part_name} 
                                  {part.brand && ` (${part.brand})`}
                                  {part.quantity > 1 && ` x${part.quantity}`}
                                  {part.price > 0 && ` - ${(Number(part.price) * part.quantity).toFixed(2)}€`}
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
          )}

          {/* TAB 2: DETAILED PREDICTIVE ALERTS */}
          {activeTab === 'alerts' && (
            <div className="animate-fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Media estimada: <strong>{getAverageDailyMileage().toFixed(1)} km/día</strong>
                </span>
              </div>

              {/* Default Customizable Periodic Oil & Maintenance Milestone */}
              {canEdit && !alerts.some(a => !a.is_completed && /aceite|revisi[oó]n/i.test(a.description)) && (
                <div 
                  className="glass-card" 
                  style={{ 
                    padding: '22px 24px', 
                    marginBottom: '24px', 
                    border: '1px solid rgba(138, 43, 226, 0.35)', 
                    background: 'linear-gradient(135deg, rgba(138, 43, 226, 0.12), rgba(59, 130, 246, 0.08))',
                    borderRadius: 'var(--radius-lg)',
                    boxShadow: '0 8px 32px rgba(138, 43, 226, 0.15)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                    <div style={{ flex: '1', minWidth: '280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span style={{ fontSize: '1.4rem' }}>🛢️</span>
                        <h4 style={{ margin: 0, fontSize: '1.2rem', color: '#f3e8ff', fontWeight: 800 }}>
                          Hito Predictivo: Cambio de Aceite y Revisión Periódica
                        </h4>
                      </div>
                      <p style={{ margin: '0 0 14px 0', fontSize: '0.9rem', color: 'var(--text-secondary)', maxWidth: '680px', lineHeight: '1.5' }}>
                        Alerta predictiva configurable para tu <strong>{car.brand} {car.model}</strong>. Elige el intervalo deseado (10.000 o 15.000 km) y se calculará automáticamente el kilometraje objetivo. Al marcarla como hecha, se te ofrecerá renovar el ciclo automáticamente.
                      </p>

                      {/* Interval selector */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Intervalo:</span>
                        <button
                          type="button"
                          className={`btn ${oilInterval === 10000 ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ padding: '6px 14px', fontSize: '0.82rem', borderRadius: '20px' }}
                          onClick={() => setOilInterval(10000)}
                        >
                          Cada 10.000 km
                        </button>
                        <button
                          type="button"
                          className={`btn ${oilInterval === 15000 ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ padding: '6px 14px', fontSize: '0.82rem', borderRadius: '20px' }}
                          onClick={() => setOilInterval(15000)}
                        >
                          Cada 15.000 km
                        </button>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>o</span>
                          <input
                            type="number"
                            className="form-control"
                            placeholder="Otro (km)"
                            style={{ width: '110px', padding: '5px 10px', fontSize: '0.82rem', margin: 0, borderRadius: '8px' }}
                            value={oilInterval !== 10000 && oilInterval !== 15000 ? oilInterval : ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (val > 0) setOilInterval(val);
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
                      <div style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Odómetro actual: <strong>{car.mileage.toLocaleString()} km</strong><br />
                        Próxima revisión en: <strong style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>{(car.mileage + (oilInterval || 15000)).toLocaleString()} km</strong>
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={creatingOilAlert}
                        onClick={() => handleCreateDefaultOilAlert(oilInterval || 15000)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', padding: '10px 18px', borderRadius: '8px' }}
                      >
                        {creatingOilAlert ? 'Configurando...' : '⚡ Activar Alerta Periódica'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {alerts.length === 0 ? (
                <div className="glass-card empty-state" style={{ padding: '40px 20px' }}>
                  <BellOff size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                  <h4>No hay avisos programados</h4>
                  <p style={{ maxWidth: '400px', margin: '0 auto 16px', fontSize: '0.9rem' }}>
                    Configura avisos por kilometraje o fecha para recibir avisos proactivos cuando toque cambiar piezas o pasar la ITV.
                  </p>
                  {canEdit && (
                    <button className="btn-primary" onClick={openNewAlertModal}>
                      + Programar revisión o aviso
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Active Alerts */}
                  {alerts.filter(a => !a.is_completed).length > 0 && (
                    <div>
                      <h4 style={{ color: 'var(--warning)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={16} /> Pendientes o en Progreso
                      </h4>
                      <div className="alerts-grid form-row">
                        {alerts.filter(a => !a.is_completed).map((alert) => {
                          const status = getAlertStatus(alert, car.mileage);
                          const dailyKm = getAverageDailyMileage();
                          const isPeriodicAlert = Boolean(alert.is_periodic) || /aceite|revisi[oó]n/i.test(alert.description);
                          const periodicParts: string[] = [];
                          if (alert.interval_km) periodicParts.push(`cada ${alert.interval_km.toLocaleString()} km`);
                          if (alert.interval_months) {
                            periodicParts.push(
                              alert.interval_months % 12 === 0
                                ? `cada ${alert.interval_months / 12} ${alert.interval_months === 12 ? 'año' : 'años'}`
                                : `cada ${alert.interval_months} meses`
                            );
                          }
                          const periodicLabel =
                            periodicParts.length > 0
                              ? `🔄 Periódica (${periodicParts.join(' y ')})`
                              : '🔄 Ciclo Periódico';
                          
                          // Predictive estimation calculation
                          let predictionText = '';
                          let progressPercent = 0;
                          
                          if (alert.target_mileage) {
                            progressPercent = Math.min(100, Math.max(0, (car.mileage / alert.target_mileage) * 100));
                            
                            if (dailyKm > 0) {
                              const remainingKm = alert.target_mileage - car.mileage;
                              if (remainingKm > 0) {
                                const remainingDays = Math.round(remainingKm / dailyKm);
                                const predictedDate = new Date();
                                predictedDate.setDate(predictedDate.getDate() + remainingDays);
                                predictionText = `Estimado para el ${predictedDate.toLocaleDateString('es-ES')} (~${remainingDays} días)`;
                              } else {
                                predictionText = '¡Kilometraje de aviso superado!';
                              }
                            }
                          }

                          return (
                            <div 
                              key={alert.id} 
                              className={`glass-card alert-card ${status.type === 'active-danger' ? 'active-danger' : status.type === 'active-warning' ? 'active-warning' : ''}`}
                              style={{ display: 'flex', flexDirection: 'column', justifySelf: 'stretch', transform: 'none', boxShadow: 'none' }}
                            >
                              <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                                  <span className="alert-status-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
                                    {status.label}
                                  </span>
                                  {isPeriodicAlert && (
                                    <span style={{
                                      fontSize: '0.72rem',
                                      padding: '2px 8px',
                                      borderRadius: '12px',
                                      fontWeight: 600,
                                      background: 'rgba(138, 43, 226, 0.15)',
                                      color: 'var(--primary)',
                                      border: '1px solid rgba(138, 43, 226, 0.3)'
                                    }}>
                                      {periodicLabel}
                                    </span>
                                  )}
                                </div>
                                <h4 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 12px 0' }}>{alert.description}</h4>
                                
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  {alert.target_date && (
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                      <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                                      <span>Fecha programada: {new Date(alert.target_date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}</span>
                                    </div>
                                  )}
                                  {alert.target_mileage && (
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                      <Milestone size={14} style={{ color: 'var(--text-muted)' }} />
                                      <span>Kilometraje programado: {alert.target_mileage.toLocaleString()} km</span>
                                    </div>
                                  )}
                                  {alert.is_periodic && (alert.interval_km || alert.interval_months) && (
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                      Al completarse se renovará automáticamente
                                      {alert.interval_km && alert.target_mileage
                                        ? ` a los ${(alert.target_mileage + alert.interval_km).toLocaleString()} km`
                                        : ''}
                                      {alert.interval_km && alert.interval_months ? ' y ' : ''}
                                      {alert.interval_months
                                        ? ` +${alert.interval_months} meses`
                                        : ''}.
                                    </div>
                                  )}
                                </div>

                                {alert.target_mileage && (
                                  <div style={{ marginTop: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                      <span>Progreso Odométrico</span>
                                      <span>{progressPercent.toFixed(0)}%</span>
                                    </div>
                                    <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                                      <div style={{ width: `${progressPercent}%`, height: '100%', background: status.type === 'active-danger' ? 'var(--danger)' : status.type === 'active-warning' ? 'var(--warning)' : 'var(--primary)' }}></div>
                                    </div>
                                    {predictionText && (
                                      <p style={{ fontSize: '0.8rem', color: 'hsl(263, 90%, 75%)', marginTop: '6px', fontStyle: 'italic' }}>
                                        🔮 {predictionText}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              {canEdit && (
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '12px' }}>
                                  <button 
                                    className="btn-secondary"
                                    style={{ 
                                      padding: '6px 12px', 
                                      fontSize: '0.8rem', 
                                      background: 'rgba(16, 185, 129, 0.05)', 
                                      borderColor: 'rgba(16, 185, 129, 0.15)',
                                      color: 'var(--success)'
                                    }}
                                    onClick={() => handleCompleteAlert(alert.id)}
                                  >
                                    <Check size={14} /> Hecho
                                  </button>
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '6px 8px', color: 'var(--text-primary)', background: 'transparent', borderColor: 'transparent' }}
                                    onClick={() => openEditAlertModal(alert)}
                                    title="Editar revisión programada"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '6px 8px', color: 'var(--danger)', background: 'transparent', borderColor: 'transparent' }}
                                    onClick={() => handleDeleteAlert(alert.id)}
                                    title="Eliminar revisión programada"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Completed Alerts */}
                  {alerts.filter(a => a.is_completed).length > 0 && (
                    <div style={{ marginTop: '24px' }}>
                      <h4 style={{ color: 'var(--text-muted)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Check size={16} /> Completados Históricos
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {alerts.filter(a => a.is_completed).map((alert) => (
                          <div 
                            key={alert.id}
                            className="glass-cardCompleted"
                            style={{ 
                              display: 'flex', 
                              justifyContent: 'space-between', 
                              alignItems: 'center', 
                              padding: '12px 18px',
                              background: 'rgba(255,255,255,0.01)',
                              border: '1px solid rgba(255,255,255,0.03)',
                              borderRadius: 'var(--radius-md)',
                              opacity: 0.6
                            }}
                          >
                            <div>
                              <span style={{ textDecoration: 'line-through', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                {alert.description}
                              </span>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '12px', marginTop: '2px' }}>
                                {alert.target_date && <span>Límite: {new Date(alert.target_date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}</span>}
                                {alert.target_mileage && <span>Kilómetros: {alert.target_mileage.toLocaleString()} km</span>}
                              </div>
                            </div>
                            {canEdit && (
                              <button 
                                className="btn-secondary" 
                                style={{ padding: '6px', color: 'var(--danger)', background: 'transparent', borderColor: 'transparent' }}
                                onClick={() => handleDeleteAlert(alert.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: FUEL CONSUMPTION & LOGS */}
          {activeTab === 'fuel' && (
            <div className="animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>
                Registro de Combustible
              </h3>

              {/* Fuel Quick Metrics */}
              <div className="stats-grid" style={{ marginBottom: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                {/* Consumo Medio L/100km */}
                <div className="glass-card stat-card" style={{ padding: '16px', boxShadow: 'none', transform: 'none' }}>
                  <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--success)', width: '42px', height: '42px' }}>
                    <Droplet size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Consumo Medio</span>
                    <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                      {avgFuelCons > 0 ? `${avgFuelCons.toFixed(2)} L/100` : 'N/A'}
                    </span>
                  </div>
                </div>

                {/* Kilometraje Medio Temporal */}
                <div className="glass-card stat-card" style={{ padding: '16px', boxShadow: 'none', transform: 'none' }}>
                  <div className="stat-icon" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', width: '42px', height: '42px' }}>
                    <Milestone size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Kilometraje por Tiempo</span>
                    <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                      {temporalStats.kmPerMonth > 0 ? `${Math.round(temporalStats.kmPerMonth).toLocaleString()} km/mes` : 'N/A'}
                    </span>
                    {temporalStats.kmPerMonth > 0 && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        ~ {(temporalStats.kmPerMonth / 30.4).toFixed(1)} km/día
                      </span>
                    )}
                  </div>
                </div>

                {/* Gasto Medio Temporal */}
                <div className="glass-card stat-card" style={{ padding: '16px', boxShadow: 'none', transform: 'none' }}>
                  <div className="stat-icon" style={{ background: 'rgba(138, 43, 226, 0.15)', color: 'var(--primary)', width: '42px', height: '42px' }}>
                    <Coins size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Gasto por Tiempo</span>
                    <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                      {temporalStats.costPerMonth > 0 ? `${temporalStats.costPerMonth.toFixed(2)} €/mes` : 'N/A'}
                    </span>
                    {temporalStats.litersPerMonth > 0 && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        ~ {temporalStats.litersPerMonth.toFixed(1)} L/mes
                      </span>
                    )}
                  </div>
                </div>

                {/* Gasto Total Acumulado */}
                <div className="glass-card stat-card" style={{ padding: '16px', boxShadow: 'none', transform: 'none' }}>
                  <div className="stat-icon" style={{ background: 'rgba(239, 68, 68, 0.15)', color: 'var(--danger)', width: '42px', height: '42px' }}>
                    <Fuel size={20} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Gasto Total</span>
                    <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                      {totalFuelCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </span>
                    {avgFuelPricePerLiter > 0 && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Precio medio: {avgFuelPricePerLiter.toFixed(3)} €/L
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Fuel Evolution SVG Chart */}
              {fuelLogs.length >= 2 && (
                <div className="glass-card" style={{ padding: '20px', marginBottom: '24px', boxShadow: 'none', transform: 'none' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <TrendingUp size={16} /> Tendencia de Consumo (L/100km)
                  </h4>
                  {renderFuelChart(logsWithCons)}
                </div>
              )}

              {/* Fuel Odometer Warning */}
              {fuelLogs.length === 0 ? (
                <div className="glass-card empty-state" style={{ padding: '40px 20px' }}>
                  <Fuel size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                  <h4>No hay repostajes registrados</h4>
                  <p style={{ maxWidth: '400px', margin: '0 auto 16px', fontSize: '0.9rem' }}>
                    Registra cada carga de gasolina/diésel para calcular con precisión la eficiencia L/100km de tu motor y monitorizar los gastos.
                  </p>
                  <button className="btn-primary" onClick={openNewFuelModal} style={{ background: 'var(--success)' }}>
                    Registrar primer repostaje
                  </button>
                </div>
              ) : (
                <div className="glass-card" style={{ padding: '20px', overflowX: 'auto', boxShadow: 'none', transform: 'none' }}>
                  <h4 style={{ fontSize: '1.1rem', marginBottom: '16px', fontWeight: 700 }}>Historial de Llenados</h4>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '500px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                        <th style={{ padding: '10px' }}>Fecha</th>
                        <th style={{ padding: '10px' }}>Kilómetros</th>
                        <th style={{ padding: '10px' }}>Litros</th>
                        <th style={{ padding: '10px' }}>Precio/L</th>
                        <th style={{ padding: '10px' }}>Total Coste</th>
                        <th style={{ padding: '10px' }}>Depósito</th>
                        <th style={{ padding: '10px' }}>Consumo</th>
                        {canEdit && <th style={{ padding: '10px', textAlign: 'right' }}>Acciones</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {logsWithCons.map((log) => (
                        <tr key={log.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.92rem' }}>
                          <td style={{ padding: '10px', color: 'var(--text-secondary)' }}>
                            {new Date(log.date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}
                          </td>
                          <td style={{ padding: '10px', fontWeight: 600 }}>{log.mileage.toLocaleString()} km</td>
                          <td style={{ padding: '10px' }}>{Number(log.liters).toFixed(2)} L</td>
                          <td style={{ padding: '10px', color: 'var(--text-muted)' }}>{Number(log.price_per_liter).toFixed(3)} €</td>
                          <td style={{ padding: '10px', fontWeight: 600, color: 'var(--text-primary)' }}>{Number(log.total_cost).toFixed(2)} €</td>
                          <td style={{ padding: '10px' }}>
                            <span style={{ 
                              fontSize: '0.78rem', 
                              padding: '2px 6px', 
                              borderRadius: '4px',
                              background: log.is_full_tank ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                              color: log.is_full_tank ? 'var(--success)' : 'var(--warning)'
                            }}>
                              {log.is_full_tank ? 'Lleno' : 'Parcial'}
                            </span>
                          </td>
                          <td style={{ padding: '10px', fontWeight: 700, color: 'var(--success)' }}>
                            {log.consumption ? `${log.consumption.toFixed(2)} L/100` : '-'}
                          </td>
                          {canEdit && (
                            <td style={{ padding: '10px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '4px' }}>
                                <button 
                                  className="btn-secondary"
                                  style={{ padding: '6px', color: 'var(--text-primary)', background: 'transparent', borderColor: 'transparent' }}
                                  onClick={() => openEditFuelLog(log)}
                                  title="Editar repostaje"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button 
                                  className="btn-secondary"
                                  style={{ padding: '6px', color: 'var(--danger)', background: 'transparent', borderColor: 'transparent' }}
                                  onClick={() => handleDeleteFuelLog(log.id)}
                                  title="Eliminar repostaje"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SHARE CAR */}
          {activeTab === 'share' && car && (
            <div className="animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>
                Compartir Acceso al Vehículo
              </h3>

              {car.user_id === currentUser?.id ? (
                <div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '24px', lineHeight: '1.6' }}>
                    Como propietario del vehículo, puedes compartir el acceso con otros usuarios de la plataforma. Los usuarios autorizados podrán registrar y ver mantenimientos, consumos de combustible y alertas de este vehículo, pero no podrán eliminarlo ni administrar la lista de usuarios compartidos.
                  </p>

                  <div className="glass-card" style={{ padding: '24px', marginBottom: '28px', border: '1px solid rgba(255, 255, 255, 0.08)', background: 'rgba(255, 255, 255, 0.02)' }}>
                    <h4 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Compartir con un nuevo usuario</h4>
                    <form onSubmit={handleShareCar} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <div className="form-group" style={{ flex: '1', minWidth: '220px', marginBottom: 0 }}>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Nombre de usuario o correo electrónico..."
                          value={shareIdentifier}
                          onChange={(e) => setShareIdentifier(e.target.value)}
                          required
                          style={{ margin: 0 }}
                        />
                      </div>
                      <div className="form-group" style={{ minWidth: '220px', marginBottom: 0 }}>
                        <select
                          className="form-control"
                          value={shareRole}
                          onChange={(e) => setShareRole(e.target.value as 'editor' | 'viewer')}
                          style={{ margin: 0 }}
                        >
                          <option value="editor">✏️ Rol Editor (Ver y editar)</option>
                          <option value="viewer">👁️ Rol Visualizador (Solo lectura)</option>
                        </select>
                      </div>
                      <button 
                        type="submit" 
                        className="btn-primary" 
                        disabled={sharing}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                      >
                        {sharing ? 'Compartiendo...' : 'Compartir'}
                      </button>
                    </form>
                    
                    {shareError && (
                      <div style={{ color: '#ff9292', fontSize: '0.85rem', marginTop: '10px' }}>
                        ⚠️ {shareError}
                      </div>
                    )}
                    
                    {shareSuccess && (
                      <div style={{ color: '#86efac', fontSize: '0.85rem', marginTop: '10px' }}>
                        ✓ {shareSuccess}
                      </div>
                    )}
                  </div>

                  <h4 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Usuarios con Acceso Autorizado</h4>
                  {shares.length === 0 ? (
                    <div className="glass-card" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
                      Este vehículo no se ha compartido con ningún usuario todavía.
                    </div>
                  ) : (
                    <div className="table-responsive" style={{ overflowX: 'auto', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-lg)', border: '1px solid rgba(255,255,255,0.05)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
                            <th style={{ padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Usuario</th>
                            <th style={{ padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Email</th>
                            <th style={{ padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Rol</th>
                            <th style={{ padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase', textAlign: 'right' }}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shares.map((sharedUser) => (
                            <tr key={sharedUser.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', fontSize: '0.9rem' }}>
                              <td style={{ padding: '12px 16px', fontWeight: 600 }}>{sharedUser.username}</td>
                              <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{sharedUser.email}</td>
                              <td style={{ padding: '12px 16px' }}>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  padding: '4px 10px',
                                  borderRadius: '12px',
                                  fontSize: '0.8rem',
                                  fontWeight: 600,
                                  background: sharedUser.can_edit ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                  color: sharedUser.can_edit ? 'var(--success)' : '#60a5fa',
                                  border: `1px solid ${sharedUser.can_edit ? 'rgba(16, 185, 129, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`
                                }}>
                                  {sharedUser.can_edit ? '✏️ Editor' : '👁️ Visualizador'}
                                </span>
                              </td>
                              <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    onClick={() => handleToggleShareRole(sharedUser.id, sharedUser.can_edit)}
                                    title={sharedUser.can_edit ? 'Cambiar a Solo lectura' : 'Cambiar a Editor'}
                                  >
                                    {sharedUser.can_edit ? 'Cambiar a Visualizador' : 'Cambiar a Editor'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '6px 12px', color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                                    onClick={() => handleUnshareCar(sharedUser.id)}
                                  >
                                    <Trash2 size={12} /> Revocar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="glass-card" style={{ padding: '24px', textAlign: 'center', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ display: 'inline-flex', justifyContent: 'center', alignItems: 'center', width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', marginBottom: '16px', fontSize: '1.5rem' }}>
                    👥
                  </div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '1.25rem' }}>Vehículo Compartido</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', maxWidth: '500px', margin: '0 auto 16px auto', lineHeight: '1.6' }}>
                    Tienes permisos de lectura y escritura sobre este vehículo porque el propietario te ha concedido acceso.
                  </p>
                  <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 20px', borderRadius: 'var(--radius-md)', display: 'inline-block', border: '1px solid rgba(255,255,255,0.04)' }}>
                    <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Propietario original</span>
                    <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>{car.user?.username || 'Otro usuario'} ({car.user?.email || '-'})</strong>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Right Side Column (spans 1 column) */}
        <div style={{ gridColumn: 'span 1' }}>
          
          {/* Ficha Técnica Card */}
          <div className="specs-panel" style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '1.25rem', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              ⚙️ Ficha Técnica
            </h3>
            <div className="specs-grid">
              <div className="specs-item-row">
                <span className="specs-item-label">Nº Bastidor (VIN)</span>
                <span className="specs-item-value" style={{ fontFamily: 'monospace' }}>{car.vin || 'No especificado'}</span>
              </div>
              <div className="specs-item-row">
                <span className="specs-item-label">Código Motor</span>
                <span className="specs-item-value">{car.engine_code || 'No especificado'}</span>
              </div>
              <div className="specs-item-row">
                <span className="specs-item-label">Neumáticos</span>
                <span className="specs-item-value">{car.tire_size || 'No especificado'}</span>
              </div>
              <div className="specs-item-row">
                <span className="specs-item-label">Aceite Recomendado</span>
                <span className="specs-item-value">{car.oil_type || 'No especificado'}</span>
              </div>
            </div>
          </div>

          {/* Quick Alert Widget if NOT in alerts tab */}
          {activeTab !== 'alerts' && (
            <div className="glass-card" style={{ padding: '20px', boxShadow: 'none', transform: 'none' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Bell size={16} /> Próximos Avisos
              </h3>
              
              {alerts.filter(a => !a.is_completed).length === 0 ? (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
                  No hay alertas pendientes.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {alerts.filter(a => !a.is_completed).slice(0, 3).map((alert) => {
                    const status = getAlertStatus(alert, car.mileage);
                    const rem = evaluateAlertRemaining(alert, car.mileage, avgDailyKm);
                    const remColor =
                      rem.severity === 'overdue'
                        ? 'var(--danger)'
                        : rem.severity === 'warning'
                        ? 'var(--warning)'
                        : 'hsl(263, 90%, 75%)';
                    return (
                      <div key={alert.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: '10px' }}>
                        <span style={{ 
                          fontSize: '0.72rem', 
                          fontWeight: 700, 
                          color: status.type === 'active-danger' ? 'var(--danger)' : status.type === 'active-warning' ? 'var(--warning)' : 'var(--text-muted)'
                        }}>
                          {status.label}
                        </span>
                        <h4 style={{ fontSize: '0.95rem', fontWeight: 600, margin: '2px 0 4px 0' }}>{alert.description}</h4>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 10px', fontSize: '0.8rem', fontWeight: 600, color: remColor }}>
                          {rem.kmLabel && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Milestone size={12} /> {rem.kmLabel}
                            </span>
                          )}
                          {rem.timeLabel && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> {rem.timeLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <button 
                    className="btn-secondary" 
                    style={{ width: '100%', padding: '6px 12px', fontSize: '0.8rem', justifyContent: 'center' }}
                    onClick={() => setActiveTab('alerts')}
                  >
                    Ver todas las alertas
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

      </div>

      {/* Add Maintenance Modal */}
      {showMaintModal && (
        <div className="modal-overlay" onClick={() => setShowMaintModal(false)}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
            <div className="modal-header">
              <h3>{editingMaintId ? 'Editar Mantenimiento' : 'Registrar Mantenimiento'}</h3>
              <button className="modal-close" onClick={() => {
                setShowMaintModal(false);
                setEditingMaintId(null);
                setDescription('');
                setDetails('');
                setParts([]);
                setCost(0);
              }}>×</button>
            </div>

            {error && (
              <div className="glass-card" style={{ borderColor: 'var(--danger)', color: '#ff8a8a', padding: '12px', marginBottom: '16px', fontSize: '0.9rem' }}>
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleAddMaintenance}>
              <div className="form-group">
                <label htmlFor="maint-desc">Descripción / Trabajo Realizado *</label>
                <input
                  type="text"
                  id="maint-desc"
                  className="form-control"
                  placeholder="Ej. Cambio de aceite y filtros, Sustitución de neumáticos delanteros"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="maint-details">Detalles adicionales</label>
                <textarea
                  id="maint-details"
                  className="form-control"
                  placeholder="Añade notas, observaciones o detalles específicos de la reparación..."
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={3}
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="maint-category">Categoría del Mantenimiento *</label>
                  <select
                    id="maint-category"
                    className="form-control"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  >
                    <option value="Otros">Otros</option>
                    <option value="Aceite y Filtros">Aceite y Filtros</option>
                    <option value="Frenos">Frenos</option>
                    <option value="Neumáticos">Neumáticos</option>
                    <option value="Motor">Motor</option>
                    <option value="Revisión Anual">Revisión Anual</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="maint-date">Fecha *</label>
                  <input
                    type="date"
                    id="maint-date"
                    className="form-control"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Checklist Template Selector & Builder */}
              <div className="glass-card" style={{ padding: '16px', marginBottom: '20px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-glass)' }}>
                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label style={{ fontWeight: 600 }}>📋 Checklist de Verificación</label>
                  <select
                    className="form-control"
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) {
                        const t = CHECKLIST_TEMPLATES.find(temp => temp.name === val);
                        if (t) {
                          setChecklist(t.items);
                          setCategory(t.category);
                        }
                      }
                      e.target.value = ""; // reset dropdown
                    }}
                    defaultValue=""
                    style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                  >
                    <option value="" disabled>-- Cargar plantilla rápida --</option>
                    {CHECKLIST_TEMPLATES.map((t, idx) => (
                      <option key={idx} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                </div>

                {checklist.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                    {checklist.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.03)' }}>
                        <span style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>✓ {item}</span>
                        <button
                          type="button"
                          style={{ padding: '2px', background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                          onClick={() => setChecklist(checklist.filter((_, i) => i !== idx))}
                          title="Eliminar punto"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Añadir punto personalizado..."
                    value={newChecklistItem}
                    onChange={(e) => setNewChecklistItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newChecklistItem.trim()) {
                          setChecklist([...checklist, newChecklistItem.trim()]);
                          setNewChecklistItem('');
                        }
                      }
                    }}
                    style={{ flex: 1, padding: '8px 12px', fontSize: '0.9rem' }}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      if (newChecklistItem.trim()) {
                        setChecklist([...checklist, newChecklistItem.trim()]);
                        setNewChecklistItem('');
                      }
                    }}
                    style={{ padding: '8px 16px', fontSize: '0.9rem' }}
                  >
                    + Añadir
                  </button>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="maint-mileage">Kilómetros al realizar la revisión *</label>
                  <input
                    type="number"
                    id="maint-mileage"
                    className="form-control"
                    value={mileage}
                    onChange={(e) => setMileage(Number(e.target.value))}
                    min={0}
                    required
                  />
                  {car && mileage < car.mileage && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--warning)', fontSize: '0.78rem', marginTop: '4px' }}>
                      <AlertTriangle size={12} />
                      <span>El kilometraje introducido es menor que el kilometraje actual ({car.mileage.toLocaleString()} km).</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Parts Section */}
              <div className="parts-builder">
                <div className="parts-builder-header">
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.95rem' }}>
                    <Wrench size={16} /> Piezas y Recambios Utilizados
                  </h4>
                  <button type="button" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={handleAddPartRow}>
                    + Añadir Pieza
                  </button>
                </div>

                {parts.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '10px 0' }}>
                    No se han añadido piezas. Pulsa "+ Añadir Pieza" si utilizaste repuestos.
                  </p>
                ) : (
                  <div>
                    {parts.map((part, index) => {
                      const selectedInvPart = inventoryParts.find(ip => ip.id === part.inventoryPartId);
                      const isOutOfStock = selectedInvPart && selectedInvPart.stock < part.quantity;

                      return (
                        <div key={index} className="part-builder-card animate-fade-in">
                          <div className="part-builder-card-header">
                            <span className="part-builder-card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>Pieza #{index + 1}</span>
                              <span style={{ 
                                fontSize: '0.75rem', 
                                padding: '2px 6px', 
                                borderRadius: '4px',
                                background: part.inventoryPartId ? 'rgba(138, 43, 226, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                                color: part.inventoryPartId ? 'hsl(263, 90%, 75%)' : 'var(--text-secondary)'
                              }}>
                                {part.inventoryPartId ? '🔗 Vinculada al Inventario' : '✍️ Introducción Manual'}
                              </span>
                            </span>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '4px 8px', color: 'var(--danger)', background: 'transparent', borderColor: 'transparent' }}
                              onClick={() => handleRemovePartRow(index)}
                              title="Quitar pieza"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>

                          <div className="form-group" style={{ marginBottom: '8px' }}>
                            <label>Vincular con pieza del inventario (Opcional)</label>
                            <select
                              className="form-control"
                              value={part.inventoryPartId || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '') {
                                  // Switch to manual mode, reset ID but keep text values
                                  const newParts = [...parts];
                                  newParts[index] = {
                                    ...newParts[index],
                                    inventoryPartId: undefined
                                  };
                                  setParts(newParts);
                                } else {
                                  const selectedId = Number(val);
                                  const invPart = inventoryParts.find(p => p.id === selectedId);
                                  if (invPart) {
                                    // Auto-populate from selected inventory part
                                    const newParts = [...parts];
                                    newParts[index] = {
                                      partName: invPart.name,
                                      brand: invPart.brand || '',
                                      partNumber: invPart.part_number || '',
                                      quantity: 1,
                                      price: Number(invPart.price) || 0,
                                      inventoryPartId: invPart.id,
                                    };
                                    setParts(newParts);

                                    // Recalculate cost
                                    const partsCostSum = newParts.reduce((sum, p) => {
                                      const priceVal = Number(p.price) || 0;
                                      const qtyVal = Number(p.quantity) || 1;
                                      return sum + (priceVal * qtyVal);
                                    }, 0);
                                    setCost(Number(partsCostSum.toFixed(2)));
                                  }
                                }
                              }}
                              style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                            >
                              <option value="">-- Introducir manualmente (Sin vincular) --</option>
                              {inventoryParts.map((ip) => (
                                <option key={ip.id} value={ip.id} disabled={ip.stock <= 0}>
                                  📦 {ip.name} {ip.brand ? `(${ip.brand})` : ''} - Stock: {ip.stock} - {Number(ip.price).toFixed(2)}€
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="form-row">
                            <div className="form-group" style={{ marginBottom: '0' }}>
                              <label>Nombre de la pieza *</label>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Filtro de Aceite, etc."
                                value={part.partName}
                                onChange={(e) => handlePartChange(index, 'partName', e.target.value)}
                                required
                                disabled={!!part.inventoryPartId}
                                style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: '0' }}>
                              <label>Marca</label>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Bosch, etc."
                                value={part.brand}
                                onChange={(e) => handlePartChange(index, 'brand', e.target.value)}
                                disabled={!!part.inventoryPartId}
                                style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                              />
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', alignItems: 'end' }}>
                            <div className="form-group" style={{ marginBottom: '0' }}>
                              <label>Nº Referencia</label>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="F-026-407-067"
                                value={part.partNumber}
                                onChange={(e) => handlePartChange(index, 'partNumber', e.target.value)}
                                disabled={!!part.inventoryPartId}
                                style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: '0' }}>
                              <label>Cantidad</label>
                              <input
                                type="number"
                                className="form-control"
                                value={part.quantity}
                                onChange={(e) => handlePartChange(index, 'quantity', Number(e.target.value))}
                                min={1}
                                style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: '0' }}>
                              <label>Precio Unitario (€)</label>
                              <input
                                type="number"
                                step="0.01"
                                className="form-control"
                                placeholder="0.00"
                                value={part.price || ''}
                                onChange={(e) => handlePartChange(index, 'price', Number(e.target.value))}
                                min={0}
                                disabled={!!part.inventoryPartId}
                                style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                              />
                            </div>
                          </div>

                          {selectedInvPart && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '8px' }}>
                              <span className={`stock-badge ${selectedInvPart.stock > 0 ? 'in-stock' : 'out-of-stock'}`}>
                                Stock en inventario: {selectedInvPart.stock}
                              </span>
                              {isOutOfStock && (
                                <span className="stock-warning">
                                  <AlertTriangle size={14} /> La cantidad supera el stock ({selectedInvPart.stock})
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginTop: '16px' }}>
                <label htmlFor="maint-cost">Costo Total de la Operación (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  id="maint-cost"
                  className="form-control"
                  placeholder="0.00"
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Se autocalcula sumando el coste de las piezas añadidas, pero puedes editarlo manualmente si incluye mano de obra.
                </span>
              </div>

              {/* Document upload field */}
              <div className="form-group" style={{ marginTop: '16px' }}>
                <label>Factura o Recibo (Opcional)</label>
                {documentPath ? (
                  <div className="uploaded-file-badge">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      📄 {uploadedFileName || 'Factura adjunta'}
                    </span>
                    <button 
                      type="button" 
                      className="btn-secondary" 
                      style={{ padding: '4px 8px', color: 'var(--danger)', background: 'transparent', borderColor: 'transparent', width: 'auto' }}
                      onClick={() => { setDocumentPath(''); setUploadedFileName(''); }}
                    >
                      Quitar
                    </button>
                  </div>
                ) : (
                  <div 
                    className="file-upload-container"
                    onClick={() => document.getElementById('maint-file-input')?.click()}
                  >
                    {uploadingFile ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Loader2 className="animate-spin" size={16} /> Subiendo archivo...
                      </span>
                    ) : (
                      <span>📁 Seleccionar factura o foto...</span>
                    )}
                    <input 
                      type="file" 
                      id="maint-file-input" 
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingFile(true);
                        const formData = new FormData();
                        formData.append('file', file);
                        try {
                          const res = await apiFetch('/api/upload', {
                            method: 'POST',
                            body: formData,
                          });
                          setDocumentPath(res.filePath);
                          setUploadedFileName(file.name);
                        } catch (err: any) {
                          alert('Error al subir archivo: ' + err.message);
                        } finally {
                          setUploadingFile(false);
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              {!editingMaintId && (
                <div className="glass-card" style={{ padding: '16px', marginTop: '16px', background: 'rgba(138, 43, 226, 0.04)', border: '1px solid rgba(138, 43, 226, 0.2)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, marginBottom: scheduleNextFromMaint ? '14px' : 0 }}>
                    <input
                      type="checkbox"
                      checked={scheduleNextFromMaint}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setScheduleNextFromMaint(checked);
                        if (checked && !maintNextMileage && !maintNextDate) {
                          setMaintNextMileage(String((Number(mileage) || car.mileage) + 15000));
                        }
                      }}
                    />
                    <span>🔔 Programar próxima revisión para este mantenimiento</span>
                  </label>

                  {scheduleNextFromMaint && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div className="form-row">
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label htmlFor="maint-next-date">Fecha específica (Opcional)</label>
                          <input
                            type="date"
                            id="maint-next-date"
                            className="form-control"
                            value={maintNextDate}
                            onChange={(e) => setMaintNextDate(e.target.value)}
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label htmlFor="maint-next-mileage">Kilometraje específico (Opcional)</label>
                          <input
                            type="number"
                            id="maint-next-mileage"
                            className="form-control"
                            placeholder="Ej. 150000"
                            value={maintNextMileage}
                            onChange={(e) => setMaintNextMileage(e.target.value)}
                            min={0}
                          />
                        </div>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                        <input
                          type="checkbox"
                          checked={maintNextIsPeriodic}
                          onChange={(e) => setMaintNextIsPeriodic(e.target.checked)}
                        />
                        <span>🔄 Repetir periódicamente a partir de esa fecha, kilometraje o ambas</span>
                      </label>

                      {maintNextIsPeriodic && (
                        <div className="form-row">
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="maint-next-interval-km">Repetir cada (km)</label>
                            <input
                              type="number"
                              id="maint-next-interval-km"
                              className="form-control"
                              placeholder="Ej. 15000"
                              value={maintNextIntervalKm}
                              onChange={(e) => setMaintNextIntervalKm(e.target.value)}
                              min={1}
                            />
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="maint-next-interval-months">Repetir cada (meses)</label>
                            <input
                              type="number"
                              id="maint-next-interval-months"
                              className="form-control"
                              placeholder="Ej. 12 (1 año)"
                              value={maintNextIntervalMonths}
                              onChange={(e) => setMaintNextIntervalMonths(e.target.value)}
                              min={1}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowMaintModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" disabled={submittingMaint}>
                  {submittingMaint ? 'Guardando...' : (editingMaintId ? 'Guardar Cambios' : 'Registrar Mantenimiento')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Alert (Scheduled Revision) Modal */}
      {showAlertModal && (
        <div className="modal-overlay" onClick={() => { setShowAlertModal(false); resetAlertModal(); }}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <h3>{editingAlertId ? 'Editar Revisión Programada' : 'Programar Revisión / Recordatorio'}</h3>
              <button className="modal-close" onClick={() => { setShowAlertModal(false); resetAlertModal(); }}>×</button>
            </div>

            {error && (
              <div className="glass-card" style={{ borderColor: 'var(--danger)', color: '#ff8a8a', padding: '12px', marginBottom: '16px', fontSize: '0.9rem' }}>
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleAddAlert}>
              <div style={{ marginBottom: '18px', padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                <label style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'block', marginBottom: '8px', fontWeight: 600 }}>
                  ⚡ Plantillas rápidas (haz clic para autocompletar):
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '5px 10px', borderRadius: '16px' }}
                    onClick={() => {
                      setAlertDesc('Cambio de aceite y filtro');
                      setAlertTargetMileage(String((car?.mileage || 0) + 10000));
                      setAlertTargetDate('');
                      setAlertIsPeriodic(true);
                      setAlertIntervalKm('10000');
                      setAlertIntervalMonths('');
                    }}
                  >
                    🛢️ Aceite (cada 10.000 km)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '5px 10px', borderRadius: '16px' }}
                    onClick={() => {
                      setAlertDesc('Cambio de aceite y revisión periódica');
                      const nextYear = new Date();
                      nextYear.setFullYear(nextYear.getFullYear() + 1);
                      setAlertTargetDate(nextYear.toISOString().split('T')[0]);
                      setAlertTargetMileage(String((car?.mileage || 0) + 15000));
                      setAlertIsPeriodic(true);
                      setAlertIntervalKm('15000');
                      setAlertIntervalMonths('12');
                    }}
                  >
                    🛢️ Aceite (15.000 km o 1 año)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '5px 10px', borderRadius: '16px' }}
                    onClick={() => {
                      setAlertDesc('Revisión general anual');
                      const nextYear = new Date();
                      nextYear.setFullYear(nextYear.getFullYear() + 1);
                      setAlertTargetDate(nextYear.toISOString().split('T')[0]);
                      setAlertTargetMileage('');
                      setAlertIsPeriodic(true);
                      setAlertIntervalKm('');
                      setAlertIntervalMonths('12');
                    }}
                  >
                    🔍 Revisión Anual
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '5px 10px', borderRadius: '16px' }}
                    onClick={() => {
                      setAlertDesc('Inspección Técnica de Vehículos (ITV)');
                      const nextYear = new Date();
                      nextYear.setFullYear(nextYear.getFullYear() + 1);
                      setAlertTargetDate(nextYear.toISOString().split('T')[0]);
                      setAlertTargetMileage('');
                      setAlertIsPeriodic(true);
                      setAlertIntervalKm('');
                      setAlertIntervalMonths('12');
                    }}
                  >
                    🛡️ ITV Oficial
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="alert-desc">Revisión en concreto / Descripción *</label>
                <input
                  type="text"
                  id="alert-desc"
                  className="form-control"
                  placeholder="Ej. Cambio de aceite, Correa de distribución, Pastillas de freno, ITV..."
                  value={alertDesc}
                  onChange={(e) => setAlertDesc(e.target.value)}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="alert-date">Fecha específica (Opcional)</label>
                  <input
                    type="date"
                    id="alert-date"
                    className="form-control"
                    value={alertTargetDate}
                    onChange={(e) => setAlertTargetDate(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    {[
                      { label: '+6 meses', months: 6 },
                      { label: '+1 año', months: 12 },
                      { label: '+2 años', months: 24 },
                    ].map((s) => (
                      <button
                        key={s.months}
                        type="button"
                        className="btn-secondary"
                        style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '12px' }}
                        onClick={() => {
                          const d = new Date();
                          d.setMonth(d.getMonth() + s.months);
                          setAlertTargetDate(d.toISOString().split('T')[0]);
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="alert-mileage">Kilometraje específico (Opcional)</label>
                  <input
                    type="number"
                    id="alert-mileage"
                    className="form-control"
                    placeholder={`Actual: ${car.mileage.toLocaleString()} km`}
                    value={alertTargetMileage}
                    onChange={(e) => setAlertTargetMileage(e.target.value)}
                    min={0}
                  />
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    {[10000, 15000, 30000].map((kmAdd) => (
                      <button
                        key={kmAdd}
                        type="button"
                        className="btn-secondary"
                        style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '12px' }}
                        onClick={() => setAlertTargetMileage(String((car?.mileage || 0) + kmAdd))}
                      >
                        +{(kmAdd / 1000).toFixed(0)}k km
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '-6px', marginBottom: '16px' }}>
                Puedes indicar una fecha específica, un kilometraje específico, o ambos (saltará el aviso con lo que ocurra primero).
              </span>

              {/* Periodic Revision Section */}
              <div
                className="glass-card"
                style={{
                  padding: '16px',
                  marginBottom: '16px',
                  background: alertIsPeriodic ? 'rgba(138, 43, 226, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                  border: `1px solid ${alertIsPeriodic ? 'rgba(138, 43, 226, 0.35)' : 'rgba(255, 255, 255, 0.08)'}`,
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 600, marginBottom: alertIsPeriodic ? '14px' : 0 }}>
                  <input
                    type="checkbox"
                    checked={alertIsPeriodic}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAlertIsPeriodic(checked);
                      if (checked && !alertIntervalKm && !alertIntervalMonths) {
                        if (alertTargetMileage) setAlertIntervalKm('15000');
                        if (alertTargetDate) setAlertIntervalMonths('12');
                        if (!alertTargetMileage && !alertTargetDate) setAlertIntervalKm('15000');
                      }
                    }}
                  />
                  <span>🔄 Hacer esta revisión periódica a partir de la fecha o kilometraje indicados (o ambas)</span>
                </label>

                {alertIsPeriodic && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div className="form-row">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label htmlFor="alert-interval-km">Repetir cada X kilómetros</label>
                        <input
                          type="number"
                          id="alert-interval-km"
                          className="form-control"
                          placeholder="Ej. 15000 (dejar vacío si solo es por fecha)"
                          value={alertIntervalKm}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAlertIntervalKm(val);
                            if (val && Number(val) > 0 && !alertTargetMileage && car) {
                              setAlertTargetMileage(String(car.mileage + Number(val)));
                            }
                          }}
                          min={1}
                        />
                        <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                          {[10000, 15000, 20000, 30000].map((kmVal) => (
                            <button
                              key={kmVal}
                              type="button"
                              className={`btn ${Number(alertIntervalKm) === kmVal ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '12px' }}
                              onClick={() => {
                                setAlertIntervalKm(String(kmVal));
                                if (!alertTargetMileage && car) {
                                  setAlertTargetMileage(String(car.mileage + kmVal));
                                }
                              }}
                            >
                              Cada {(kmVal / 1000).toFixed(0)}k km
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label htmlFor="alert-interval-months">Repetir cada X meses</label>
                        <input
                          type="number"
                          id="alert-interval-months"
                          className="form-control"
                          placeholder="Ej. 12 (dejar vacío si solo es por km)"
                          value={alertIntervalMonths}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAlertIntervalMonths(val);
                            if (val && Number(val) > 0 && !alertTargetDate) {
                              const d = new Date();
                              d.setMonth(d.getMonth() + Number(val));
                              setAlertTargetDate(d.toISOString().split('T')[0]);
                            }
                          }}
                          min={1}
                        />
                        <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                          {[
                            { label: '6 meses', val: 6 },
                            { label: '1 año (12m)', val: 12 },
                            { label: '2 años (24m)', val: 24 },
                          ].map((mOpt) => (
                            <button
                              key={mOpt.val}
                              type="button"
                              className={`btn ${Number(alertIntervalMonths) === mOpt.val ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '12px' }}
                              onClick={() => {
                                setAlertIntervalMonths(String(mOpt.val));
                                if (!alertTargetDate) {
                                  const d = new Date();
                                  d.setMonth(d.getMonth() + mOpt.val);
                                  setAlertTargetDate(d.toISOString().split('T')[0]);
                                }
                              }}
                            >
                              {mOpt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.2)', padding: '10px 12px', borderRadius: '8px' }}>
                      💡 Al marcar la revisión como completada, se programará automáticamente la siguiente a partir de
                      {alertIntervalKm && alertIntervalMonths
                        ? ` los kilómetros (+${Number(alertIntervalKm).toLocaleString()} km) y la fecha (+${alertIntervalMonths} meses) indicados.`
                        : alertIntervalKm
                        ? `l kilometraje indicado (+${Number(alertIntervalKm).toLocaleString()} km).`
                        : alertIntervalMonths
                        ? ` la fecha indicada (+${alertIntervalMonths} meses).`
                        : 'l intervalo que indiques.'}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => { setShowAlertModal(false); resetAlertModal(); }}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" disabled={submittingAlert}>
                  {submittingAlert ? 'Guardando...' : (editingAlertId ? 'Guardar Cambios' : 'Programar Revisión')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Fuel Log Modal */}
      {showFuelModal && (
        <div className="modal-overlay" onClick={() => { setShowFuelModal(false); setEditingFuelId(null); }}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingFuelId ? 'Editar Repostaje' : 'Registrar Repostaje'}</h3>
              <button className="modal-close" onClick={() => { setShowFuelModal(false); setEditingFuelId(null); }}>×</button>
            </div>

            {error && (
              <div className="glass-card" style={{ borderColor: 'var(--danger)', color: '#ff8a8a', padding: '12px', marginBottom: '16px', fontSize: '0.9rem' }}>
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleAddFuelLog}>
              <div className="form-group">
                <label htmlFor="fuel-date">Fecha *</label>
                <input
                  type="date"
                  id="fuel-date"
                  className="form-control"
                  value={fuelDate}
                  onChange={(e) => setFuelDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="fuel-mileage">Kilometraje (km) *</label>
                <input
                  type="number"
                  id="fuel-mileage"
                  className="form-control"
                  value={fuelMileage}
                  onChange={(e) => setFuelMileage(Number(e.target.value))}
                  min={0}
                  required
                />
                {car && !editingFuelId && fuelMileage < car.mileage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--warning)', fontSize: '0.78rem', marginTop: '4px' }}>
                    <AlertTriangle size={12} />
                    <span>El kilometraje introducido es menor que el kilometraje actual ({car.mileage.toLocaleString()} km).</span>
                  </div>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="fuel-liters">Litros Repostados (L) *</label>
                  <input
                    type="number"
                    step="0.01"
                    id="fuel-liters"
                    className="form-control"
                    placeholder="0.00"
                    value={fuelLiters}
                    onChange={(e) => handleFuelLitersChange(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="fuel-price">Precio por Litro (€/L) *</label>
                  <input
                    type="number"
                    step="0.001"
                    id="fuel-price"
                    className="form-control"
                    placeholder="0.000"
                    value={fuelPricePerLiter}
                    onChange={(e) => handleFuelPriceChange(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="fuel-total">Coste Total (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  id="fuel-total"
                  className="form-control"
                  placeholder="0.00"
                  value={fuelTotalCost}
                  onChange={(e) => setFuelTotalCost(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Se calcula automáticamente (Litros × Precio), pero puedes corregirlo si no coincide exactamente con el recibo.
                </span>
              </div>

              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={fuelIsFull}
                    onChange={(e) => setFuelIsFull(e.target.checked)}
                  />
                  <span>¿Depósito Lleno? (Necesario para calcular consumo L/100km)</span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => { setShowFuelModal(false); setEditingFuelId(null); }}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" disabled={submittingFuel} style={{ background: 'var(--success)', boxShadow: '0 4px 15px var(--success-glow)' }}>
                  {submittingFuel ? 'Guardando...' : (editingFuelId ? 'Guardar Cambios' : 'Registrar Repostaje')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Car Modal */}
      {showEditCarModal && (
        <div className="modal-overlay" onClick={() => setShowEditCarModal(false)}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Editar Vehículo</h3>
              <button className="modal-close" onClick={() => setShowEditCarModal(false)}>×</button>
            </div>

            <form onSubmit={handleSaveCar}>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="edit-brand">Marca *</label>
                  <input
                    type="text"
                    id="edit-brand"
                    className="form-control"
                    placeholder="Ej. Ford, Toyota, BMW"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-model">Modelo *</label>
                  <input
                    type="text"
                    id="edit-model"
                    className="form-control"
                    placeholder="Ej. Focus, Corolla, M3"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="edit-year">Año *</label>
                  <input
                    type="number"
                    id="edit-year"
                    className="form-control"
                    value={editYear}
                    onChange={(e) => setEditYear(Number(e.target.value))}
                    min={1900}
                    max={new Date().getFullYear() + 1}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-licensePlate">Matrícula *</label>
                  <input
                    type="text"
                    id="edit-licensePlate"
                    className="form-control"
                    placeholder="Ej. 1234ABC"
                    value={editLicensePlate}
                    onChange={(e) => setEditLicensePlate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="edit-color">Color</label>
                  <input
                    type="text"
                    id="edit-color"
                    className="form-control"
                    placeholder="Ej. Rojo, Gris Metalizado"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-mileage">Kilómetros Actuales</label>
                  <input
                    type="number"
                    id="edit-mileage"
                    className="form-control"
                    value={editMileage}
                    onChange={(e) => setEditMileage(Number(e.target.value))}
                    min={0}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="edit-vin">Número de Bastidor (VIN)</label>
                  <input
                    type="text"
                    id="edit-vin"
                    className="form-control"
                    placeholder="Ej. WBA..."
                    value={editVin}
                    onChange={(e) => setEditVin(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-engineCode">Código de Motor</label>
                  <input
                    type="text"
                    id="edit-engineCode"
                    className="form-control"
                    placeholder="Ej. 1.9 TDI ASZ / B58"
                    value={editEngineCode}
                    onChange={(e) => setEditEngineCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="edit-tireSize">Medida de Neumáticos</label>
                  <input
                    type="text"
                    id="edit-tireSize"
                    className="form-control"
                    placeholder="Ej. 225/45 R17"
                    value={editTireSize}
                    onChange={(e) => setEditTireSize(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-oilType">Tipo de Aceite Recomendado</label>
                  <input
                    type="text"
                    id="edit-oilType"
                    className="form-control"
                    placeholder="Ej. 5W-30 LL-04"
                    value={editOilType}
                    onChange={(e) => setEditOilType(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowEditCarModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn-primary" disabled={savingCar}>
                  {savingCar ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDocUrl && (
        <div className="modal-overlay" onClick={() => setPreviewDocUrl(null)}>
          <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '800px', width: '90%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header" style={{ marginBottom: '16px' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={20} /> Vista Previa de Factura / Recibo
              </h3>
              <button className="modal-close" onClick={() => setPreviewDocUrl(null)}>×</button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-sm)', padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '350px' }}>
              {previewDocUrl.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={previewDocUrl}
                  width="100%"
                  height="500px"
                  style={{ border: 'none', borderRadius: '4px', background: '#fff' }}
                  title="Visor de Factura"
                />
              ) : /\.(jpg|jpeg|png|gif|webp)$/i.test(previewDocUrl.toLowerCase()) ? (
                <img
                  src={previewDocUrl}
                  style={{ maxWidth: '100%', maxHeight: '500px', objectFit: 'contain', borderRadius: '4px' }}
                  alt="Factura o Recibo"
                />
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)' }}>
                  <AlertTriangle size={48} style={{ color: 'var(--warning)', marginBottom: '16px', opacity: 0.8 }} />
                  <p>Este tipo de documento no se puede previsualizar directamente.</p>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                    Utiliza el botón inferior para abrirlo en una nueva pestaña o descargarlo.
                  </p>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '20px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px' }}>
              <a
                href={previewDocUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
                style={{ textDecoration: 'none' }}
              >
                Abrir en pestaña nueva ↗
              </a>
              <button className="btn-primary" onClick={() => setPreviewDocUrl(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};
