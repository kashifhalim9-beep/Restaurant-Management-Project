import { MenuItem } from '../models';

const itemPhotos: Record<string, string> = {
  'item-1': '/assets/menu/paneer-tikka.jpg',
  'item-2': '/assets/menu/chicken-tikka.jpg',
  'item-3': '/assets/menu/veg-manchurian.jpg',
  'item-4': '/assets/menu/hara-bhara-kebab.jpg',
  'item-5': '/assets/menu/butter-chicken.jpg',
  'item-6': '/assets/menu/paneer-butter-masala.jpg',
  'item-7': '/assets/menu/dal-makhani.jpg',
  'item-8': '/assets/menu/chicken-biryani.jpg',
  'item-9': '/assets/menu/veg-biryani.jpg',
  'item-10': '/assets/menu/kadai-paneer.jpg',
  'item-11': '/assets/menu/roti.jpg',
  'item-12': '/assets/menu/butter-naan.jpg',
  'item-13': '/assets/menu/gulab-jamun.jpg',
  'item-14': '/assets/menu/rasmalai.jpg',
  'item-15': '/assets/menu/kheer.jpg',
  'item-16': '/assets/menu/gajar-halwa.jpg',
  'item-17': '/assets/menu/masala-chai.jpg',
  'item-18': '/assets/menu/mango-lassi.jpg',
  'item-19': '/assets/menu/sweet-lassi.jpg',
  'item-20': '/assets/menu/lime-soda.jpg',
  'item-21': '/assets/menu/cold-coffee.jpg',
};

const categoryPhotos: Record<string, string> = {
  starters: '/assets/menu/paneer-tikka.jpg',
  mains: '/assets/menu/chicken-biryani.jpg',
  desserts: '/assets/menu/gulab-jamun.jpg',
  drinks: '/assets/menu/masala-chai.jpg',
};

export function menuPhoto(item: MenuItem): string {
  return item.imageUrl?.trim() || itemPhotos[item.id] || categoryPhotos[item.categoryId] || '/assets/menu/paneer-tikka.jpg';
}
