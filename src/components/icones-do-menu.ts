import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  LayoutDashboard,
  LineChart,
  ScrollText,
  Send,
  Stethoscope,
  Tags,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONES: Record<string, LucideIcon> = {
  "/painel": LayoutDashboard,
  "/receita": TrendingUp,
  "/medicos": Stethoscope,
  "/convenios": Building2,
  "/repasses": HandCoins,
  "/contas/pagar": ArrowUpFromLine,
  "/contas/receber": ArrowDownToLine,
  "/omie": Send,
  "/agenda": CalendarDays,
  "/fluxo": LineChart,
  "/contas-correntes": Landmark,
  "/relatorios": FileText,
  "/dre": FileSpreadsheet,
  "/conferencia": ClipboardCheck,
  "/cadastros": Users,
  "/cadastros/categorias": Tags,
  "/admin/auditoria": ScrollText,
};

/** Ícone da tela; um atalho com filtro (`/cadastros?tipo=…`) usa o da própria tela. */
export function iconeDe(href: string): LucideIcon | undefined {
  return ICONES[href.split("?")[0]];
}
