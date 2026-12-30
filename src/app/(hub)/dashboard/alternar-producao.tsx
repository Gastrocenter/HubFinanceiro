import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Por unidade × por profissional na seção de produção. As duas tabelas vêm prontas do servidor; aqui só se escolhe qual
 * mostrar, sem nova consulta. Com uma tabela só (aba de uma unidade, ou perfil sem receita), não há escolha.
 */
export function AlternarProducao({ unidade, profissional }: { unidade: React.ReactNode | null; profissional: React.ReactNode | null }) {
  if (!unidade || !profissional) return <>{unidade ?? profissional}</>;
  return (
    <Tabs defaultValue="unidade" className="gap-3">
      <TabsList aria-label="Ver a produção">
        <TabsTrigger value="unidade">Por unidade</TabsTrigger>
        <TabsTrigger value="profissional">Por profissional</TabsTrigger>
      </TabsList>
      <TabsContent value="unidade">{unidade}</TabsContent>
      <TabsContent value="profissional">{profissional}</TabsContent>
    </Tabs>
  );
}
