import { insertedText, isHandTyped } from '../src/handTyped';

test('una letra a la vez se acepta, también en medio', () => {
  expect(isHandTyped('', 'a')).toBe(true);
  expect(isHandTyped('abc', 'abcd')).toBe(true);
  expect(isHandTyped('ac', 'abc')).toBe(true);
  expect(isHandTyped('casa', 'casa ')).toBe(true);
  expect(isHandTyped('casa', 'cas')).toBe(true); // borrar
  expect(isHandTyped('casa perro', '')).toBe(true); // borrar todo
});

test('pegar, sugerencias o escritura deslizando se rechazan', () => {
  expect(isHandTyped('', 'abeja')).toBe(false);
  expect(isHandTyped('abeja ', 'abeja casa perro')).toBe(false);
  expect(isHandTyped('ca', 'casa ')).toBe(false); // sugerencia del teclado
  // Reemplazar una selección por texto pegado.
  expect(isHandTyped('abeja casa', 'abeja perro')).toBe(false);
  expect(insertedText('abeja casa', 'abeja perro')).toBe('perro');
});
