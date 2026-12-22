export const REQUEST_STATUS = {
  PENDING_HOSPITAL: 'Pending Hospital Approval',
  HOSPITAL_ACCEPTED: 'Hospital Accepted',
  WAITING_AMBULANCE: 'Waiting for Ambulance Assignment',
  AMBULANCE_ASSIGNED: 'Ambulance Assigned',
  AMBULANCE_ACCEPTED: 'Ambulance Accepted',
  ON_THE_WAY: 'Ambulance On The Way',
  ARRIVED: 'Ambulance Arrived',
  PICKED_UP: 'Patient Picked Up',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

export const WORKFLOW_STEPS = [
  REQUEST_STATUS.PENDING_HOSPITAL,
  REQUEST_STATUS.HOSPITAL_ACCEPTED,
  REQUEST_STATUS.WAITING_AMBULANCE,
  REQUEST_STATUS.AMBULANCE_ASSIGNED,
  REQUEST_STATUS.AMBULANCE_ACCEPTED,
  REQUEST_STATUS.ON_THE_WAY,
  REQUEST_STATUS.ARRIVED,
  REQUEST_STATUS.PICKED_UP,
  REQUEST_STATUS.COMPLETED,
];

export const ACTIVE_STATUSES = [
  REQUEST_STATUS.PENDING_HOSPITAL,
  REQUEST_STATUS.HOSPITAL_ACCEPTED,
  REQUEST_STATUS.WAITING_AMBULANCE,
  REQUEST_STATUS.AMBULANCE_ASSIGNED,
  REQUEST_STATUS.AMBULANCE_ACCEPTED,
  REQUEST_STATUS.ON_THE_WAY,
  REQUEST_STATUS.ARRIVED,
  REQUEST_STATUS.PICKED_UP,
];

export const CANCELLABLE_STATUSES = [
  REQUEST_STATUS.PENDING_HOSPITAL,
  REQUEST_STATUS.HOSPITAL_ACCEPTED,
  REQUEST_STATUS.WAITING_AMBULANCE,
  REQUEST_STATUS.AMBULANCE_ASSIGNED,
];

export const TERMINAL_STATUSES = [
  REQUEST_STATUS.COMPLETED,
  REQUEST_STATUS.REJECTED,
  REQUEST_STATUS.CANCELLED,
];

export const ALLOWED_TRANSITIONS = {
  [REQUEST_STATUS.PENDING_HOSPITAL]: [
    REQUEST_STATUS.HOSPITAL_ACCEPTED,
    REQUEST_STATUS.REJECTED,
    REQUEST_STATUS.CANCELLED,
  ],
  [REQUEST_STATUS.HOSPITAL_ACCEPTED]: [
    REQUEST_STATUS.WAITING_AMBULANCE,
    REQUEST_STATUS.AMBULANCE_ASSIGNED,
    REQUEST_STATUS.CANCELLED,
  ],
  [REQUEST_STATUS.WAITING_AMBULANCE]: [
    REQUEST_STATUS.AMBULANCE_ASSIGNED,
    REQUEST_STATUS.CANCELLED,
  ],
  [REQUEST_STATUS.AMBULANCE_ASSIGNED]: [
    REQUEST_STATUS.AMBULANCE_ACCEPTED,
    REQUEST_STATUS.WAITING_AMBULANCE, // ambulance rejected
    REQUEST_STATUS.CANCELLED,
  ],
  [REQUEST_STATUS.AMBULANCE_ACCEPTED]: [
    REQUEST_STATUS.ON_THE_WAY,
    REQUEST_STATUS.COMPLETED,
  ],
  [REQUEST_STATUS.ON_THE_WAY]: [
    REQUEST_STATUS.ARRIVED,
    REQUEST_STATUS.COMPLETED,
  ],
  [REQUEST_STATUS.ARRIVED]: [
    REQUEST_STATUS.PICKED_UP,
    REQUEST_STATUS.COMPLETED,
  ],
  [REQUEST_STATUS.PICKED_UP]: [
    REQUEST_STATUS.COMPLETED,
  ],
  [REQUEST_STATUS.COMPLETED]: [],
  [REQUEST_STATUS.REJECTED]: [],
  [REQUEST_STATUS.CANCELLED]: [],
};

export const AMBULANCE_STATUS = {
  AVAILABLE: 'available',
  ASSIGNED: 'Assigned',
  ON_DUTY: 'On Duty',
  OFFLINE: 'Offline',
};

export const EQUIPMENT_OPTIONS = [
  { key: 'ventilators', label: 'Ventilators' },
  { key: 'oxygenCylinders', label: 'Oxygen Cylinders' },
  { key: 'icuBeds', label: 'ICU Beds' },
  { key: 'generalBeds', label: 'General Beds' },
];

export const FACILITY_OPTIONS = [
  'Emergency Trauma Care',
  'Cardiac Care',
  'Blood Bank',
  'CT Scan',
  'MRI',
  '24/7 Pharmacy',
  'NICU',
  'Dialysis',
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const EMERGENCY_TYPES = [
  'Heart Attack / Cardiac',
  'Road Accident / Trauma',
  'Respiratory Failure',
  'Stroke',
  'Severe Bleeding',
  'High Fever / Sepsis',
  'Pregnancy / Delivery',
  'Fracture / Injury',
  'Other Emergency',
];

export function normalizeLegacyStatus(rawStatus) {
  if (!rawStatus) return REQUEST_STATUS.PENDING_HOSPITAL;
  const s = String(rawStatus).trim();
  if (Object.values(REQUEST_STATUS).includes(s)) return s;
  const lower = s.toLowerCase();
  if (lower === 'pending') return REQUEST_STATUS.PENDING_HOSPITAL;
  if (lower === 'accepted') return REQUEST_STATUS.HOSPITAL_ACCEPTED;
  if (lower === 'rejected') return REQUEST_STATUS.REJECTED;
  if (lower === 'cancelled' || lower === 'canceled') return REQUEST_STATUS.CANCELLED;
  if (lower === 'in-progress' || lower === 'in progress') return REQUEST_STATUS.ON_THE_WAY;
  if (lower === 'completed' || lower === 'done') return REQUEST_STATUS.COMPLETED;
  return s;
}

export function isAmbulanceAvailable(ambulance) {
  if (!ambulance) return false;
  const status = String(ambulance.status || '').toLowerCase();
  return status === 'available' && !ambulance.activeRequestId;
}

export function getStatusBadgeClass(status) {
  const normalized = normalizeLegacyStatus(status);
  switch (normalized) {
    case REQUEST_STATUS.PENDING_HOSPITAL:
      return 'bg-orange-500 text-white';
    case REQUEST_STATUS.HOSPITAL_ACCEPTED:
    case REQUEST_STATUS.WAITING_AMBULANCE:
      return 'bg-blue-600 text-white';
    case REQUEST_STATUS.AMBULANCE_ASSIGNED:
      return 'bg-purple-600 text-white';
    case REQUEST_STATUS.AMBULANCE_ACCEPTED:
    case REQUEST_STATUS.ON_THE_WAY:
      return 'bg-indigo-600 text-white';
    case REQUEST_STATUS.ARRIVED:
    case REQUEST_STATUS.PICKED_UP:
      return 'bg-teal-600 text-white';
    case REQUEST_STATUS.COMPLETED:
      return 'bg-green-600 text-white';
    case REQUEST_STATUS.REJECTED:
    case REQUEST_STATUS.CANCELLED:
      return 'bg-red-600 text-white';
    default:
      return 'bg-gray-500 text-white';
  }
}

export function formatTimestamp(value) {
  if (!value) return '—';
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    return value.toDate().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function getStepIndex(status) {
  const normalized = normalizeLegacyStatus(status);
  const idx = WORKFLOW_STEPS.indexOf(normalized);
  return idx;
}
