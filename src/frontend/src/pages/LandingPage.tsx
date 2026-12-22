/**
 * LandingPage
 * Public home page shown at / for signed-out visitors. Log in and Create an
 * account start the existing Keycloak flow. The copy follows the arXiv
 * abstract of the Syxplain paper (2612.31030); the visual language follows
 * the design tokens in styles/design-tokens.css.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import {
  Activity,
  BarChart3,
  BookOpen,
  Code2,
  Download,
  FileText,
  FunctionSquare,
  History as HistoryIcon,
  MessagesSquare,
  Microscope,
  Radio,
  Scale,
  Server,
  Target,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import syxplainLogo from '@assets/syxplain_logo.png';
import { useAuth } from '@contexts/AuthContext';
import { useTheme } from '@contexts/ThemeContext';
import AppFooter from '@components/AppFooter';
import Reveal from '@components/landing/Reveal';
import DiscoveryPreview from '@components/landing/DiscoveryPreview';
import { FAQ } from '@components/landing/faq';

const enableMicrosoftSso = import.meta.env.VITE_ENABLE_MICROSOFT_SSO === 'true';

// ============================================================================
// Content
// ============================================================================

const FEATURES: { Icon: LucideIcon; title: string; text: string }[] = [
  {
    Icon: Microscope,
    title: 'The agent configures the search',
    text: 'A large language model (LLM) agent profiles your data and steers the PySR and sparse identification of nonlinear dynamics (SINDy) searches, which only propose candidates. It launches targeted follow-up searches from the reasons each fit fell short. The agent has no access to known equations, so nothing pulls the search toward what is already published.',
  },
  {
    Icon: FunctionSquare,
    title: 'Candidate equations you can read',
    text: 'Every candidate is a compact expression over your own column names, with cross-validated and held-out R2 scores and a term-by-term explanation.',
  },
  {
    Icon: Scale,
    title: 'The checks are numerical code',
    text: "Numerical code fits each candidate, excludes those that conflict with the scientific context or with the literature research, and ranks the rest by cross-validated error. The one-standard-error rule counts every candidate within one standard error of the best as equally good; the recommendation is the agent's highest-ranked choice among these, and otherwise the simplest.",
  },
  {
    Icon: BarChart3,
    title: 'The coherence check',
    text: 'A low error alone can favour an equation that fits for the wrong reason, so the recommendation weighs more than the score. Code checks whether the noise ceiling, the holdout, the SHAP effects, the literature laws and the agent conclusion agree, and reports the verdict.',
  },
  {
    Icon: BookOpen,
    title: 'Explanation grounded in the literature',
    text: 'An LLM explains the recommended expression and its terms with reference to the literature research. Published laws collected for the run are fitted to the same data afterwards, and every candidate comes back classified as equivalent, similar, partial or different.',
  },
  {
    Icon: HistoryIcon,
    title: 'Time-ordered data',
    text: 'Series runs get their own treatment: lagged inputs chosen by an ARIMA fit, equations tested on predicting later values from earlier ones, and rate laws sought with SINDy.',
  },
];

const PLATFORM_ITEMS: { Icon: LucideIcon; title: string; text: string }[] = [
  {
    Icon: Server,
    title: 'Computing cluster',
    text: 'Long searches run as jobs on the Slurm cluster and finish without an open laptop. The API reports their status.',
  },
  {
    Icon: Radio,
    title: 'Live progress',
    text: 'Runs continue on the server while you are away. Each finished run stays in your history with its full results.',
  },
  {
    Icon: Code2,
    title: 'Programmatic API',
    text: 'Start runs from scripts and notebooks with an API key, poll the status, and take results in JSON. The interactive documentation lives at /docs.',
  },
  {
    Icon: MessagesSquare,
    title: 'Chat assistants (MCP)',
    text: 'Assistants that speak the Model Context Protocol (MCP) connect at /mcp to start a run from a pasted table, follow its progress and report back the recommendation with its evidence.',
  },
  {
    Icon: Download,
    title: 'Share and export',
    text: 'Public links for results, PDF reports, predicted-versus-measured data as CSV or Excel, and reusable JSON configs.',
  },
];

const WORKFLOW: { step: string; Icon: LucideIcon; title: string; text: string }[] = [
  {
    step: '1',
    Icon: Upload,
    title: 'Upload your data',
    text: 'CSV or Excel, header row on top. Only numeric columns are used, and excluded columns are listed so you can see what was left out.',
  },
  {
    step: '2',
    Icon: Target,
    title: 'Define the problem',
    text: 'Pick the target column and the features, and describe each one. Column names become the variables in the equations, and the descriptions give the agent its context.',
  },
  {
    step: '3',
    Icon: Activity,
    title: 'Watch the search',
    text: "The progress page follows the run live: the agent's actions, the best equation so far and the state of each search.",
  },
  {
    step: '4',
    Icon: FileText,
    title: 'Read the evidence',
    text: 'A recommended equation chosen by code, the other candidates with their scores, the coherence verdict and the relation to known laws. A PDF report of the same evidence downloads from the results page.',
  },
];

const PIPELINE: { title: string; text: string }[] = [
  {
    title: 'Baseline search',
    text: 'A symbolic regression search over all features starts first, so it runs while the agent works.',
  },
  {
    title: 'Profiling',
    text: 'Correlations, mutual information, random-forest importance and a noise ceiling, with SHAP plots of each feature effect and the interactions between features.',
  },
  {
    title: 'Exploration, blind to known laws',
    text: 'The agent designs its own formulas. Each fit comes back with diagnosed reasons it falls short, and guided by these it launches targeted searches and keeps a lab notebook.',
  },
  {
    title: 'Context and literature in the background',
    text: 'An LLM reads the realistic limits of the target from its meaning and unit, and a separate literature research collects published laws. Neither reaches the agent.',
  },
  {
    title: 'Relation to known laws',
    text: 'After exploration, classic named laws and the collected literature are fitted to the same data, and each discovered equation is classified as equivalent, similar, partial or different.',
  },
  {
    title: 'Selection and scoring, by code',
    text: "Equations that conflict with the context are set aside. The rest are ranked by 5-fold cross-validated error on the training rows. Everything within one standard error of the best counts as equally good; the agent's pick among these, or the simplest model, becomes the recommendation.",
  },
  {
    title: 'Coherence',
    text: 'Code checks whether the independent lines of evidence agree on the recommended equation: noise ceiling, holdout, SHAP, laws, parameters and the agent conclusion.',
  },
  {
    title: 'Explanation',
    text: 'An LLM writes the summary and explains each equation and its terms, with a judgement of domain plausibility. It cannot override the computed checks.',
  },
];

// ============================================================================
// Layout primitives
// ============================================================================

const SectionHead: React.FC<{
  overline: string;
  title: string;
  blurb?: string;
}> = ({ overline, title, blurb }) => (
  <div className="max-w-2xl mb-10">
    <div className="text-sm font-semibold text-brand-500 mb-2">{overline}</div>
    <h2 className="text-3xl md:text-4xl font-bold text-primary font-heading tracking-tight">
      {title}
    </h2>
    {blurb && <p className="text-secondary leading-relaxed mt-3">{blurb}</p>}
  </div>
);

const FeatureCard: React.FC<{ Icon: LucideIcon; title: string; text: string }> = ({
  Icon,
  title,
  text,
}) => (
  <div className="h-full rounded-2xl border border-[var(--color-border)] bg-surface p-6 card-hover">
    <div className="landing-icon-tile w-10 h-10 rounded-xl flex items-center justify-center mb-4">
      <Icon className="w-5 h-5" strokeWidth={2} />
    </div>
    <h3 className="text-base font-semibold text-primary mb-2">{title}</h3>
    <p className="text-sm text-secondary leading-relaxed">{text}</p>
  </div>
);

// ============================================================================
// Header
// ============================================================================

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'The search', href: '#pipeline' },
  { label: 'FAQ', href: '#faq' },
  { label: 'API docs', href: '/docs', external: true },
];

const LandingHeader: React.FC = () => {
  const { signIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const themeLabel = theme === 'light' ? 'Dark Mode' : 'Light Mode';
  const themeIcon = theme === 'light' ? 'pi pi-moon' : 'pi pi-sun';

  return (
    <header className="bg-surface sticky top-0 z-50 border-b border-[var(--color-border)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-brand-500 flex-shrink-0 flex items-center justify-center overflow-hidden">
            <img src={syxplainLogo} alt="Syxplain Logo" className="w-7 h-7 object-contain" />
          </div>
          <span className="text-lg sm:text-xl md:text-2xl font-bold text-primary tracking-tight whitespace-nowrap">
            Syxplain <span className="text-brand-500">AI</span>
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-1" aria-label="Landing page sections">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="landing-navlink px-3 py-2 rounded-lg text-sm font-medium text-secondary transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-secondary hover:bg-surface-alt transition-colors flex-shrink-0"
          >
            <i className={themeIcon} />
          </button>
          <Button
            label="Log in"
            text
            rounded
            size="small"
            onClick={signIn}
            className="!text-secondary hover:!text-primary whitespace-nowrap"
          />
        </div>
      </div>
    </header>
  );
};

// ============================================================================
// Sections
// ============================================================================

const Hero: React.FC = () => {
  const { signIn, signUp, signInWithSSO } = useAuth();

  return (
    <section className="relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 lg:grid lg:grid-cols-2 lg:gap-12 lg:items-center">
        <div className="max-w-xl">
          <span className="landing-badge animate-fade-in-up inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold">
            <i className="pi pi-compass" />
            Equation discovery for tabular data
          </span>

          <h1
            className="animate-fade-in-up mt-5 text-4xl md:text-5xl font-bold tracking-tight text-primary font-heading leading-[1.1]"
            style={{ animationDelay: '80ms' }}
          >
            Equations from your data,
            <br />
            selected using the scientific context
          </h1>

          <p
            className="animate-fade-in-up mt-5 text-lg text-secondary leading-relaxed"
            style={{ animationDelay: '160ms' }}
          >
            Syxplain is an open-source web application that discovers equations relating the
            features of tabular data, using the scientific context of the underlying research.
            Measurements are central to modern research, but the relationships between the measured
            variables are rarely clean or easy to describe. Researchers usually propose and test
            equations by hand, which has known weaknesses: the form chosen in advance limits what
            can be found, the literature is read selectively, and it is easy to overfit. Syxplain
            addresses all three. It searches a wide range of equation forms, checks the candidates
            against the literature, and ranks them by cross-validated error, complexity and
            scientific coherence, while leaving the researcher as the final judge. To support
            scientific understanding, it explains each relationship, grounds it in the literature
            and visualises it.
          </p>

          <p
            className="animate-fade-in-up mt-3 text-sm text-muted leading-relaxed"
            style={{ animationDelay: '220ms' }}
          >
            The searches run locally or as jobs on the platform&apos;s Slurm computing cluster. Work
            through the web interface or the REST API. Where server keys are not available, bring
            your own LLM key.
          </p>

          <div
            className="animate-fade-in-up mt-8 flex flex-wrap items-center gap-3"
            style={{ animationDelay: '300ms' }}
          >
            <Button
              label="Create an account"
              icon="pi pi-user-plus"
              size="large"
              onClick={signUp}
            />
            <Button
              label="Log in"
              icon="pi pi-sign-in"
              size="large"
              severity="secondary"
              outlined
              onClick={signIn}
            />
            <a
              href="#how-it-works"
              className="landing-link ml-1 inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
            >
              See how it works
              <i className="pi pi-arrow-down text-xs" />
            </a>
          </div>

          {enableMicrosoftSso && (
            <div className="animate-fade-in-up mt-4" style={{ animationDelay: '360ms' }}>
              <Button
                label="Continue with Microsoft"
                icon="pi pi-microsoft"
                severity="secondary"
                text
                size="small"
                onClick={signInWithSSO}
              />
            </div>
          )}
        </div>

        <div className="animate-fade-in-up mt-12 lg:mt-0" style={{ animationDelay: '260ms' }}>
          <DiscoveryPreview />
        </div>
      </div>
    </section>
  );
};

const Features: React.FC = () => (
  <section id="features" className="scroll-mt-24 py-16 md:py-20 bg-surface-alt">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHead
        overline="Capabilities"
        title="What Syxplain does"
        blurb="The searches run on the data and only propose candidates. Fitting, the checks against the context and the literature research, the cross-validated ranking and the noise ceiling all run as numerical code, so a good score comes with good reasons."
      />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {FEATURES.map((feature) => (
          <FeatureCard key={feature.title} {...feature} />
        ))}
      </div>
    </div>
  </section>
);

const Workflow: React.FC = () => (
  <section id="how-it-works" className="scroll-mt-24 py-16 md:py-20">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <Reveal>
        <SectionHead
          overline="Workflow"
          title="From upload to evidence in four steps"
          blurb="The same four steps guide every project, from the first upload to the evidence page."
        />
      </Reveal>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {WORKFLOW.map((item, i) => (
          <Reveal key={item.step} delay={i * 90}>
            <div className="relative h-full rounded-2xl border border-[var(--color-border)] bg-surface p-6 card-hover">
              <div className="flex items-center justify-between mb-4">
                <div className="landing-icon-tile w-10 h-10 rounded-xl flex items-center justify-center">
                  <item.Icon className="w-5 h-5" strokeWidth={2} />
                </div>
                <span className="landing-num font-mono text-3xl font-medium leading-none select-none">
                  {item.step}
                </span>
              </div>
              <h3 className="text-base font-semibold text-primary mb-2">{item.title}</h3>
              <p className="text-sm text-secondary leading-relaxed">{item.text}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal delay={120}>
        <div className="mt-10 rounded-2xl border border-[var(--color-border)] bg-surface p-6 md:p-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-6">
            {PLATFORM_ITEMS.map((item) => (
              <div key={item.title} className="flex flex-col">
                <div className="landing-icon-tile w-8 h-8 rounded-lg flex items-center justify-center mb-3">
                  <item.Icon className="w-4 h-4" strokeWidth={2} />
                </div>
                <h3 className="text-sm font-semibold text-primary mb-1">{item.title}</h3>
                <p className="text-xs text-secondary leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </div>
  </section>
);

const Pipeline: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [open]);

  return (
    <section id="pipeline" className="scroll-mt-24 py-16 md:py-20 bg-surface-alt">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHead
            overline="Inside the search"
            title="The search, stage by stage"
            blurb="The order of the stages matters. The agent explores without access to known equations. Literature research and published laws enter only after the search, in the checks and the explanation."
          />
        </Reveal>

        {!open && (
          <Reveal delay={80}>
            <div className="max-w-3xl mx-auto lg:mx-0">
              <ul className="flex flex-wrap gap-2" aria-label="Search stages overview">
                {PIPELINE.map((stage, i) => (
                  <li
                    key={stage.title}
                    className="landing-badge inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
                  >
                    <span className="landing-num font-mono">{i + 1}</span>
                    {stage.title}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setOpen(true)}
                aria-expanded={false}
                aria-controls="pipeline-list"
                className="landing-link mt-5 inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
              >
                Show all eight stages
                <i className="pi pi-chevron-down text-xs" />
              </button>
            </div>
          </Reveal>
        )}

        <div hidden={!open}>
          <ol
            id="pipeline-list"
            ref={listRef}
            className="relative max-w-3xl mx-auto lg:mx-0 space-y-0"
          >
            {/* Vertical connector, drawn once the stage list scrolls into view */}
            <span
              aria-hidden="true"
              className={`landing-connector absolute left-5 top-6 bottom-6 w-px origin-top transition-transform duration-slower ease-spring ${
                visible ? 'scale-y-100' : 'scale-y-0'
              }`}
            />
            {PIPELINE.map((stage, i) => (
              <li key={stage.title} className="relative flex gap-5 pb-8 last:pb-0">
                <div
                  className={`landing-node-pop relative z-10 w-10 h-10 flex-shrink-0 rounded-full bg-surface border border-[var(--color-border)] flex items-center justify-center font-mono text-sm font-semibold ${
                    visible ? '' : 'opacity-0'
                  } ${i === PIPELINE.length - 1 ? 'landing-node-accent' : 'text-secondary'}`}
                  style={{ animationDelay: `${200 + i * 120}ms` }}
                >
                  {i + 1}
                </div>
                <div
                  className={`pt-1.5 transition-all duration-slow ease-spring ${visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-3'}`}
                  style={{ transitionDelay: `${260 + i * 120}ms` }}
                >
                  <h3 className="text-base font-semibold text-primary mb-1">{stage.title}</h3>
                  <p className="text-sm text-secondary leading-relaxed">{stage.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="max-w-3xl mx-auto lg:mx-0 mt-2">
            <button
              onClick={() => setOpen(false)}
              aria-expanded
              aria-controls="pipeline-list"
              className="landing-link inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
            >
              Hide the stages
              <i className="pi pi-chevron-up text-xs" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

const Faq: React.FC = () => (
  <section id="faq" className="scroll-mt-24 py-16 md:py-20">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHead overline="FAQ" title="Frequently asked questions" />
      <div className="max-w-3xl space-y-8">
        {FAQ.map((item) => (
          <div key={item.question}>
            <h3 className="text-base font-semibold text-primary mb-1">{item.question}</h3>
            <p className="text-sm text-secondary leading-relaxed">
              {item.answer}
              {item.link && (
                <>
                  {' '}
                  <a
                    href={item.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="landing-link font-medium"
                  >
                    {item.link.label}
                  </a>
                </>
              )}
            </p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

// ============================================================================
// Page
// ============================================================================

const LandingPage: React.FC = () => {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) root.classList.add('scroll-smooth');
    return () => root.classList.remove('scroll-smooth');
  }, []);

  return (
    <div className="min-h-screen bg-page font-body flex flex-col landing-page">
      <LandingHeader />
      <main id="main-content" className="flex-grow">
        <Hero />
        <Features />
        <Workflow />
        <Pipeline />
        <Faq />
      </main>
      <AppFooter />
    </div>
  );
};

export default LandingPage;
