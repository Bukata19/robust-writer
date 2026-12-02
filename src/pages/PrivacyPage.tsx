import LegalLayout, { ContactBlock, type LegalSection } from '@/components/legal/LegalLayout';
import { usePageTitle } from '@/hooks/usePageTitle';

const sections: LegalSection[] = [
  { id: 'collect', title: 'What we store', body: (<>
    <ul>
      <li><strong>Account details:</strong> your email address and sign-in information.</li>
      <li><strong>Your documents:</strong> the text you write, document titles and saved versions, so your work is there when you come back.</li>
      <li><strong>Usage records:</strong> basic counts used to prevent abuse of the AI tools.</li>
    </ul>
    <p>Some app preferences (like appearance settings) and your sign-in session are kept in your own browser's storage.</p>
  </>) },
  { id: 'ai', title: 'How AI processing works', body: (<>
    <p>When you use an AI feature (such as the Humanizer, chat, summaries or flashcards), the text you send is passed through our secure servers to third-party AI model providers to generate a response. It is used only to produce that response.</p>
    <p>We <strong>do not sell or rent</strong> your personal data or your writing to anyone.</p>
  </>) },
  { id: 'analytics', title: 'Visitor analytics', body: (<>
    <p>We use Lovable's built-in analytics to understand how the site is used. It uses no cookies, stores nothing on your device, doesn't keep IP addresses and doesn't identify you. Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a> explains how it handles it.</p>
    <p>It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors, and clicks. Detailed data is kept for 90 days and daily summaries for a year.</p>
    <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn't identify you.</p>
  </>) },
  { id: 'cookies', title: 'Cookies', body: (<>
    <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
  </>) },
  { id: 'security', title: 'Keeping data safe', body: (<>
    <p>Your documents are protected so that only your signed-in account can read them. No system is perfectly secure, so please use a strong password and keep backups of important work.</p>
  </>) },
  { id: 'rights', title: 'Your rights & deletion', body: (<>
    <p>You can delete any document at any time from your dashboard. You can also ask us to delete your whole account and all its data — just contact us using the details below and we'll handle it.</p>
    <p>You can also ask what data we hold about you or ask us to correct it.</p>
  </>) },
  { id: 'changes', title: 'Changes to this policy', body: (<>
    <p>We may update this policy as RobAssister grows. The "Last updated" date above shows the latest version.</p>
  </>) },
  { id: 'contact', title: 'Contact', body: (<>
    <p>Privacy questions or deletion requests? Reach RobAssister at:</p>
    <ContactBlock />
  </>) },
];

const PrivacyPage = () => {
  usePageTitle('Privacy Policy', 'How RobAssister stores your data, processes text with AI and lets you delete your account.');
  return (
    <LegalLayout
      title="Privacy Policy"
      intro="What RobAssister stores, how your writing is processed by AI, and how you stay in control."
      updated="2 December 2026"
      sections={sections}
      otherLink={{ to: '/terms', label: 'Terms of Service' }}
    />
  );
};

export default PrivacyPage;
