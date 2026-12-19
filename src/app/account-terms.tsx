import { LegalWebView, TERMS_URL } from '@/components/LegalWebView';
import { useApp } from '@/flow2/state/app';

export default function AccountTermsScreen() {
  const { t } = useApp();
  return <LegalWebView title={t({ en: 'Terms & Conditions', nl: 'Algemene voorwaarden' })} url={TERMS_URL} />;
}
