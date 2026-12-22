import { Allergen } from '../types';

export const API_URL = process.env.EXPO_PUBLIC_API_URL as string;

export const DEFAULT_ALLERGENS: Allergen[] = [
  { id: '1',  name: 'Peanuts',   enabled: true,  severity: 'fatal',       emoji: '🥜' },
  { id: '2',  name: 'Dairy',     enabled: true,  severity: 'intolerance', emoji: '🥛' },
  { id: '3',  name: 'Gluten',    enabled: true,  severity: 'mild',        emoji: '🌾' },
  { id: '4',  name: 'Eggs',      enabled: false, severity: 'intolerance', emoji: '🥚' },
  { id: '5',  name: 'Soy',       enabled: false, severity: 'mild',        emoji: '🫘' },
  { id: '6',  name: 'Tree Nuts', enabled: false, severity: 'fatal',       emoji: '🌰' },
  { id: '7',  name: 'Shellfish', enabled: false, severity: 'fatal',       emoji: '🦐' },
  { id: '8',  name: 'Fish',      enabled: false, severity: 'intolerance', emoji: '🐟' },
  { id: '9',  name: 'Sesame',    enabled: false, severity: 'mild',        emoji: '⚫' },
  { id: '10', name: 'Mustard',   enabled: false, severity: 'mild',        emoji: '🌼' },
  { id: '11', name: 'Celery',    enabled: false, severity: 'mild',        emoji: '🥬' },
  { id: '12', name: 'Lupin',     enabled: false, severity: 'mild',        emoji: '🌸' },
  { id: '13', name: 'Sulphites', enabled: false, severity: 'mild',        emoji: '🍷' },
  { id: '14', name: 'Molluscs',  enabled: false, severity: 'intolerance', emoji: '🦑' },
];

export const SEVERITY_CONFIG = {
  fatal:       { label: 'Fatal',       color: '#FDE8E6', textColor: '#9B1C14' },
  intolerance: { label: 'Intolerance', color: '#FFE7D1', textColor: '#8A3A00' },
  mild:        { label: 'Mild',        color: '#FFF4C2', textColor: '#665000' },
} as const;
