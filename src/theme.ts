export const COLORS = {
  bg: '#0B0F17',
  surface: '#131A26',
  surfaceAlt: '#1A2333',
  surfaceElevated: '#1F2A3D',
  border: '#243047',
  borderLight: '#2F3F5C',
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  primary: '#3B82F6',
  primarySoft: 'rgba(59, 130, 246, 0.16)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  purple: '#A855F7',
  purpleSoft: 'rgba(168, 85, 247, 0.16)',
  cyan: '#06B6D4',
};

export const BUTTON_PALETTE = [
  '#22C55E',
  '#3B82F6',
  '#F59E0B',
  '#EF4444',
  '#A855F7',
  '#06B6D4',
  '#EC4899',
  '#10B981',
  '#F97316',
  '#6366F1',
];

export const BUTTON_ICONS = [
  'bulb',
  'flashlight',
  'flash',
  'power',
  'swap-horizontal',
  'lock-open',
  'lock-closed',
  'radio-button-on',
  'sunny',
  'moon',
  'pulse',
  'sparkles',
  'rocket',
  'flame',
  'hardware-chip',
  'construct',
] as const;

export const WEEKDAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

export const COMMAND_LABELS: Record<'unlock' | 'lock' | 'deadbolt', string> = {
  unlock: 'Unlock (Polarität A)',
  lock: 'Lock (Polarität B)',
  deadbolt: 'Deadbolt (Impuls)',
};
