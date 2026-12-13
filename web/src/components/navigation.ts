import { Bell, Bot, Building2, BookOpen, HelpCircle, LayoutDashboard, Package, Settings, ShoppingCart, Truck, Wrench, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/procurement', label: 'Procurement', icon: ShoppingCart },
  { to: '/parts', label: 'Spare Parts', icon: Package },
  { to: '/repairs', label: 'Repairs', icon: Wrench },
  { to: '/logistics', label: 'Logistics', icon: Truck },
  { to: '/suppliers', label: 'Suppliers', icon: Building2 },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/ai-experts', label: 'AI Experts', icon: Bot },
  { to: '/how-it-works', label: 'How it works', icon: HelpCircle },
  { to: '/resources', label: 'Resources', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function titleForPath(pathname: string): string {
  const match = NAV_ITEMS.filter((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return match?.label ?? 'Page not found';
}
