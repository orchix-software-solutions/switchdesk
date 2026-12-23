import {
  Bell, Bot, Camera, ChartColumn, CreditCard, FileDown, FlaskConical, Gift, Globe, Lock, Mail,
  MessageSquare, Palette, Rocket, Search, Settings, Shield, ShoppingCart, Sparkles, Star,
  ToggleRight, Truck, Users, Zap, type LucideIcon,
} from "lucide-react";
import type { FeatureIconName } from "./icon-names";

export const FEATURE_ICONS: Record<FeatureIconName, LucideIcon> = {
  toggle: ToggleRight, sparkles: Sparkles, rocket: Rocket, flask: FlaskConical, zap: Zap, bell: Bell,
  mail: Mail, card: CreditCard, export: FileDown, cart: ShoppingCart, users: Users, shield: Shield,
  lock: Lock, globe: Globe, chat: MessageSquare, search: Search, chart: ChartColumn, bot: Bot,
  palette: Palette, gift: Gift, star: Star, settings: Settings, camera: Camera, truck: Truck,
};

export const featureIcon = (name: string) => FEATURE_ICONS[name as FeatureIconName] ?? ToggleRight;
