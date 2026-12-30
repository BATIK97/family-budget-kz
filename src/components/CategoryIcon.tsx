import {
  Award,
  Baby,
  Briefcase,
  Car,
  CreditCard,
  Gift,
  HeartPulse,
  Home,
  Package,
  Percent,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
} from 'lucide-react';
import { CategoryId } from '../types';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: CategoryId;
  className?: string;
}) {
  switch (category) {
    case 'groceries':
      return <ShoppingCart className={className} />;
    case 'cafe':
      return <Utensils className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'transport':
      return <Car className={className} />;
    case 'health':
      return <HeartPulse className={className} />;
    case 'kids':
      return <Baby className={className} />;
    case 'clothes':
      return <ShoppingBag className={className} />;
    case 'loans':
      return <CreditCard className={className} />;
    case 'telecom':
      return <Wifi className={className} />;
    case 'leisure':
      return <Sparkles className={className} />;
    case 'gifts':
      return <Gift className={className} />;
    case 'other_exp':
      return <Package className={className} />;
    case 'salary':
      return <Briefcase className={className} />;
    case 'bonus':
      return <Award className={className} />;
    case 'business':
      return <TrendingUp className={className} />;
    case 'cashback':
      return <Percent className={className} />;
    case 'gift_inc':
      return <Gift className={className} />;
    case 'other_inc':
      return <Wallet className={className} />;
    default:
      return <Package className={className} />;
  }
}
