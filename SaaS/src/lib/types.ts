export type ProfileRole =
  | 'platform_owner'
  | 'salon_owner'
  | 'general_manager'
  | 'branch_manager'
  | 'receptionist'
  | 'hair_stylist'
  | 'nail_technician'
  | 'makeup_artist'
  | 'inventory_manager'
  | 'accountant'
  | 'hr_manager';

export type ProfileStatus = 'active' | 'inactive' | 'suspended';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  tenant_id: string | null;
  tenant_name: string | null;
  role: ProfileRole;
  status: ProfileStatus;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended' | 'trial';
  plan_id: string | null;
  plan_name: string | null;
  owner_email: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
  timezone: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  logo_url: string | null;
  favicon_url: string | null;
  login_tagline: string | null;
  secondary_phone: string | null;
  telegram_url: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  hours_text: string | null;
  hours_text_am: string | null;
  hero_title: string | null;
  hero_title_am: string | null;
  hero_copy: string | null;
  hero_copy_am: string | null;
  work_title: string | null;
  work_title_am: string | null;
  work_copy: string | null;
  work_copy_am: string | null;
  gallery_title: string | null;
  gallery_title_am: string | null;
  gallery_copy: string | null;
  gallery_copy_am: string | null;
  studio_title: string | null;
  studio_title_am: string | null;
  studio_copy: string | null;
  studio_copy_am: string | null;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthPayload {
  access: string;
  refresh: string;
  user: Profile;
  tenant: Tenant | null;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  price_monthly: number;
  price_monthly_major: number;
  currency: string;
  max_branches: number;
  max_staff: number;
  max_storage_mb: number;
  max_services: number;
  enabled_modules: string[];
  is_active: boolean;
}

export interface Branch {
  id: string;
  tenant_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_main: boolean;
  working_hours: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
}

export interface StaffMember {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: ProfileRole;
  status: ProfileStatus;
  employee_code: string | null;
  position: string;
  branch_id: string | null;
  branch_name: string | null;
  salary_type: 'monthly' | 'daily' | 'hourly' | 'commission';
  salary_amount: number;
  commission_pct: number;
  commission_fixed: number;
  hire_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: ProfileRole;
  position: string;
  branch_id: string | null;
  token: string;
  is_valid: boolean;
  accepted_at: string | null;
  expires_at: string;
  created_at: string;
}

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled';

export type AppointmentSource = 'online' | 'reception' | 'walk_in' | 'phone' | 'telegram';

export interface Appointment {
  id: string;
  tenant_id: string;
  branch_id: string;
  branch_name: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  employee_id: string | null;
  employee_name: string | null;
  service_id: string | null;
  service_name: string | null;
  appointment_number: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  deposit: number;
  notes: string | null;
  created_at: string;
}

export type OrderType =
  | 'appointment'
  | 'walk_in'
  | 'pre_booked'
  | 'bridal'
  | 'wedding_package'
  | 'group'
  | 'event_makeup'
  | 'hair_makeup'
  | 'nails'
  | 'product_sale'
  | 'custom'
  | 'home_service';

export type OrderStatus =
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'closed'
  | 'cancelled'
  | 'on_hold'
  | 'refunded';

export type PaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'partially_refunded'
  | 'refunded';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_money' | 'card' | 'other';

export interface Payment {
  id: string;
  order_id: string;
  order_number: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  received_by_name: string | null;
  received_at: string;
  notes: string | null;
}

export interface OrderItem {
  id: string;
  item_kind: 'service' | 'product' | 'package';
  service_id: string | null;
  inventory_item_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  total_line: number;
  employee_id: string | null;
  employee_name: string | null;
  commission_rate: number;
}

export interface Order {
  id: string;
  tenant_id: string;
  branch_id: string;
  branch_name: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  order_number: string;
  order_type: OrderType;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_total: number;
  balance_due: number;
  notes: string | null;
  appointment_id: string | null;
  order_items: OrderItem[];
  payments: Payment[];
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  tenant_id: string;
  name: string;
  sort_order: number;
}

export interface Service {
  id: string;
  tenant_id: string;
  category_id: string | null;
  category_name: string | null;
  name: string;
  name_am: string | null;
  description: string | null;
  description_am: string | null;
  image_url: string | null;
  price: number;
  duration_minutes: number;
  prep_minutes: number;
  cleanup_minutes: number;
  required_skill: string | null;
  sort_order: number;
  show_on_website: boolean;
  is_bundle: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Customer {
  id: string;
  tenant_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  gender: string | null;
  notes: string | null;
  loyalty_points: number;
  preferred_services: string[];
  photo_consent: boolean;
  is_active: boolean;
  orders_count: number;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  branch_name: string | null;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  purchase_price: number;
  selling_price: number;
  stock_quantity: number;
  min_stock_level: number;
  expiry_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  inventory_item_id: string;
  inventory_item_name: string;
  inventory_item_unit: string;
  movement_type:
    | 'purchase'
    | 'sale'
    | 'adjustment'
    | 'transfer_in'
    | 'transfer_out'
    | 'damage'
    | 'service_consumption';
  quantity: number;
  reference: string | null;
  notes: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  branch_name: string | null;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  paid_to: string | null;
  created_at: string;
}

export interface Supplier {
  id: string;
  tenant_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export type PurchaseOrderStatus = 'draft' | 'submitted' | 'received' | 'cancelled';

export interface PurchaseOrderItem {
  id: string;
  inventory_item_id: string;
  inventory_item_name: string;
  inventory_item_unit: string;
  quantity: number;
  unit_cost: number;
  received_quantity: number;
  total_line: number;
}

export interface PurchaseOrder {
  id: string;
  supplier_id: string;
  supplier_name: string;
  branch_id: string | null;
  branch_name: string | null;
  po_number: string;
  status: PurchaseOrderStatus;
  total: number;
  expected_date: string | null;
  received_at: string | null;
  notes: string | null;
  purchase_order_items: PurchaseOrderItem[];
  created_at: string;
}

export type PayrollStatus = 'draft' | 'approved' | 'paid';

export interface PayrollEntry {
  id: string;
  period_id: string;
  employee_id: string;
  employee_name: string;
  position: string;
  salary_type: 'monthly' | 'daily' | 'hourly' | 'commission';
  units_worked: number;
  salary_amount: number;
  commission_amount: number;
  bonus_amount: number;
  deduction_amount: number;
  net_amount: number;
  notes: string | null;
}

export interface PayrollPeriod {
  id: string;
  period_start: string;
  period_end: string;
  status: PayrollStatus;
  total: number;
  paid_at: string | null;
  payroll_entries: PayrollEntry[];
  created_at: string;
}

export interface AppNotification {
  id: string;
  audience_role: string | null;
  title: string;
  body: string | null;
  kind: string;
  link_page: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  actor_name: string | null;
  tenant_name: string | null;
  created_at: string;
}

export interface Package {
  id: string;
  tenant_id: string;
  name: string;
  name_am: string | null;
  price: number;
  sessions_total: number;
  validity_days: number;
  description: string | null;
  description_am: string | null;
  best_for: string | null;
  best_for_am: string | null;
  items: string[];
  items_am: string[];
  photo_urls: string[];
  sort_order: number;
  show_on_website: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CustomerPackage {
  id: string;
  package_id: string;
  package_name: string;
  package_price: number;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  order_id: string | null;
  order_number: string | null;
  sessions_left: number;
  purchase_date: string;
  expiry_date: string | null;
  status: string;
  created_at: string;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = 'low' | 'normal' | 'high';

export interface SupportTicket {
  id: string;
  tenant_id: string | null;
  tenant_name: string | null;
  tenant_slug: string | null;
  subject: string;
  message: string;
  status: TicketStatus;
  priority: TicketPriority;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformTenantRow {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended' | 'trial';
  plan_id: string | null;
  plan_name: string | null;
  owner_email: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
  timezone: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  login_tagline: string | null;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  created_at: string;
  branch_count: number;
  staff_count: number;
}

export interface PlatformUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  tenant_id: string | null;
  tenant_name: string | null;
  created_at: string;
}

export interface PlatformBranchRow {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_main: boolean;
  is_active: boolean;
  tenant_id: string;
  tenant_name: string;
}

export interface PlatformStats {
  total_tenants: number;
  active_tenants: number;
  trial_tenants: number;
  suspended_tenants: number;
  total_staff: number;
  monthly_revenue: number;
}

export interface PlatformGrowthRow {
  month: string;
  new_tenants: number;
  cumulative_tenants: number;
}

export interface PlatformOverview {
  stats: PlatformStats;
  tenants: PlatformTenantRow[];
  plans: Plan[];
  growth: PlatformGrowthRow[];
  mrr_history: { month: string; mrr: number }[];
  users: PlatformUserRow[];
  branches: PlatformBranchRow[];
  activity: AuditLog[];
  tickets: SupportTicket[];
}

export const ROLE_LABELS: Record<ProfileRole, string> = {
  platform_owner: 'Platform Owner',
  salon_owner: 'Salon Owner',
  general_manager: 'General Manager',
  branch_manager: 'Branch Manager',
  receptionist: 'Receptionist',
  hair_stylist: 'Hair Stylist',
  nail_technician: 'Nail Technician',
  makeup_artist: 'Makeup Artist',
  inventory_manager: 'Inventory Manager',
  accountant: 'Accountant',
  hr_manager: 'HR Manager',
};

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  appointment: 'Appointment Order',
  walk_in: 'Walk-in',
  pre_booked: 'Pre-booked',
  bridal: 'Bridal Order',
  wedding_package: 'Wedding Package',
  group: 'Group Booking',
  event_makeup: 'Event Makeup',
  hair_makeup: 'Hair + Makeup',
  nails: 'Nail Service',
  product_sale: 'Product Sale',
  custom: 'Custom Order',
  home_service: 'Home Service',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Draft',
  pending: 'Pending',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
  cancelled: 'Cancelled',
  on_hold: 'On Hold',
  refunded: 'Refunded',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  partially_refunded: 'Partially Refunded',
  refunded: 'Refunded',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No Show',
  rescheduled: 'Rescheduled',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  mobile_money: 'Mobile Money',
  card: 'Card',
  other: 'Other',
};

export const PO_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  received: 'Received',
  cancelled: 'Cancelled',
};

export const PAYROLL_STATUS_LABELS: Record<PayrollStatus, string> = {
  draft: 'Draft',
  approved: 'Approved',
  paid: 'Paid',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  ETB: 'Br ',
  USD: '$',
  NGN: '₦',
  GBP: '£',
  EUR: '€',
  GHS: 'GH₵',
  KES: 'KSh ',
  ZAR: 'R ',
};

export type WebsiteMediaSection = 'work' | 'gallery' | 'before_after' | 'studio';

export interface WebsiteMedia {
  id: string;
  tenant_id: string;
  section: WebsiteMediaSection;
  title: string;
  title_am: string;
  subtitle: string;
  subtitle_am: string;
  category: string;
  category_label: string;
  category_label_am: string;
  service_name: string;
  media_type: 'video' | 'image';
  media_url: string;
  poster_url: string;
  secondary_url: string;
  meta: Record<string, unknown>;
  is_lead: boolean;
  is_tour: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export function formatMoney(amount: number, currency = 'ETB'): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return symbol + Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
}
