"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Status } from "@/components/status";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ligarCadastroDoOmie } from "../acoes";

/** Um cadastro de cliente ou fornecedor lido do Omie (issue 24). */
export type ClienteDoOmie = { codigo: string; nome: string; documento: string | null };

type Omie = { clientes: Record<string, ClienteDoOmie[]>; nomeDoApp: Record<string, string> };

// A lista de cadastros de cada app vai uma vez para a página, não uma por linha da tabela.
const ContextoDoOmie = createContext<Omie>({ clientes: {}, nomeDoApp: {} });

export function ProvedorDoOmie({ clientes, nomeDoApp, children }: Omie & { children: ReactNode }) {
  return <ContextoDoOmie.Provider value={{ clientes, nomeDoApp }}>{children}</ContextoDoOmie.Provider>;
}

function Ligar({ app, tipo, nome, atual }: { app: string; tipo: string; nome: string; atual: string | null }) {
  const { clientes, nomeDoApp } = useContext(ContextoDoOmie);
  const opcoes = clientes[app] ?? [];
  const [aberto, setAberto] = useState(false);
  const [escolhido, setEscolhido] = useState(atual ?? "");
  const [busca, setBusca] = useState("");
  const termo = busca.trim().toLowerCase();
  const visiveis = (termo === "" ? opcoes : opcoes.filter((o) => o.nome.toLowerCase().includes(termo) || (o.documento ?? "").includes(termo))).slice(0, 200);

  if (opcoes.length === 0 && atual === null) return null;
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) {
          setEscolhido(atual ?? "");
          setBusca("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 px-2 text-xs" aria-label={`Ligar ${nome} a um cadastro do Omie de ${nomeDoApp[app] ?? app}`}>
          {atual ? "Trocar" : "Ligar"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={ligarCadastroDoOmie} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Cadastro no Omie de {nomeDoApp[app] ?? app}</DialogTitle>
            <DialogDescription>
              {nome}. Ligado a um cadastro que já existe, as contas vão nele. Sem ligação, o envio cria o cadastro.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="app" value={app} />
          <input type="hidden" name="tipo" value={tipo} />
          <input type="hidden" name="nome" value={nome} />
          <input type="hidden" name="codigo" value={escolhido} />
          <Input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou CNPJ" aria-label="Buscar cadastro do Omie" />
          <RadioGroup value={escolhido} onValueChange={setEscolhido} aria-label="Cadastro do Omie" className="max-h-72 gap-2.5 overflow-y-auto">
            {visiveis.map((o) => (
              <div key={o.codigo} className="flex items-start gap-2">
                <RadioGroupItem value={o.codigo} id={`cli-${app}-${o.codigo}`} className="mt-0.5" />
                <Label htmlFor={`cli-${app}-${o.codigo}`} className="flex flex-col items-start gap-0.5 font-normal">
                  {o.nome}
                  {o.documento && <span className="font-mono text-xs text-muted-foreground">{o.documento}</span>}
                </Label>
              </div>
            ))}
            {visiveis.length === 0 && <p className="text-sm text-muted-foreground">Nenhum cadastro com esse texto.</p>}
            <div className="flex items-center gap-2">
              <RadioGroupItem value="" id={`cli-${app}-novo`} />
              <Label htmlFor={`cli-${app}-novo`} className="font-normal text-muted-foreground">
                Criar no envio
              </Label>
            </div>
          </RadioGroup>
          <p className="text-xs text-muted-foreground">Fica no log de auditoria com o seu usuário.</p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={escolhido === (atual ?? "")}>Salvar</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Onde o fornecedor ou convênio fica no Omie, em cada app em que tem conta (issue 25): ligado a um cadastro que já
 * existe ou criado no envio (issue 26).
 */
export function CadastroNoOmie({ tipo, nome, ligacoes }: { tipo: string; nome: string; ligacoes: { app: string; codigo: string | null }[] }) {
  const { clientes, nomeDoApp } = useContext(ContextoDoOmie);
  if (ligacoes.length === 0) return <span className="text-xs text-muted-foreground">Não vai ao Omie</span>;
  return (
    <div className="flex min-w-48 flex-col gap-1.5 text-xs">
      {ligacoes.map(({ app, codigo }) => {
        const ligado = codigo === null ? null : (clientes[app] ?? []).find((c) => c.codigo === codigo);
        return (
          <div key={app} className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground">{nomeDoApp[app] ?? app}:</span>
            {codigo === null ? (
              <span>Criado no envio</span>
            ) : ligado ? (
              <span className="font-medium">{ligado.nome}</span>
            ) : (
              <Status tom="erro" title="O cadastro foi excluído no Omie">
                Cadastro {codigo} não existe mais
              </Status>
            )}
            <Ligar app={app} tipo={tipo} nome={nome} atual={codigo} />
          </div>
        );
      })}
    </div>
  );
}
