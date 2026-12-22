/**
 * Build-time prerender entry for the signed-out landing page.
 *
 * `vite build --ssr` bundles this file; `scripts/prerender.mjs` then runs it
 * under jsdom and injects the resulting markup into dist/index.html inside
 * the #root div, so crawlers (and users before hydration) get real landing
 * content instead of an empty shell. The app renders over it on load as
 * before; the signed-out default is exactly what a crawler should see.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@pages/LandingPage';
import { FAQ } from '@components/landing/faq';
import { AuthContext } from '@contexts/AuthContext';

// Matches AuthContextType: a visitor with no session. The landing page only
// reads these during render, it never calls them during the initial paint.
const signedOutAuth = {
  user: null,
  signIn: async () => {},
  signInWithSSO: async () => {},
  signUp: async () => {},
  signOut: async () => {},
  resetPassword: () => {},
  openAccountConsole: () => {},
  loading: false,
  hasServerKeysAccess: false,
  isAdmin: false,
  refreshPermissions: async () => {},
};

export function renderLanding(): string {
  return renderToStaticMarkup(
    <AuthContext.Provider value={signedOutAuth}>
      <LandingPage />
    </AuthContext.Provider>
  );
}

/** FAQPage structured data for the same questions the page shows. */
export function renderFaqJsonLd(): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
  // Escaped so that no answer can close the surrounding script element
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
