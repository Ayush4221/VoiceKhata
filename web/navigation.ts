export const pages = Object.freeze({
  home: 'Home',
  accounts: 'Accounts',
  voice: 'Voice',
  settings: 'Settings'
});

export type Page = keyof typeof pages;

export function currentPage() {
  const page = window.location.hash.slice(1);
  return Object.hasOwn(pages, page) ? page as Page : 'home';
}
