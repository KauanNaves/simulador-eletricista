// Baixa um texto como arquivo (planta e eletrica em .json). Devolve true se o navegador aceitou.
export function baixarJson(arquivo, texto) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    a.download = arquivo;
    document.body.append(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
    return true;
  } catch {
    return false;
  }
}
