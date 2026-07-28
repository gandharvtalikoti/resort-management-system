export interface Order {
  id: string;
  resort_id: string;
  room_names: string[];
  guest_name?: string;
  items: OrderItem[];
  status: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  total: number;
  created_at: string;
}

export interface OrderItem {
  menu_item_id: string;
  name: string;
  quantity: number;
  price: number;
  notes?: string;
}

export interface ServiceTicket {
  id: string;
  resort_id: string;
  room_names: string[];
  guest_name?: string;
  type: 'towels' | 'water' | 'cleaning' | 'buggy' | 'emergency' | 'bill_request' | 'ebill_request';
  status: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'normal' | 'high' | 'urgent';
  assignee?: string;
  notes?: string;
  created_at: string;
}

export interface WebSocketEvent {
  type: string;
  payload: any;
  resort_id: string;
  timestamp: string;
}

export type StaffRole = 'all' | 'reception' | 'kitchen' | 'housekeeping' | 'maintenance' | 'rooms' | 'amenities';
export type TaskStatus = 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

export interface TaskItem {
  id: string;
  type: 'order' | 'ticket';
  roomNames: string[];
  guestName?: string;
  status: TaskStatus;
  priority: string;
  assignee?: string;
  details: string;
  category: string;
  createdAt: string;
  raw: Order | ServiceTicket;
}
