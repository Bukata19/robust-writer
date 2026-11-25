export function flashcardsToCsv(cards: { q: string; a: string }[]): string {
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return ['"question","answer"', ...cards.map(c => `${quote(c.q)},${quote(c.a)}`)].join('\r\n');
}

export function downloadFlashcards(cards: { q: string; a: string }[]) {
  const url = URL.createObjectURL(new Blob([flashcardsToCsv(cards)], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'robassister-flashcards.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}