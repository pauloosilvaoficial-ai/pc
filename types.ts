
export enum UserRole {
  ROOT = 'ROOT',
  EMPLOYEE = 'EMPLOYEE'
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  avatar?: string;
  password?: string;
}

export interface Activity {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  type: 'SALE' | 'LOGIN' | 'EDIT' | 'LOGOUT';
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  imageUrl?: string;
  minStockAlert: number;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  priceAtSale: number;
}

export interface Sale {
  id: string;
  date: string;
  items: SaleItem[];
  total: number;
  userId: string;
}

export type ViewState = 'DASHBOARD' | 'INVENTORY' | 'SALES' | 'USERS' | 'REPORTS';
