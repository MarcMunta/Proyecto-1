import { orders, type Order } from './demo';
import { trips, type Stop, type Trip } from './trips';

export interface Delivery {
  order: Order;
  trip: Trip;
  stop: Stop;
}

export const deliveries: Delivery[] = orders.flatMap((order) => {
  if (order.status === 'Entregado' || !order.truck) return [];
  const trip = trips.find(({ truck }) => truck === order.truck);
  const stop = trip?.stops.find(({ orderId }) => orderId === order.id);
  return trip && stop ? [{ order, trip, stop }] : [];
});

export const navigationLink = ({ id }: Order) => `#navegacion/${id}`;
