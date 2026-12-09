export type UserRole = 'admin' | 'manager' | 'waiter' | 'kitchen' | 'cashier' | 'customer';
export type AccountType = 'admin' | 'staff' | 'customer';
export type StaffRole = Exclude<UserRole, 'admin' | 'customer'>;

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountType?: AccountType;
  staffRole?: StaffRole;
  active: boolean;
}

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'billed';

export interface Table {
  id: string;
  name: string;
  capacity: number;
  status: TableStatus;
  section: string;
  orderId?: string;
  assignedTo?: string;
}

export type RestaurantTable = Table;

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  price: number;
  taxRate: number;
  available: boolean;
  allergens: string[];
  imageUrl?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  notes: string;
}

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';

export interface Order {
  id: string;
  tableId: string;
  tableName: string;
  items: OrderItem[];
  status: OrderStatus;
  subtotal: number;
  tax: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  gstType?: string;
  gstBreakdown?: GstBreakdown[];
  supplyStateCode?: string;
  serviceCharge: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  customerId?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  orderId: string;
  tableName: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  gstType?: string;
  gstBreakdown?: GstBreakdown[];
  supplyStateCode?: string;
  serviceCharge: number;
  total: number;
  status: 'unpaid' | 'partial' | 'paid' | 'void';
  createdAt: string;
  customerId?: string;
}

export interface GstBreakdown {
  rate: number;
  taxableValue: number;
  taxAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export type PaymentMethod = 'cash' | 'upi' | 'qr_code' | 'debit_card' | 'credit_card' | 'net_banking' | 'card';

export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  demo?: boolean;
}

export interface Reservation {
  id: string;
  guestName: string;
  phone: string;
  date: string;
  partySize: number;
  tableId?: string;
  tableName?: string;
  customerId?: string;
  status: 'confirmed' | 'seated' | 'cancelled';
  notes?: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}
