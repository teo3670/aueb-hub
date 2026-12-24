import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { STAGES } from './lib/stages';

const YEARS = ['1ο έτος', '2ο έτος', '3ο έτος', '4ο έτος', '5ο έτος', '6ο έτος', 'Επί πτυχίω', 'Μεταπτυχιακό', 'Διδακτορικό', 'Απόφοιτος'] as const;

// Μόνο https: έτσι δεν περνάει σύνδεσμος τύπου javascript: μέσα από ένα PR.
const link = z.string().regex(/^https:\/\/\S+$/, 'Ο σύνδεσμος πρέπει να ξεκινά με https://');
const contact = z
  .string()
  .regex(/^(https:\/\/\S+|[^\s@:/?]+@[^\s@:/?]+\.[^\s@:/?]+)$/, 'Βάλε email ή σύνδεσμο που ξεκινά με https://');
const repo = z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'Γράψε το repo ως χρήστης/όνομα');

// Οι εγγραφές με example: true κρύβονται μόλις μπει η πρώτη πραγματική του ίδιου είδους.
const example = z.boolean().default(false);

const members = defineCollection({
  loader: glob({ pattern: '*.yml', base: './members' }),
  schema: z.strictObject({
    name: z.string().min(2).max(60),
    university: z.string().min(2).max(80),
    department: z.string().min(2).max(80),
    year: z.enum(YEARS),
    skills: z.array(z.string().max(30)).min(1).max(8),
    lookingFor: z.string().max(140).optional(),
    github: z.string().regex(/^[A-Za-z0-9-]+$/, 'Μόνο το username, όχι ολόκληρο link').optional(),
    linkedin: link.optional(),
    website: link.optional(),
    repos: z.array(repo).max(2).default([]),
    example,
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './projects' }),
  schema: z.strictObject({
    title: z.string().min(2).max(60),
    summary: z.string().min(20).max(180),
    status: z.enum([...STAGES, 'Ολοκληρωμένο']),
    origin: z.enum(['Εργασία μαθήματος', 'Πτυχιακή ή διπλωματική', 'Έρευνα', 'Hackathon', 'Προσωπικό project']).optional(),
    goal: z.enum(['Startup', 'Open source', 'Μάθηση']).optional(),
    makers: z.array(reference('members')).min(1),
    repo: repo.optional(),
    demo: link.optional(),
    tags: z.array(z.string().max(30)).min(1).max(6),
    helpWanted: z.array(z.string().max(120)).max(5).default([]),
    example,
  }),
});

const openings = defineCollection({
  loader: glob({ pattern: '*.yml', base: './openings' }),
  schema: z
    .strictObject({
      type: z.enum(['project', 'hackathon', 'available']),
      title: z.string().min(5).max(80),
      description: z.string().min(20).max(400),
      author: reference('members'),
      contact,
      posted: z.coerce.date(),
      hours: z.string().max(40).optional(),
      seats: z
        .array(z.strictObject({ role: z.string().max(24), taken: z.boolean().default(false) }))
        .max(6)
        .default([]),
      skills: z.array(z.string().max(24)).max(6).default([]),
      project: reference('projects').optional(),
      event: reference('events').optional(),
      example,
    })
    .refine((o) => (o.type === 'available' ? o.skills.length > 0 : o.seats.length > 0), {
      message: 'Χρειάζεται seats (project, hackathon) ή skills (available)',
    }),
});

const ideas = defineCollection({
  loader: glob({ pattern: '*.yml', base: './ideas' }),
  schema: z.strictObject({
    title: z.string().min(5).max(80),
    description: z.string().min(20).max(500),
    repo: repo.optional(), // χωρίς repo, η ιδέα ξεκινά από την αρχή
    ready: z.string().max(200).optional(),
    needs: z.array(z.string().max(50)).min(1).max(6),
    author: reference('members'),
    contact,
    posted: z.coerce.date(),
    project: reference('projects').optional(), // όταν γίνει project, φεύγει από τις ιδέες
    example,
  }),
});

const events = defineCollection({
  loader: glob({ pattern: '*.md', base: './events' }),
  schema: z.strictObject({
    title: z.string().min(3).max(80),
    kind: z.enum(['Hackathon', 'Coding session', 'Code review night', 'Meetup', 'Παρουσίαση']),
    date: z.coerce.date(),
    endDate: z.coerce.date().optional(),
    time: z.string().max(20).optional(),
    place: z.string().max(80),
    host: z.string().max(60).optional(), // όταν το διοργανώνει κάποιος άλλος
    url: link.optional(),
    teams: z
      .array(
        z.strictObject({
          name: z.string(),
          members: z.array(reference('members')).min(1),
          built: z.string().max(200),
          learned: z.string().max(300).optional(),
          url: link.optional(),
        }),
      )
      .default([]),
    example,
  }),
});

export const collections = { members, projects, openings, ideas, events };
