export * from './schemas';
export {
  calculateAverageDailyMileage,
  formatRemainingDuration,
  evaluateAlertRemaining,
  getNextVehicleRevisionSummary,
} from './maintenanceSummary';
export type {
  MileageHistoryPoint,
  SchedulableAlertLike,
  AlertUrgencySeverity,
  AlertRemainingSummary,
} from './maintenanceSummary';

export type Role = 'user' | 'admin';

/** Access level of the current user over a car. */
export type CarAccess = 'owner' | 'editor' | 'viewer';

export interface Part {
  id: number;
  part_name: string;
  brand: string;
  part_number: string;
  quantity: number;
  price: number;
  inventory_part_id?: number | null;
}

export interface Maintenance {
  id: number;
  description: string;
  details?: string;
  mileage: number;
  cost: number;
  date: string;
  parts: Part[];
  category?: string;
  document_path?: string | null;
  checklist?: string[];
}

export interface CarData {
  id: number;
  user_id?: number | null;
  brand: string;
  model: string;
  year: number;
  license_plate: string;
  color: string;
  mileage: number;
  engine_code?: string | null;
  vin?: string | null;
  tire_size?: string | null;
  oil_type?: string | null;
  user?: {
    id: number;
    username: string;
    email: string;
  } | null;
  /** Present on GET /api/cars and GET /api/cars/:id */
  access?: CarAccess;
  /** Estimated daily km computed from maintenance & fuel log history */
  avg_daily_km?: number;
}

export interface CarShareUser {
  id: number;
  username: string;
  email: string;
  can_edit: boolean;
}

export interface Alert {
  id: number;
  description: string;
  target_date: string | null;
  target_mileage: number | null;
  is_periodic?: boolean;
  interval_km?: number | null;
  interval_months?: number | null;
  is_completed: boolean;
}

export interface InventoryPart {
  id: number;
  name: string;
  brand: string | null;
  part_number: string | null;
  price: number;
  stock: number;
  purchase_url?: string | null;
}

export interface AlertData {
  id: number;
  car_id: number;
  description: string;
  target_date: string | null;
  target_mileage: number | null;
  is_periodic?: boolean;
  interval_km?: number | null;
  interval_months?: number | null;
  is_completed: boolean;
  brand: string;
  model: string;
  license_plate: string;
  current_mileage: number;
}

export interface MaintenanceData {
  id: number;
  car_id: number;
  description: string;
  details?: string;
  mileage: number;
  cost: number;
  date: string;
  category: string;
  brand: string;
  model: string;
  license_plate: string;
}

export interface FuelLog {
  id: number;
  car_id: number;
  date: string;
  mileage: number;
  liters: number;
  price_per_liter: number;
  total_cost: number;
  is_full_tank: boolean;
  created_at?: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  role?: Role;
}

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: User;
}


