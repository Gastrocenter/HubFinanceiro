import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bot,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  LayoutDashboard,
  ScrollText,
  Stethoscope,
  Tags,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONES: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/assistente": Bot,
  "/receita": TrendingUp,
  "/medicos": Stethoscope,
  "/convenios": Building2,
  "/repasses": HandCoins,
  "/contas/pagar": ArrowUpFromLine,
  "/contas/receber": ArrowDownToLine,
  "/relatorios": FileText,
  "/dre": FileSpreadsheet,
  "/conferencia": ClipboardCheck,
  "/conciliacao": Landmark,
  "/cadastros": Users,
  "/cadastros/categorias": Tags,
  "/admin/auditoria": ScrollText,
};

/** Ícone da tela; um atalho com filtro (`/cadastros?tipo=…`) usa o da própria tela. */
export function iconeDe(href: string): LucideIcon | undefined {
  return ICONES[href.split("?")[0]];
}
