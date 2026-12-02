import { FormularioDeLogin } from "./formulario";
import "./login.css";
import "./formulario.css";

export default function Login() {
  return (
    <main className="login-pagina">
      <div className="login-conteudo">
        <div className="login-cartao">
          <div className="login-painelFormulario">
            <div className="login-marca">
              <span className="login-marcaSimbolo" aria-hidden>
                H
              </span>
              <span className="login-marcaTexto">Hub Financeiro</span>
            </div>
            <div className="login-titulo">
              <h1>Entrar</h1>
              <p>Gastrocenter. Acesso restrito.</p>
            </div>
            <FormularioDeLogin />
          </div>
          <div className="login-decorativo" aria-hidden>
            <span className="login-bloco login-blocoRosa" />
            <span className="login-bloco login-blocoAzul" />
            <span className="login-bloco login-blocoAmarelo" />
            <span className="login-bloco login-blocoOliva" />
          </div>
        </div>
      </div>
    </main>
  );
}
