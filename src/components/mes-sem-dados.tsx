import Link from "next/link";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { Vazio } from "@/components/vazio";

/** Mês do controle comum sem dados nesta tela: diz isso e leva ao último mês que tem (issue 12). */
export function MesSemDados({ titulo, descricao, ultimo, href, oQue }: {
  titulo: string;
  descricao: string;
  /** O último mês com dados, "AAAA-MM". */
  ultimo: string;
  /** O link da tela no último mês, mantendo o resto do endereço. */
  href: string;
  /** O que a tela mostra, para o link: "repasse", "receita". */
  oQue: string;
}) {
  return (
    <Vazio titulo={titulo} descricao={descricao}>
      <Link href={href} className="text-sm underline">
        Ver {rotuloDoMes(ultimo)}, o último mês com {oQue}
      </Link>
    </Vazio>
  );
}
