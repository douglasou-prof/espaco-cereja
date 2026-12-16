export type UserRole = "admin" | "user";
export type BookingStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  is_approved: boolean;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
}

export interface Space {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
}

export interface Booking {
  id: string;
  user_id: string;
  requester_name: string;
  requester_phone: string;
  requester_email: string | null;
  department_id: string | null;
  event_type: string;
  estimated_audience: number;
  booking_date: string;
  start_time: string;
  end_time: string;
  starts_at: string;
  ends_at: string;
  spaces: string[];
  use_ping_pong: boolean;
  use_foosball: boolean;
  needs_keys: boolean;
  block_soccer_field: boolean;
  requester_notes: string | null;
  custom_label?: string | null;
  admin_decision_notes: string | null;
  cancel_reason?: string | null;
  admin_post_use_notes: string | null;
  status: BookingStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rules_accepted: boolean;
  admin_override: boolean;
  reminder_sent_at: string | null;
  rules_accepted_at: string | null;
  created_at: string;
  departments?: { name: string } | null;
  profiles?: { full_name: string; phone: string | null } | null;
}

export interface CalendarEntry {
  id: string | null;
  kind: "booking" | "block";
  spaces: string[];
  label: string;
  starts_at: string;
  ends_at: string;
  status: string;
  is_mine: boolean;
  event_type: string | null;
  department_name: string | null;
  requester_name: string | null;
  custom_label?: string | null;
}

export interface BlockedRule {
  id: string;
  label: string;
  weekday: number;
  start_time: string;
  duration: string;
  spaces: string[];
  active: boolean;
}

export interface AppSettings {
  id: number;
  church_name: string;
  church_address: string;
  venue_name: string;
  min_advance_days: number;
  admin_emails: string[];
  email_notifications: boolean;
  retention_years: number;
  banner_text: string | null;
  banner_active: boolean;
  banner_until: string | null;
  support_whatsapp: string | null;
  public_agenda_enabled: boolean;
}

export interface InspectionReport {
  id: string;
  booking_id: string;
  user_id: string;
  description: string;
  photo_urls: string[];
  created_at: string;
}

export interface BookingNote {
  id: string;
  booking_id: string;
  author_name: string | null;
  note: string;
  created_at: string;
}

export interface ManualBlock {
  id: string;
  label: string;
  date_from: string;
  date_to: string;
  time_from: string | null;
  time_to: string | null;
  spaces: string[];
  active: boolean;
  created_at: string;
}

export interface WaitlistEntry {
  id: string;
  user_id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  spaces: string[];
  note: string | null;
  status: "waiting" | "notified" | "done" | "cancelled";
  created_at: string;
  notified_at: string | null;
  profiles?: { full_name: string; phone: string | null } | null;
}

export type ExpenseCategory = "manutencao" | "limpeza" | "material" | "outros";

export interface Expense {
  id: string;
  expense_date: string;
  description: string;
  category: ExpenseCategory;
  amount_cents: number;
  requester_name: string | null;
  supplier: string | null;
  notes: string | null;
  created_at: string;
}

export interface LoanItem {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
}

export type LoanStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "out"
  | "return_pending"
  | "completed"
  | "return_rejected"
  | "cancelled";

export interface LoanLine {
  id: string;
  item_id: string | null;
  item_name: string;
  quantity: number;
}

export interface Loan {
  id: string;
  user_id: string;
  status: LoanStatus;
  pickup_date: string;
  return_date: string;
  notes: string | null;
  event_name: string | null;
  ministry: string | null;
  photo_paths: string[];
  term_accepted_at: string | null;
  picked_up_at: string | null;
  returned_at: string | null;
  return_condition: "ok" | "damaged" | null;
  damage_notes: string | null;
  admin_decision_notes: string | null;
  admin_return_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  loan_lines?: LoanLine[];
  profiles?: { full_name: string; phone: string | null; email: string | null } | null;
}
