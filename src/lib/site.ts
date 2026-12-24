export const REPO = 'teo3670/aueb-hub';
export const REPO_URL = `https://github.com/${REPO}`;
export const formUrl = (form: 'member' | 'opening' | 'project' | 'idea') => `${REPO_URL}/issues/new?template=${form}.yml`;

/** Σύνδεσμος επικοινωνίας: η σελίδα που έδωσε κάποιος ή νέο email με έτοιμο θέμα. */
export const contactUrl = (contact: string, subject: string) =>
  contact.startsWith('https://') ? contact : `mailto:${contact}?subject=${encodeURIComponent(subject)}`;

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const path = (p: string) => `${base}${p}`;
