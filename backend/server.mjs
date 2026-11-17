// Entrada da API na Vercel. Importa o bundle ESM gerado pelo build (scripts/bundle-vercel.mjs).
// Fica fora de src/ e tem extensão .mjs para ser sempre carregado como ES module.
import './dist/vercel/server.mjs';
