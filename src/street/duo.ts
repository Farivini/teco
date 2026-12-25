import type { Picker } from './cards.ts';
import { namesOf, type Profile } from './profile.ts';
import { purseOf } from './purse.ts';
import { shooterOf } from './shooters.ts';

/** Dois no mesmo celular: cada um põe nick e escolhe, um depois do outro. Voltar no primeiro desiste (null). Pela internet, cada um terá só o seu `picker.ask`. */
export async function duo(picker: Picker, before: Profile[]): Promise<Profile[] | null> {
  const people = before.map(p => ({ ...p }));
  for (let p = 0; p < people.length;) {
    const other = p ? people[0].shooter : undefined;
    const got = await picker.ask({ seat: `Jogador ${p + 1}`, note: other ? `Passe o celular. O outro vai de ${shooterOf(other).name}.` : 'Seu nick e sua jogadeira', profile: people[p], purse: nick => purseOf(namesOf(people.map((q, i) => i === p ? { ...q, nick } : q).slice(0, p + 1))[p]), other, go: p === people.length - 1 ? 'Jogar' : 'Pronto' });
    people[p] = got.profile; if (got.back) { if (!p) return null; p--; } else p++;
  }
  return people;
}
