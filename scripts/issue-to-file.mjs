// Μετατρέπει μια φόρμα (GitHub issue) σε αρχείο περιεχομένου.
// Το κείμενο του issue είναι μη έμπιστο: διαβάζεται από το περιβάλλον και γράφεται μόνο ως δεδομένα.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';

const { ISSUE_BODY = '', ISSUE_NUMBER = '', ISSUE_USER = '', GITHUB_OUTPUT } = process.env;
const user = ISSUE_USER.toLowerCase();
if (!/^[a-z0-9-]+$/.test(user) || !/^\d+$/.test(ISSUE_NUMBER)) throw new Error('Λείπουν στοιχεία του issue.');

const fields = new Map();
for (const part of ISSUE_BODY.replace(/\r/g, '').split(/^### /m).slice(1)) {
  const [label, ...rest] = part.split('\n');
  const value = rest.join('\n').trim();
  if (!fields.has(label.trim())) fields.set(label.trim(), value === '_No response_' ? '' : value);
}

const text = (label) => fields.get(label)?.replace(/\s+/g, ' ') || undefined;
const items = (label, separator) =>
  (fields.get(label) ?? '').split(separator).map((s) => s.replace(/^[-*]\s+/, '').trim()).filter(Boolean);
// Ο κόσμος γράφει «www.linkedin.com/in/...»: συμπληρώνουμε το https. Ό,τι δεν μοιάζει με διεύθυνση μένει ως έχει.
const url = (s) => s?.replace(/^http:\/\//i, 'https://').replace(/^(?=[\w-]+(\.[\w-]+)+(\/\S*)?$)/, 'https://');
const repoName = (s) => s?.replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/(\.git)?\/?$/, '');

const GREEK = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
const slug = (s) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[α-ω]/g, (c) => GREEK[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-$/, '');

// Φόρμες πριν ανοίξει το hub σε κάθε σχολή δεν είχαν αυτό το πεδίο: ήταν όλες από το ΟΠΑ.
function university() {
  if (!fields.has('Πανεπιστήμιο')) return 'Οικονομικό Πανεπιστήμιο Αθηνών (ΟΠΑ)';
  if (text('Πανεπιστήμιο') !== 'Άλλο') return text('Πανεπιστήμιο');
  const other = text('Άλλο πανεπιστήμιο');
  if (!other) throw new Error('Διάλεξες «Άλλο» πανεπιστήμιο. Γράψε ποιο στο επόμενο πεδίο.');
  return other;
}

function member() {
  return {
    path: `members/${user}.yml`,
    title: `Μέλος: ${user}`,
    data: {
      name: text('Όνομα'),
      university: university(),
      department: text('Τμήμα'),
      year: text('Έτος'),
      skills: items('Τι ξέρεις να κάνεις', /[,\n]/),
      lookingFor: text('Τι ψάχνεις'),
      github: ISSUE_USER,
      linkedin: url(text('LinkedIn')),
      website: url(text('Προσωπικό site')),
      repos: items('Repos που θες να φαίνονται', /[,\n]/).map(repoName),
    },
  };
}

function opening() {
  const type = { 'Ψάχνω άτομα για project': 'project', 'Ψάχνω άτομα για hackathon': 'hackathon', 'Είμαι διαθέσιμος/η': 'available' }[text('Είδος αγγελίας')];
  const list = items('Θέσεις ή δεξιότητες', '\n');
  const taken = /\s*\(καλύφθηκε\)$/i;
  return {
    path: `openings/${ISSUE_NUMBER}.yml`,
    title: `Αγγελία από ${user}`,
    data: {
      type,
      title: text('Τίτλος αγγελίας'),
      description: text('Περιγραφή'),
      author: user,
      contact: url(text('Πώς θα σε βρουν')),
      posted: new Date().toISOString().slice(0, 10),
      hours: text('Χρόνος'),
      ...(type === 'available'
        ? { skills: list }
        : { seats: list.map((s) => ({ role: s.replace(taken, ''), ...(taken.test(s) && { taken: true }) })) }),
      project: text('Project στο site'),
      event: text('Event στο site'),
    },
  };
}

function idea() {
  return {
    path: `ideas/${ISSUE_NUMBER}.yml`,
    title: `Ιδέα από ${user}`,
    data: {
      title: text('Τίτλος ιδέας'),
      description: text('Τι θέλεις να φτιαχτεί'),
      repo: repoName(text('Repo της ιδέας')),
      ready: text('Τι υπάρχει ήδη'),
      needs: items('Ποιους ψάχνεις', '\n'),
      author: user,
      contact: url(text('Πώς θα σε βρουν')),
      posted: new Date().toISOString().slice(0, 10),
      project: text('Έγινε project'),
    },
  };
}

function project() {
  const title = text('Όνομα project') ?? '';
  const id = slug(title);
  if (!id) throw new Error('Το όνομα του project χρειάζεται τουλάχιστον ένα γράμμα ή αριθμό.');
  const path = `projects/${id}.md`;
  if (existsSync(path)) {
    const current = parse(readFileSync(path, 'utf8').split(/^---$/m)[1]);
    if (!current.makers.includes(user)) throw new Error(`Υπάρχει ήδη project με το όνομα «${title}». Διάλεξε άλλο.`);
  }
  return {
    path,
    title: `Project: ${id}`,
    data: {
      title,
      summary: text('Τι κάνει'),
      status: text('Κατάσταση')?.replace('Σε λειτουργία', 'Πρώτοι χρήστες'), // παλιά ονομασία
      origin: text('Πώς ξεκίνησε'),
      goal: text('Πού θέλεις να φτάσει'),
      makers: [...new Set([user, ...items('Ποιοι άλλοι το φτιάχνουν', /[,\s]+/).map((m) => m.replace(/^@/, '').toLowerCase())])],
      repo: repoName(text('Repo')),
      demo: url(text('Demo')),
      tags: items('Εργαλεία', /[,\n]/),
      helpWanted: items('Πού θέλεις βοήθεια', '\n'),
    },
    // Η HTML δεν περνάει από τη φόρμα, μόνο Markdown.
    body: (fields.get('Πώς το έφτιαξες') ?? '').replace(/</g, '&lt;'),
  };
}

const kind = fields.has('Είδος αγγελίας') ? opening : fields.has('Τίτλος ιδέας') ? idea : fields.has('Όνομα project') ? project : fields.has('Τμήμα') ? member : null;
if (!kind) {
  console.log('Δεν είναι φόρμα του site.');
} else {
  const { path, title, data, body } = kind();
  for (const key of Object.keys(data)) if (Array.isArray(data[key]) && !data[key].length) delete data[key];
  const yaml = stringify(data, { lineWidth: 0 });
  writeFileSync(path, body === undefined ? yaml : `---\n${yaml}---\n\n${body}\n`);
  console.log(`Γράφτηκε το ${path}`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `path=${path}\ntitle=${title}\n`);
}
