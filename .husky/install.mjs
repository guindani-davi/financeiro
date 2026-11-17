// Instala os hooks só no ambiente de desenvolvimento.
// Na Vercel e no CI não há hooks a instalar (e o husky pode nem estar disponível).
if (process.env.CI || process.env.VERCEL) {
  process.exit(0);
}
try {
  const { default: husky } = await import('husky');
  const message = husky();
  if (message) console.log(message);
} catch {
  console.warn('husky não encontrado; hooks do Git não instalados.');
}
