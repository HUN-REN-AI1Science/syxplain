/**
 * Questions and answers of the landing page. The same list is rendered on the page
 * and emitted as FAQPage structured data at build time (see prerender.tsx), so the
 * two cannot drift apart. Each answer should read on its own, without the question
 * before it or the rest of the page.
 */
export interface FaqItem {
  question: string;
  answer: string;
  link?: { href: string; label: string };
}

export const FAQ: FaqItem[] = [
  {
    question: 'What is Syxplain?',
    answer:
      'Syxplain is an open-source web application for equation discovery. You upload a table of measurements and choose the quantity to explain, and it returns compact formulas over your own column names, with cross-validated scores, their relation to known scientific laws and a plain-language explanation.',
  },
  {
    question: 'What is equation discovery, or symbolic regression?',
    answer:
      'Symbolic regression searches for the mathematical form of a relationship as well as its constants. Ordinary regression fits a form chosen in advance, such as a straight line. Symbolic regression tries many forms and keeps those that describe the data well with few terms.',
  },
  {
    question: 'How is Syxplain different from PySR?',
    answer:
      'PySR is a symbolic regression library that you call from Python. Syxplain is a web application that uses PySR as one of its search engines. A language-model agent configures and steers the searches, numerical code selects the recommended equation using the scientific context of your data, and the results come with checks and explanations.',
    link: { href: 'https://github.com/MilesCranmer/PySR', label: 'PySR on GitHub' },
  },
  {
    question: 'Is Syxplain free?',
    answer:
      'The software is MIT-licensed and creating an account on the hosted instance costs nothing. The language model needs an API key. Unless your account has access to the platform keys, you enter your own Google Gemini key or a key for an OpenAI-compatible service, and that provider charges you for its use. The literature web search needs an OpenAI key.',
  },
  {
    question: 'What data can I upload?',
    answer:
      'CSV or Excel files of up to 50 MB with a header row. Only numeric columns are used. Syxplain works on cross-sectional data, such as soil chemistry or process measurements, and on time series.',
  },
  {
    question: 'Can I run Syxplain on my own server?',
    answer:
      'Yes. The source code is on GitHub and the stack starts with Docker Compose. The quick start needs an OpenAI API key and no computing cluster. For production-sized symbolic regression searches, Syxplain submits jobs to a Slurm cluster.',
    link: {
      href: 'https://github.com/HUN-REN-AI1Science/syxplain#quick-start',
      label: 'Quick start',
    },
  },
  {
    question: 'How do I cite Syxplain?',
    answer:
      'Süli, P. P., Szabó, G., Eigner, G., Fodor, N. and Hollós, R. (2026). Syxplain: A language-model agent system for interpretable equation discovery with symbolic regression. arXiv:2612.31030.',
    link: { href: 'https://arxiv.org/abs/2612.31030', label: 'Read the preprint' },
  },
];
