// Comparing people's names, so one person can't end up on a bill twice.

/** "  ASHA  Sharma. " and "asha sharma" are the same name. */
export function nameKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sameName<P extends { name: string }>(people: P[], name: string): P | undefined {
  const key = nameKey(name);
  return key ? people.find((p) => nameKey(p.name) === key) : undefined;
}

/** "Asha" and "Asha Sharma" may be one person: worth asking, not worth refusing. */
export function similarName<P extends { name: string }>(people: P[], name: string): P | undefined {
  const a = nameKey(name).split(' ');
  return people.find((p) => {
    const b = nameKey(p.name).split(' ');
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    return short[0] !== '' && short.length < long.length && short.every((w, i) => w === long[i]);
  });
}

/** Tidy a typed name. Empty when it isn't usable: "You" means someone else on every phone. */
export function cleanName(name: unknown): string {
  if (typeof name !== 'string') return '';
  const tidy = name.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return ['', 'you', 'me'].includes(nameKey(tidy)) ? '' : tidy;
}
