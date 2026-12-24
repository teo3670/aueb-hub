import { getCollection, type CollectionEntry } from 'astro:content';
import { z } from 'astro/zod';
import { parse } from 'yaml';
import rolesFile from '../../roles.yml?raw';

const DAY = 86_400_000;
export const OPENING_DAYS = 30;
export const IDEA_DAYS = 90;

const all = {
  members: await getCollection('members'),
  projects: await getCollection('projects'),
  openings: await getCollection('openings'),
  ideas: await getCollection('ideas'),
  events: await getCollection('events'),
};

function must(ok: unknown, file: string, message: string): asserts ok {
  if (!ok) throw new Error(`${file}: ${message}`);
}

// Το Astro δεν σταματά το build σε σπασμένη αναφορά, οπότε το ελέγχουμε εδώ.
const has = (list: { id: string }[], id: string) => list.some((e) => e.id === id);
const mustMember = (id: string, file: string) =>
  must(has(all.members, id), file, `δεν υπάρχει μέλος «${id}». Χρειάζεται πρώτα το members/${id}.yml`);

for (const p of all.projects) for (const m of p.data.makers) mustMember(m.id, `projects/${p.id}`);
for (const e of all.events)
  for (const t of e.data.teams) for (const m of t.members) mustMember(m.id, `events/${e.id}`);
for (const { id, data } of all.openings) {
  const file = `openings/${id}`;
  mustMember(data.author.id, file);
  if (data.project) must(has(all.projects, data.project.id), file, `δεν υπάρχει project «${data.project.id}»`);
  if (data.event) must(has(all.events, data.event.id), file, `δεν υπάρχει event «${data.event.id}»`);
  must(data.posted.getTime() <= Date.now() + DAY, file, 'η ημερομηνία posted είναι στο μέλλον');
}

for (const { id, data } of all.ideas) {
  const file = `ideas/${id}`;
  mustMember(data.author.id, file);
  if (data.project) must(has(all.projects, data.project.id), file, `δεν υπάρχει project «${data.project.id}»`);
  must(data.posted.getTime() <= Date.now() + DAY, file, 'η ημερομηνία posted είναι στο μέλλον');
}

// Οι ρόλοι είναι σε δικό τους αρχείο και όχι στο προφίλ, ώστε να μην μπορεί να τους δηλώσει κανείς μόνος του.
const roles = z
  .strictObject({ founders: z.array(z.string()), moderators: z.array(z.string()) })
  .parse(parse(rolesFile));
for (const id of [...roles.founders, ...roles.moderators]) mustMember(id, 'roles.yml');
for (const id of roles.moderators) must(!roles.founders.includes(id), 'roles.yml', `το «${id}» έχει δύο ρόλους`);

export type Role = 'founder' | 'moderator' | 'member';
export const roleOf = (id: string): Role =>
  roles.founders.includes(id) ? 'founder' : roles.moderators.includes(id) ? 'moderator' : 'member';
export const ROLE_NAMES: Record<Role, string> = { founder: 'Ιδρυτικό μέλος', moderator: 'Moderator', member: 'Μέλος' };

function withoutExamples<T extends { data: { example: boolean } }>(list: T[]): T[] {
  const real = list.filter((e) => !e.data.example);
  return real.length ? real : list;
}

export const isPast = (e: CollectionEntry<'events'>) =>
  (e.data.endDate ?? e.data.date).getTime() + DAY <= Date.now();

export const daysUntil = (e: CollectionEntry<'events'>) => Math.ceil((e.data.date.getTime() - Date.now()) / DAY);

const remaining = (posted: Date, days: number) => Math.ceil((posted.getTime() + days * DAY - Date.now()) / DAY);
export const daysLeft = (o: CollectionEntry<'openings'>) => remaining(o.data.posted, OPENING_DAYS);
export const ideaDaysLeft = (i: CollectionEntry<'ideas'>) => remaining(i.data.posted, IDEA_DAYS);

export const members = withoutExamples(all.members).sort((a, b) => a.data.name.localeCompare(b.data.name, 'el'));
export const projects = withoutExamples(all.projects).sort(
  (a, b) => b.data.helpWanted.length - a.data.helpWanted.length || a.data.title.localeCompare(b.data.title, 'el'),
);
export const openings = withoutExamples(all.openings)
  .filter((o) => {
    if (o.data.example) return true;
    const event = all.events.find((e) => e.id === o.data.event?.id);
    return daysLeft(o) > 0 && !(event && isPast(event));
  })
  .sort((a, b) => b.data.posted.getTime() - a.data.posted.getTime());

export const ideas = withoutExamples(all.ideas)
  .filter((i) => i.data.example || (!i.data.project && ideaDaysLeft(i) > 0))
  .sort((a, b) => b.data.posted.getTime() - a.data.posted.getTime());

const events = withoutExamples(all.events).sort((a, b) => a.data.date.getTime() - b.data.date.getTime());
export const upcoming = events.filter((e) => !isPast(e));
export const past = events.filter(isPast).reverse();

export const memberName = (id: string) => all.members.find((m) => m.id === id)!.data.name;
export const projectTitle = (id: string) => all.projects.find((p) => p.id === id)!.data.title;
export const eventTitle = (id: string) => all.events.find((e) => e.id === id)!.data.title;

export const formatDate = (d: Date) =>
  d.toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Η n-οστή ώρα του πεδίου time («18:00–22:00») ως στιγμή, σε ώρα Αθήνας. */
function moment({ data: e }: CollectionEntry<'events'>, n: number) {
  const time = e.time?.match(/\d{1,2}:\d{2}/g)?.[n]?.padStart(5, '0');
  if (!time) return;
  const utc = new Date(`${e.date.toISOString().slice(0, 10)}T${time}:00Z`);
  const zone = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Athens', timeZoneName: 'longOffset' });
  const offset = zone.formatToParts(utc).find((p) => p.type === 'timeZoneName')!.value.replace('GMT', '');
  return utc.toISOString().replace('.000Z', offset);
}
export const startsAt = (e: CollectionEntry<'events'>) => moment(e, 0);
/** Χωρίς ώρα λήξης υπολογίζουμε δύο ώρες. Αν λήγει μετά τα μεσάνυχτα, είναι η επόμενη μέρα. */
export function endsAt(e: CollectionEntry<'events'>) {
  const start = startsAt(e);
  if (!start) return;
  const end = moment(e, 1);
  if (!end) return new Date(Date.parse(start) + 2 * 3_600_000).toISOString();
  return new Date(Date.parse(end) + (Date.parse(end) <= Date.parse(start) ? DAY : 0)).toISOString();
}
