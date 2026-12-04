/**
 * La frase de emergencia se escribe a mano: cada cambio del campo puede añadir como mucho
 * un carácter. Pegar, elegir una sugerencia del teclado, escribir deslizando o autocompletar
 * insertan varios a la vez y se rechazan. Borrar siempre se permite.
 */
export function insertedText(prev: string, next: string): string {
  let start = 0;
  const max = Math.min(prev.length, next.length);
  while (start < max && prev[start] === next[start]) {
    start++;
  }
  let end = 0;
  while (
    end < max - start &&
    prev[prev.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end++;
  }
  return next.slice(start, next.length - end);
}

export function isHandTyped(prev: string, next: string): boolean {
  return [...insertedText(prev, next)].length <= 1;
}
