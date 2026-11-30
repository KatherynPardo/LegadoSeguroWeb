// Tablas responsivas: en el celular cada fila de una .tabla se muestra como una tarjeta (ver styles.css).
// Para que cada dato lleve su nombre, se copia el título de su columna (<th>) en el atributo data-label
// de cada celda. Un MutationObserver lo repite cuando Angular dibuja filas nuevas, en cualquier pantalla.

function etiquetar(tabla: HTMLTableElement): void {
  const titulos = Array.from(tabla.querySelectorAll('thead th')).map(th => th.textContent?.trim() ?? '');
  if (!titulos.length) return;
  tabla.querySelectorAll('tbody tr').forEach(fila => {
    let columna = 0;
    for (const celda of Array.from((fila as HTMLTableRowElement).cells)) {
      const titulo = titulos[columna] ?? '';
      if (celda.getAttribute('data-label') !== titulo) celda.setAttribute('data-label', titulo);
      columna += celda.colSpan || 1;
    }
  });
}

export function activarTablasResponsivas(): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  let pendiente = false;
  const revisar = () => {
    pendiente = false;
    document.querySelectorAll<HTMLTableElement>('table.tabla').forEach(etiquetar);
  };
  // Cambiar atributos no dispara childList, así que no hay ciclo infinito
  new MutationObserver(() => {
    if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  revisar();
}
