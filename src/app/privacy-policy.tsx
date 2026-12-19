import { LegalWebView } from '@/components/LegalWebView';
import { useUiText } from '@/localization/useUiText';

const PRIVACY_POLICY_URL = 'https://app.erpportaal.nl/api/serviospot/privacy';

export default function PrivacyPolicyScreen() {
  const ui = useUiText();
  return <LegalWebView title={ui('Privacy Policy')} url={PRIVACY_POLICY_URL} />;
}
