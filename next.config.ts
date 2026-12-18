import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Painel e Indicadores viraram o Dashboard (issue 54): favorito e link antigo continuam abrindo, com o mês e a aba.
  async redirects() {
    return [
      { source: "/painel", destination: "/dashboard", permanent: false },
      { source: "/indicadores", destination: "/dashboard", permanent: false },
      // A fila do Omie virou a coluna Omie da tabela de contas (issue 51).
      { source: "/omie", destination: "/contas/pagar?aprovacao=aprovada", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
