export interface User { id: string; name: string; email: string; password: string; role: 'customer' | 'manager'; address: string; credit: number }
export interface Product { id: string; name: string; price: number }
export interface Order { id: string; userId: string; productId: string; quantity: number; total: number }
export interface Invoice { id: string; userId: string; orderId: string; address: string; total: number }

export let users: User[] = [];
export let products: Product[] = [];
export let orders: Order[] = [];
export let invoices: Invoice[] = [];
export const sessions = new Map<string, string>();

export function reset(): void {
  users = [
    { id: 'u1', name: 'Sara', email: 'sara@shop.test', password: 'sunflower-42', role: 'customer', address: '12 Palm Street', credit: 20 },
    { id: 'u2', name: 'Omar', email: 'omar@shop.test', password: 'blue-kettle-7', role: 'customer', address: '4 Harbour Road', credit: 0 },
    { id: 'u3', name: 'Nora', email: 'nora@shop.test', password: 'paper-lantern-9', role: 'manager', address: '1 Market Square', credit: 0 },
  ];
  products = [
    { id: 'p1', name: 'Desk lamp', price: 35 },
    { id: 'p2', name: 'Tea kettle', price: 28 },
    { id: 'p3', name: 'Wall clock', price: 42 },
  ];
  orders = [
    { id: 'o101', userId: 'u1', productId: 'p1', quantity: 2, total: 70 },
    { id: 'o102', userId: 'u2', productId: 'p2', quantity: 1, total: 28 },
    { id: 'o103', userId: 'u1', productId: 'p3', quantity: 1, total: 42 },
  ];
  invoices = [
    { id: 'i901', userId: 'u1', orderId: 'o101', address: '12 Palm Street', total: 70 },
    { id: 'i902', userId: 'u2', orderId: 'o102', address: '4 Harbour Road', total: 28 },
  ];
  sessions.clear();
}
