export const scenarioDate = '2026-11-19';

const dateFormat = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export const dateLabel = (date: string) => dateFormat.format(new Date(date)).replace(/\./g, '');
export const currencyLabel = (amount: number) => euros.format(amount);

export type LotStatus = 'Disponible' | 'Caduca pronto' | 'En fabricación' | 'Programado';

export interface Lot {
  id: string;
  sku: string;
  name: string;
  category: string;
  symbol: 'salad' | 'milk' | 'bowl' | 'soup' | 'juice' | 'cheese' | 'pasta';
  start: string;
  ready: string;
  expiry: string;
  status: LotStatus;
  units: number;
  price: number;
  productionDays: number;
  shelfLifeDays: number;
}

export const lots: Lot[] = [
  { id: 'L-7842', sku: 'PR-002', name: 'Yogur natural', category: 'Lácteos', symbol: 'milk', start: '2026-11-16', ready: '2026-11-17', expiry: '2026-11-21', status: 'Caduca pronto', units: 240, price: 1.25, productionDays: 1, shelfLifeDays: 4 },
  { id: 'L-7819', sku: 'PR-006', name: 'Queso fresco', category: 'Lácteos', symbol: 'cheese', start: '2026-11-17', ready: '2026-11-18', expiry: '2026-11-22', status: 'Caduca pronto', units: 180, price: 2.6, productionDays: 1, shelfLifeDays: 4 },
  { id: 'L-7851', sku: 'PR-001', name: 'Ensalada mediterránea', category: 'Platos preparados', symbol: 'salad', start: '2026-11-18', ready: '2026-11-19', expiry: '2026-11-23', status: 'Disponible', units: 320, price: 3.45, productionDays: 1, shelfLifeDays: 4 },
  { id: 'L-7864', sku: 'PR-003', name: 'Hummus clásico', category: 'Untables', symbol: 'bowl', start: '2026-11-18', ready: '2026-11-20', expiry: '2026-11-26', status: 'En fabricación', units: 180, price: 2.35, productionDays: 2, shelfLifeDays: 6 },
  { id: 'L-7765', sku: 'PR-004', name: 'Crema de calabaza', category: 'Platos preparados', symbol: 'soup', start: '2026-11-16', ready: '2026-11-18', expiry: '2026-11-27', status: 'Disponible', units: 420, price: 2.85, productionDays: 2, shelfLifeDays: 9 },
  { id: 'L-7870', sku: 'PR-005', name: 'Gazpacho fresco', category: 'Platos preparados', symbol: 'juice', start: '2026-11-20', ready: '2026-11-21', expiry: '2026-11-28', status: 'Programado', units: 200, price: 2.95, productionDays: 1, shelfLifeDays: 7 },
  { id: 'L-7876', sku: 'PR-007', name: 'Pasta fresca', category: 'Refrigerados', symbol: 'pasta', start: '2026-11-19', ready: '2026-11-20', expiry: '2026-11-25', status: 'En fabricación', units: 240, price: 2.7, productionDays: 1, shelfLifeDays: 5 },
  { id: 'L-7881', sku: 'PR-008', name: 'Zumo de naranja', category: 'Bebidas', symbol: 'juice', start: '2026-11-21', ready: '2026-11-22', expiry: '2026-11-27', status: 'Programado', units: 300, price: 2.4, productionDays: 1, shelfLifeDays: 5 },
];

export type TruckId = 'CAM-01' | 'CAM-02' | 'CAM-03';
export type OrderStatus = 'En reparto' | 'Entregado' | 'Preparado' | 'En preparación' | 'Sin asignar';

interface OrderLine {
  lot: Lot;
  units: number;
}

export interface Order {
  id: string;
  customer: string;
  customerId: string;
  destination: string;
  placed: string;
  window: string;
  ready: string;
  expiry: string;
  status: OrderStatus;
  truck?: TruckId;
  lines: OrderLine[];
}

function line(lotId: string, units: number): OrderLine {
  const lot = lots.find(({ id }) => id === lotId);
  if (!lot) throw new Error(`Lote de demostración desconocido: ${lotId}`);
  return { lot, units };
}

export const orders: Order[] = [
  { id: 'P-10584', customer: 'Mercat del Gironès', customerId: 'CL-014', destination: 'Girona, España', placed: '2026-11-15', window: '19 nov · 09:00–09:30', ready: '2026-11-18', expiry: '2026-11-21', status: 'Entregado', truck: 'CAM-01', lines: [line('L-7842', 120), line('L-7819', 60)] },
  { id: 'P-10583', customer: 'Bio Mercat Empordà', customerId: 'CL-023', destination: 'Figueres, España', placed: '2026-11-15', window: '19 nov · 10:00–11:00', ready: '2026-11-18', expiry: '2026-11-27', status: 'En reparto', truck: 'CAM-01', lines: [line('L-7765', 144)] },
  { id: 'P-10582', customer: 'Comercial Garrotxa', customerId: 'CL-031', destination: 'Olot, España', placed: '2026-11-15', window: '19 nov · 11:30–12:30', ready: '2026-11-19', expiry: '2026-11-21', status: 'En reparto', truck: 'CAM-01', lines: [line('L-7842', 96), line('L-7851', 120)] },
  { id: 'P-10581', customer: 'Distribucions Litoral', customerId: 'CL-043', destination: 'Barcelona, España', placed: '2026-11-14', window: '19 nov · 08:30–09:15', ready: '2026-11-19', expiry: '2026-11-23', status: 'Entregado', truck: 'CAM-02', lines: [line('L-7851', 180)] },
  { id: 'P-10580', customer: 'Mercat del Francolí', customerId: 'CL-067', destination: 'Tarragona, España', placed: '2026-11-15', window: '19 nov · 10:30–11:15', ready: '2026-11-18', expiry: '2026-11-27', status: 'En reparto', truck: 'CAM-02', lines: [line('L-7765', 132)] },
  { id: 'P-10579', customer: 'Central Baix Camp', customerId: 'CL-075', destination: 'Reus, España', placed: '2026-11-16', window: '19 nov · 11:30–12:30', ready: '2026-11-18', expiry: '2026-11-22', status: 'En reparto', truck: 'CAM-02', lines: [line('L-7819', 84)] },
  { id: 'P-10578', customer: 'Mercat Alt Urgell', customerId: 'CL-087', destination: 'La Seu d’Urgell, España', placed: '2026-11-16', window: '20 nov · 10:30–11:30', ready: '2026-11-18', expiry: '2026-11-22', status: 'Preparado', truck: 'CAM-03', lines: [line('L-7819', 36), line('L-7765', 60)] },
  { id: 'P-10577', customer: 'Central del Valira', customerId: 'CL-096', destination: 'Andorra la Vella, Andorra', placed: '2026-11-17', window: '20 nov · 12:00–12:45', ready: '2026-11-20', expiry: '2026-11-26', status: 'En preparación', truck: 'CAM-03', lines: [line('L-7864', 90)] },
  { id: 'P-10576', customer: 'Mercado Atlântico', customerId: 'CL-112', destination: 'Oporto, Portugal', placed: '2026-11-18', window: 'Por programar', ready: '2026-11-22', expiry: '2026-11-27', status: 'Sin asignar', lines: [line('L-7881', 210), line('L-7765', 60)] },
];
