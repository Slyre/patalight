// la liste des planches animées chargées par le jeu (commun.ts, EFFETS_ANIMES), relue depuis la source
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../../jeu/src/scenes/commun.ts', import.meta.url), 'utf8');
const bloc = /EFFETS_ANIMES = \[([\s\S]*?)\] as const/.exec(source)![1]!;
export const EFFETS_ANIMES_DE_SPECIALES: string[] = [...bloc.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]!);
