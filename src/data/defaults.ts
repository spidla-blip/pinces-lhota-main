import type { NewProduct } from './repository';

export const DEFAULT_EVENING_NAME = 'Pinčes u nás';
export const DEFAULT_TEMPLATE = 'PINCES LHOTA {datum} {jmeno}';

export const DEFAULT_PRODUCTS: NewProduct[] = [
  { name: 'Pivo 10°', price: 40, category: 'drink', active: true, beerGroup: 'Pivo 10°', beerServingMl: 500 },
  { name: 'Pivo 12°', price: 45, category: 'drink', active: true, beerGroup: 'Pivo 12°', beerServingMl: 500 },
  { name: 'Kofola', price: 30, category: 'drink', active: true },
  { name: 'Limonáda', price: 30, category: 'drink', active: true },
  { name: 'Rum', price: 50, category: 'drink', active: true },
  { name: 'Klobása', price: 60, category: 'food', active: true },
  { name: 'Utopenec', price: 50, category: 'food', active: true },
  { name: 'Chipsy', price: 35, category: 'food', active: true },
  { name: 'Startovné', price: 50, category: 'fee', active: true },
];
