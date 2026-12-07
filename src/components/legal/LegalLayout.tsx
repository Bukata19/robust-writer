import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { ArrowLeft } from 'lucide-react';

export interface LegalSection {
  id: string;
  title: string;
  body: React.ReactNode;
}

interface LegalLayoutProps {
  title: string;
  intro: string;
  updated: string;
  sections: LegalSection[];
  otherLink: { to: string; label: string };
}

/** Shared animated shell for the public Terms and Privacy pages. */
const LegalLayout: React.FC<LegalLayoutProps> = ({ title, intro, updated, sections, otherLink }) => {
  // Opened from the landing footer: start at the top, not at the old scroll position.
  useEffect(() => { window.scrollTo(0, 0); }, [title]);
  return (
  <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
    <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-primary/10 blur-3xl animate-legal-glow" />
    <main className="relative max-w-3xl mx-auto px-5 py-10 sm:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors animate-legal-rise"
      >
        <ArrowLeft className="w-4 h-4" /> Back to home
      </Link>

      <header className="mt-8 mb-10 animate-legal-rise" style={{ animationDelay: '80ms' }}>
        <Logo size="sm" className="mb-5" />
        <p className="text-xs font-mono tracking-widest text-primary uppercase">// Legal</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold font-display">{title}</h1>
        <p className="mt-3 text-muted-foreground leading-relaxed">{intro}</p>
        <p className="mt-2 text-xs text-muted-foreground">Last updated: {updated}</p>
      </header>

      <nav aria-label="On this page" className="mb-8 flex flex-wrap gap-2 animate-legal-rise" style={{ animationDelay: '140ms' }}>
        {sections.map((s, i) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="text-xs px-3 py-1.5 rounded-full border border-border bg-card/50 text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors"
          >
            {i + 1}. {s.title}
          </a>
        ))}
      </nav>

      <div className="space-y-4">
        {sections.map((s, i) => (
          <section
            key={s.id}
            id={s.id}
            className="scroll-mt-6 rounded-xl border border-border bg-card/60 backdrop-blur-sm p-5 sm:p-6 transition-all duration-300 hover:border-primary/40 hover:shadow-[0_0_24px_-8px_hsl(var(--primary)/0.4)] animate-legal-rise"
            style={{ animationDelay: `${200 + i * 60}ms` }}
          >
            <h2 className="text-lg font-semibold font-display">
              <span className="text-primary mr-2">{String(i + 1).padStart(2, '0')}</span>
              {s.title}
            </h2>
            <div className="mt-3 text-sm text-muted-foreground leading-relaxed space-y-2 [&_strong]:text-foreground [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
              {s.body}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-10 pt-6 border-t border-border flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>© {new Date().getFullYear()} RobAssister</span>
        <Link to={otherLink.to} className="text-primary hover:opacity-70 transition-opacity">{otherLink.label} →</Link>
      </footer>
    </main>
  </div>
  );
};

export default LegalLayout;

export const ContactBlock = () => (
  <ul>
    <li>Email: <a href="mailto:jadonsashi745@gmail.com">jadonsashi745@gmail.com</a></li>
    <li>WhatsApp: <a href="https://wa.me/260979512595" target="_blank" rel="noopener noreferrer">+260 979 512 595</a></li>
  </ul>
);
