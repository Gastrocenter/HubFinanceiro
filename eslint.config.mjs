import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** O elemento nativo e a peça que entra no lugar (docs/padrao-de-telas.md). O campo escondido de formulário pode. */
const FEITO_A_MAO = [
  ["button", "", "Button (@/components/ui/button)"],
  ["select", "", "FiltroNoEndereco, CampoDeEscolha ou Select"],
  ["textarea", "", "Textarea (@/components/ui/textarea)"],
  ["table", "", "DataTable ou TabelaDeNumeros"],
  ["input", ":not(:has(JSXAttribute[name.name='type'][value.value='hidden'])):not(:has(JSXAttribute[name.name='hidden']))", "Input, Checkbox ou Switch (@/components/ui)"],
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Cópias do projeto (worktrees) de sessões do agente: não são código deste repositório.
    ".claude/**",
  ]),
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    ignores: [
      // As próprias peças do shadcn e do AI Elements são feitas dos elementos nativos.
      "src/components/ui/**",
      "src/components/ai-elements/**",
      // Fora das telas do Hub: o login tem desenho próprio, o extrato do médico é papel e o styleguide é a vitrine.
      "src/app/login/**",
      "src/app/extrato/page.tsx",
      "src/app/styleguide/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...FEITO_A_MAO.map(([nome, excecao, peca]) => ({
          selector: `JSXOpeningElement[name.name='${nome}']${excecao}`,
          message: `<${nome}> feito à mão: use ${peca}. Ver docs/padrao-de-telas.md.`,
        })),
      ],
    },
  },
]);

export default eslintConfig;
