import LegalLayout, { ContactBlock, type LegalSection } from '@/components/legal/LegalLayout';
import { usePageTitle } from '@/hooks/usePageTitle';

const sections: LegalSection[] = [
  { id: 'service', title: 'What RobAssister is', body: (<>
    <p>RobAssister is a <strong>study and drafting aid</strong>. It helps you plan, write, edit, summarise and understand your own work. It is not a ghost-writing service and does not replace your own learning.</p>
    <p>By creating an account or using RobAssister, you agree to these Terms. If you do not agree, please do not use the service.</p>
  </>) },
  { id: 'integrity', title: 'Academic integrity', body: (<>
    <p>You are <strong>fully and solely responsible</strong> for how you use anything RobAssister produces, including following your school, college or university's honor code, plagiarism rules and AI-use policies.</p>
    <p>Always check whether your institution allows AI tools for a task, review and edit AI output yourself, and cite sources properly. RobAssister is not responsible for any academic penalty, misconduct finding or disciplinary action resulting from your use of the service.</p>
  </>) },
  { id: 'no-guarantee', title: 'No grade guarantee', body: (<>
    <p>RobAssister makes <strong>no guarantee</strong> of any grade, mark, pass, acceptance or academic outcome. We also do not guarantee that text will pass any AI-detection or plagiarism-checking tool.</p>
  </>) },
  { id: 'ai-accuracy', title: 'AI output can be wrong', body: (<>
    <p>AI-generated content can contain mistakes, outdated facts, made-up references or wrong calculations. Check everything important before you rely on it or submit it.</p>
  </>) },
  { id: 'account', title: 'Your account', body: (<>
    <p>Keep your login details safe. You are responsible for activity on your account. Don't misuse the service: no attempts to break, overload or abuse it, and no illegal, harmful or hateful content. We may suspend accounts that break these rules.</p>
  </>) },
  { id: 'refunds', title: 'Payments & refunds', body: (<>
    <p>Any paid plans are digital services. <strong>All sales are final once access starts</strong> — we do not offer refunds for time already unlocked, partially used plans or unused days.</p>
    <p>If you were charged but did not receive access, contact us with your payment reference and we will sort it out.</p>
  </>) },
  { id: 'liability', title: 'Availability & liability', body: (<>
    <p>RobAssister is provided "as is" and "as available". We try to keep it running smoothly, but we do not guarantee it will always be available, error-free or that your data will never be lost — keep backups of important work (you can export to PDF or DOCX).</p>
    <p>To the fullest extent allowed by law, RobAssister is not liable for downtime, data loss, inaccurate AI output, or any indirect or consequential loss arising from your use of the service.</p>
  </>) },
  { id: 'changes', title: 'Changes to these Terms', body: (<>
    <p>We may update these Terms from time to time. The "Last updated" date above shows the latest version. Continuing to use RobAssister after a change means you accept the updated Terms.</p>
  </>) },
  { id: 'contact', title: 'Contact', body: (<>
    <p>Questions about these Terms? Reach RobAssister at:</p>
    <ContactBlock />
  </>) },
];

const TermsPage = () => {
  usePageTitle('Terms of Service', 'RobAssister Terms of Service: academic integrity, no grade guarantee and refund policy.');
  return (
    <LegalLayout
      title="Terms of Service"
      intro="The simple rules for using RobAssister. Please read them — especially the parts about academic integrity and refunds."
      updated="2 December 2026"
      sections={sections}
      otherLink={{ to: '/privacy', label: 'Privacy Policy' }}
    />
  );
};

export default TermsPage;
