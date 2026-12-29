import {
  Activity,
  ArrowLeftRight,
  BanknoteArrowDown,
  BanknoteArrowUp,
  ChartPie,
  ClipboardCheck,
  Contact,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  KeyRound,
  Link2,
  Plug,
  Settings,
  Shield,
  Sparkles,
  Stethoscope,
  Tags,
  Truck,
  UserCog,
  type LucideIcon,
} from "lucide-react";

/** Um ícone por tela, sem repetir: com o menu recolhido, é só ele que diz qual é a tela. */
const ICONES: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/assistente": Sparkles,
  "/contas/pagar": BanknoteArrowUp,
  "/contas/receber": BanknoteArrowDown,
  "/conciliacao": Link2,
  "/receita": Activity,
  "/medicos": Stethoscope,
  "/convenios": Shield,
  "/repasses": ArrowLeftRight,
  "/dre": FileText,
  "/relatorios": ChartPie,
  "/conferencia": ClipboardCheck,
  "/cadastros": Contact,
  "/cadastros/categorias": Tags,
  "/cadastros/fornecedores": Truck,
  "/cadastros/omie": Plug,
  "/cadastros/preparar-omie": FileSpreadsheet,
  "/configuracoes": Settings,
  "/conta": KeyRound,
  "/admin/usuarios": UserCog,
  "/admin/auditoria": History,
};

/** Ícone da tela; um atalho com filtro (`/cadastros?tipo=…`) usa o da própria tela. */
export function iconeDe(href: string): LucideIcon | undefined {
  return ICONES[href.split("?")[0]];
}
