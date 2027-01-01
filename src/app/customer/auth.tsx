import { AccountRecovery } from '@/flow2/components/AccountRecovery';
import { AuthLanguageMenu } from '@/components/AuthLanguageMenu';
import { market, PlaceSetting } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

import {
  COMPANY_LOGIN,
  setAuthToken,
} from "@/api/client";
import {
  api,
  useCompanyLoginMutation,
  useLoginNewMutation,
  useResendOtpMutation,
  useVerifyOtpNewMutation,
  type ApiFailure,
  type OtpStartReply,
  type OtpVerifyReply,
} from "@/api";
import { store } from "@/store";
import { CountryCodePicker } from "@/components/CountryCodePicker";
import { AccountModeControl, type AccountMode } from "@/components/AccountModeControl";
import { Icon } from "@/flow2/components/Icon";
import { Button } from "@/flow2/components/Button";
import { Card } from "@/flow2/components/Card";
import { Input } from "@/flow2/components/Input";
import { Notice } from "@/flow2/components/Notice";
import { Screen } from "@/flow2/components/Screen";
import { palette, radius } from "@/flow2/constants/theme";
import { useApp as useFlowApp } from "@/flow2/state/app";
import { logAuth, setAnalyticsUser } from "@/analytics";
import { continueAfterLogin } from "@/hooks/use-login-gate";
import { homeFor, useApp as useSessionApp } from "@/state/store";
import { leading, useType } from "@/hooks/use-type";
import { formatPhoneForCountry, nationalPhoneDigits } from "@/data/format";
import { customerMeRecord, personNameFrom, usablePersonName } from "@/api/mappers";

type AuthRole = "customer" | "vendor";
type IdentityMethod = "whatsapp" | "email";
type PendingOtp = {
  userId: string | number;
  verifyToken: string;
  otpType: string;
  role: AuthRole;
  identity: string;
  method: IdentityMethod;
  emailRequired?: boolean;
  vendorProfileComplete?: boolean;
  profileComplete?: boolean;
};
const OTP_CELL_COUNT = 6;
const OTP_AUTOCOMPLETE = Platform.select<TextInputProps["autoComplete"]>({
  android: "sms-otp",
  default: "one-time-code",
});

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function errorMessage(error: unknown, fallback: string) {
  const apiError = error as ApiFailure | undefined;
  return apiError?.message || fallback;
}

function asRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function userRecord(reply: OtpVerifyReply) {
  const data = asRecord(reply.data);
  const nested = asRecord(reply.user) ?? asRecord(data?.user);
  if (nested) return nested as OtpVerifyReply["user"];
  const flat = customerMeRecord(reply) ?? customerMeRecord(data);
  return (flat ?? {}) as OtpVerifyReply["user"];
}

function accountIdFromVerifyReply(
  reply: OtpVerifyReply,
  user: OtpVerifyReply["user"],
): string | number | undefined {
  const data =
    reply.data && typeof reply.data === "object" && !Array.isArray(reply.data)
      ? (reply.data as Record<string, unknown>)
      : undefined;
  const candidates = [
    user.id,
    user.user_id,
    user.account_id,
    reply.id,
    reply.user_id,
    reply.account_id,
    data?.id,
    data?.user_id,
    data?.account_id,
  ];
  const value = candidates.find(
    (item) =>
      (typeof item === "string" && item.trim() !== "") ||
      typeof item === "number",
  );
  return typeof value === "string" || typeof value === "number"
    ? value
    : undefined;
}

function flag(value: unknown): boolean | undefined {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  return undefined;
}

export default function CustomerAuthScreen() {
  const ui = useUiText();
  const params = useLocalSearchParams<{ role?: string; from?: string; next?: string }>();
  const type = useType();
  const {
    role: selectedRole,
    setRole,
    customerAccount,
    setCustomerAccount,
    patchOnboarding,
    t,
  } = useFlowApp();
  const [role, setActiveRole] = useState<AuthRole>(() => params.role === "vendor" ? "vendor" : params.role === "customer" ? "customer" : selectedRole);
  const { session, restored, startSession } = useSessionApp();
  const [signedInOnOpen] = useState(session.signedIn);
  const [method, setMethod] = useState<IdentityMethod>("whatsapp");
  const [countryCode, setCountryCode] = useState("31");
  const [countryName, setCountryName] = useState("Netherlands");
  const [phone, setPhone] = useState("06");
  const [blocked, setBlocked] = useState<{ detail: string; countryCode?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState<PendingOtp | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resends, setResends] = useState(0);
  const [companyLogin, { isLoading: connecting }] = useCompanyLoginMutation();
  const [loginNew, { isLoading: starting }] = useLoginNewMutation();
  const [verifyOtp, { isLoading: verifying }] = useVerifyOtpNewMutation();
  const [resendOtp, { isLoading: resending }] = useResendOtpMutation();

  const phoneDigits = useMemo(
    () => nationalPhoneDigits(phone, countryCode),
    [countryCode, phone],
  );

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(
      () => setSecondsLeft((remaining) => remaining - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  useEffect(() => {
    if (__DEV__ && signedInOnOpen && restored && session.signedIn) {
      console.log(
        `[AUTH FLOW] OTP login skipped: saved session is active (role=${session.mode}).`,
      );
    }
  }, [restored, session.signedIn, session.mode, signedInOnOpen]);

  const switchingToVendor = role === 'vendor' && session.mode !== 'provider';
  if (restored && session.signedIn && !switchingToVendor)
    return <Redirect href={homeFor(session) as never} />;

  const tx = (en: string, nl: string) => t({ en, nl });

  const start = async () => {
    setError("");
    setNotice("");
    const cleanEmail = email.trim().toLowerCase();
    if (method === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(tx("Enter a valid email address.", "Voer een geldig e-mailadres in."));
      return;
    }
    if (
      method === "whatsapp" &&
      (phoneDigits.length < 6 || phoneDigits.length > 15)
    ) {
      setError(tx("Enter a valid WhatsApp number.", "Voer een geldig WhatsApp-nummer in."));
      return;
    }

    try {
      if (__DEV__)
        console.log(
          `[AUTH FLOW] OTP login started (role=${role}, method=${method}).`,
        );
      await companyLogin({ company_login: COMPANY_LOGIN }).unwrap();
      const result = await loginNew({
        company_login: COMPANY_LOGIN,
        role,
        ...(method === "email"
          ? { email: cleanEmail }
          : { country_code: countryCode, whatsapp_number: phoneDigits }),
      });
      if (result.error) {
        if ('status' in result.error && result.error.status === 403) {
          setBlocked(method === 'email' ? { detail: cleanEmail } : { detail: '+' + countryCode + phoneDigits, countryCode });
          return;
        }
        throw result.error;
      }
      const reply: OtpStartReply = result.data;
      const user = reply.user;
      if (!user?.id || !user.verify_token || !reply.type)
        throw new Error(
          tx("The server reply was missing OTP details. Please try again.", "De serverreactie bevatte geen verificatiecodegegevens. Probeer het opnieuw."),
        );
      const identity =
        method === "email" ? cleanEmail : `+${countryCode} ${phoneDigits}`;
      setPending({
        userId: user.id,
        verifyToken: user.verify_token,
        otpType: reply.type,
        role,
        identity,
        method,
        emailRequired: flag(reply.email_required),
        vendorProfileComplete: flag(reply.vendor_profile_complete),
        profileComplete: flag(reply.profile_complete),
      });
      setOtp("");
      setSecondsLeft(30);
      setResends(1);
      setNotice(
        reply.type === "user_register_requests"
          ? tx("OTP sent. Enter the code to create your account.", "De verificatiecode is verzonden. Voer de code in om je account aan te maken.")
          : tx("OTP sent. Enter the code to log in.", "De verificatiecode is verzonden. Voer de code in om in te loggen."),
      );
    } catch (failure) {
      setError(
        errorMessage(failure, tx("Could not send a code. Please try again.", "De code kon niet worden verzonden. Probeer het opnieuw.")),
      );
    }
  };

  const verify = async () => {
    if (!pending) return;
    setError("");
    if (!/^\d{6}$/.test(otp)) {
      setError(tx("Enter the 6-digit code.", "Voer de code van 6 cijfers in."));
      return;
    }
    try {
      if (__DEV__)
        console.log(
          `[AUTH FLOW] OTP verification started (role=${pending.role}, user_id=${pending.userId}).`,
        );
      const reply = await verifyOtp({
        token: pending.verifyToken,
        user_id: pending.userId,
        otp,
        otp_type: pending.otpType,
        role: pending.role,
      }).unwrap();
      const user = userRecord(reply);
      const accountId = accountIdFromVerifyReply(reply, user);
      if (__DEV__)
        console.log(
          `[AUTH FLOW] OTP verification succeeded; account_id=${accountId ?? "missing"}.`,
        );
      const verifiedRole =
        user.role === "vendor"
          ? "vendor"
          : user.role === "customer"
            ? "customer"
            : pending.role;
      if (verifiedRole !== pending.role)
        throw new Error(
          ui('The account role did not match the selected button. Please use the correct role.'),
        );
      const sessionToken = [user.verify_token, reply.token, user.token].find(
        (value) => typeof value === "string" && value.trim(),
      ) as string | undefined;
      if (!sessionToken)
        throw new Error(
          ui('The server reply was missing a session token. Please try again.'),
        );
      await setAuthToken(sessionToken);
      store.dispatch(api.util.resetApiState());
      setAnalyticsUser(accountId ?? pending.userId);
      logAuth(pending.otpType === "user_register_requests" ? "sign_up" : "login", pending.method);

      const emailRequired =
        flag(reply.email_required) ??
        flag(user.email_required) ??
        pending.emailRequired ??
        false;
      const vendorProfileComplete =
        flag(reply.vendor_profile_complete) ??
        pending.vendorProfileComplete ??
        false;
      const profileComplete =
        flag(reply.profile_complete) ?? pending.profileComplete;
      const accountPhoneHint =
        typeof user.whatsapp_number === "string" && user.whatsapp_number.trim()
          ? user.whatsapp_number
          : typeof user.phone === "string" && user.phone.trim()
            ? user.phone
            : pending.method === "whatsapp"
              ? pending.identity
              : "";
      const fullName = personNameFrom(user, accountPhoneHint, typeof user.email === "string" ? user.email : "")
        || usablePersonName(customerAccount?.name, accountPhoneHint, typeof user.email === "string" ? user.email : "");
      const accountEmail = emailRequired
        ? ""
        : typeof user.email === "string" && user.email.trim()
          ? user.email.trim()
          : pending.method === "email"
            ? pending.identity
            : "";
      const accountPhone =
        typeof user.whatsapp_number === "string" && user.whatsapp_number.trim()
          ? formatPhoneForCountry(user.whatsapp_number, typeof user.country_code === "string" ? user.country_code : countryCode)
          : typeof user.phone === "string" && user.phone.trim()
            ? formatPhoneForCountry(user.phone, typeof user.country_code === "string" ? user.country_code : countryCode)
            : pending.method === "whatsapp"
              ? pending.identity
              : "";
      const displayName = fullName.trim();

      setRole(verifiedRole);
      setCustomerAccount({
        name: displayName,
        email: accountEmail,
        phone: accountPhone,
        emailRequired,
      });
      const destination = startSession({
        name: displayName || accountEmail || accountPhone,
        email: accountEmail,
        phone: accountPhone,
        mode: verifiedRole === "vendor" ? "provider" : "customer",
        hasProviderProfile: verifiedRole === "vendor" && vendorProfileComplete,
        accountId,
        vendorProfileComplete: vendorProfileComplete ? 1 : 0,
        authResponse: reply as Record<string, unknown>,
      });
      if (verifiedRole === "vendor") {
        if (!vendorProfileComplete) {
          patchOnboarding({
            name: displayName,
            email: accountEmail,
            emailRequired,
            phone: accountPhone,
            password: "",
            accountCreated: true,
            emailVerified: !emailRequired,
            phoneVerified: true,
            profileName: displayName,
          });
          router.replace("/vendor" as never);
        } else {
          router.replace(destination as never);
        }
      } else if (emailRequired || profileComplete === false || !displayName) {
        router.replace("/customer/profile-edit?required=1" as never);
      } else if (!continueAfterLogin(firstParam(params.from), firstParam(params.next))) {
        router.replace(destination as never);
      }
    } catch (failure) {
      setError(
        errorMessage(
          failure,
          tx("That code could not be verified. Check it and try again.", "De code kon niet worden gecontroleerd. Controleer de code en probeer het opnieuw."),
        ),
      );
    }
  };

  const resend = async () => {
    if (!pending || secondsLeft > 0 || resending) return;
    setError("");
    try {
      await resendOtp({
        company_login: COMPANY_LOGIN,
        user_id: pending.userId,
        otp_type: pending.otpType,
      }).unwrap();
      setResends((count) => count + 1);
      setSecondsLeft(30);
      setNotice(tx("A new code was sent.", "Er is een nieuwe code verzonden."));
    } catch (failure) {
      setError(
        errorMessage(failure, tx("Could not resend the code. Please try again.", "De code kon niet opnieuw worden verzonden. Probeer het opnieuw.")),
      );
    }
  };

  const changeMethod = (next: IdentityMethod) => {
    setMethod(next);
    setError("");
    setNotice("");
  };

  const chooseRole = (next: AccountMode) => {
    if (pending) return;
    setActiveRole(next);
    setRole(next);
    setError("");
    setNotice("");
  };

  return (
    <Screen>
      {blocked && <AccountRecovery initial={blocked} onClose={() => setBlocked(null)} />}
      <View style={styles.authBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={ui('Go back')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.backButton}>
          <Icon name="back" color={palette.ink} size={18} />
        </Pressable>
        <PlaceSetting />
        <Text style={[styles.brandName, { fontSize: type.secondary }]}>ServioSpot</Text>
        <AuthLanguageMenu />
      </View>
      <View style={market.hero}>
        <Text style={[styles.title, { fontSize: type.pageTitle }]}>
          {pending ? tx("Enter your code", "Voer je code in") : tx("Welcome to ServioSpot", "Welkom bij ServioSpot")}
        </Text>
        {pending ? (
          <Text style={[styles.subtitle, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
            {`${tx("We sent a code to", "We hebben een code gestuurd naar")} ${pending.identity}.`}
          </Text>
        ) : null}
      </View>

      {!pending ? (
        <View style={styles.accountChoice}>
          <Text style={[styles.choiceLabel, { fontSize: type.micro }]}>{tx('CONTINUE AS', 'VERDER ALS')}</Text>
          <AccountModeControl value={role} customerLabel={tx('Customer', 'Klant')} providerLabel={tx('Provider', 'Aanbieder')} onChange={chooseRole} />
        </View>
      ) : null}

      <Card style={styles.form}>
        {pending ? (
          <>
            <View style={styles.otpField}>
              <Text style={[styles.fieldLabel, { fontSize: type.label }]}>
                {tx("6-digit code", "Code van 6 cijfers")}<Text style={styles.required}> *</Text>
              </Text>
              <TextInput
                value={otp}
                onChangeText={(value) => {
                  setOtp(value.replace(/\D/g, "").slice(0, OTP_CELL_COUNT));
                  setError("");
                }}
                accessibilityLabel={tx("6-digit code", "Code van 6 cijfers")}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete={OTP_AUTOCOMPLETE}
                autoFocus
                placeholder="••••••"
                placeholderTextColor={palette.mutedSoft}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.otpInput, { fontSize: type.prominentTitle }]}
              />
            </View>
            {notice ? <Notice tone="info" body={notice} /> : null}
            {error ? <Notice tone="error" body={error} /> : null}
            <Button
              label={tx("Verify code", "Code verifiëren")}
              onPress={verify}
              loading={verifying}
              style={styles.submit}
            />
            <View style={styles.resendRow}>
              <Text style={[styles.switchText, { fontSize: type.secondary }]}>
                {secondsLeft > 0
                  ? `${tx("Resend available in", "Opnieuw verzenden over")} ${secondsLeft}s`
                  : resends >= 3
                    ? tx("Resend limit reached. Try again later.", "Limiet voor opnieuw verzenden bereikt. Probeer het later opnieuw.")
                    : tx("Didn't receive a code?", "Geen code ontvangen?")}
              </Text>
              {secondsLeft === 0 && resends < 3 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={resending}
                  onPress={() => void resend()}
                >
                  <Text
                    style={[styles.switchAction, { fontSize: type.secondary }]}
                  >
                    {resending ? tx("Sending…", "Verzenden…") : tx("Resend code", "Code opnieuw versturen")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPending(null);
                setNotice("");
                setError("");
                setOtp("");
              }}
              style={styles.backLink}
            >
              <Text style={[styles.switchAction, { fontSize: type.secondary }]}>
                {tx("Change login details", "Inloggegevens wijzigen")}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.methodOptions}>
              <MethodOption icon="whatsapp" label={tx('WhatsApp', 'WhatsApp')} selected={method === 'whatsapp'} onPress={() => changeMethod('whatsapp')} />
              <MethodOption icon="doc" label={tx('Email', 'E-mail')} selected={method === 'email'} onPress={() => changeMethod('email')} />
            </View>
            {method === "whatsapp" ? (
              <View style={styles.phoneField}>
                <View style={styles.whatsappLabel}>
                  <View style={styles.whatsappIconBadge}>
                    <Icon name="whatsapp" color="#25D366" size={16} />
                  </View>
                  <Text style={[styles.fieldLabel, { fontSize: type.label }]}>{tx("WhatsApp number", "WhatsApp-nummer")}<Text style={styles.required}> *</Text></Text>
                </View>
                <View style={styles.phoneRow}>
                  <CountryCodePicker
                    value={countryCode}
                    countryName={countryName}
                    onChange={(code, name) => {
                      setCountryCode(code);
                      setCountryName(name);
                      setPhone(code === "31" ? "06" : "");
                      setError("");
                    }}
                  />
                  <View style={styles.phoneInput}>
                    <Input
                      value={phone}
                      onChangeText={(value) => {
                        setPhone(value);
                        setError("");
                      }}
                      placeholder={countryCode === "31" ? "06 1234 5678" : "98765 43210"}
                      keyboardType="phone-pad"
                      autoCapitalize="none"
                    />
                  </View>
                </View>
              </View>
            ) : (
              <Input
                label={tx("Email address", "E-mailadres")}
                required
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  setError("");
                }}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            )}
            {error ? <Notice tone="error" body={error} /> : null}
            <Button
              label={tx("Send code", "Code versturen")}
              onPress={() => void start()}
              loading={connecting || starting}
              style={styles.submit}
            />
          </>
        )}
      </Card>
      <View style={styles.legalLinks}>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.legalLink, pressed && styles.legalPressed]} onPress={() => router.push('/account-terms' as never)}><Text style={[styles.legalText, { fontSize: type.micro }]}>{tx('Terms & Conditions', 'Algemene voorwaarden')}</Text></Pressable>
        <Text style={styles.legalDot}>·</Text>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.legalLink, pressed && styles.legalPressed]} onPress={() => router.push('/privacy-policy' as never)}><Text style={[styles.legalText, { fontSize: type.micro }]}>{tx('Privacy Policy', 'Privacybeleid')}</Text></Pressable>
      </View>
    </Screen>
  );
}

function MethodOption({ icon, label, selected, onPress }: { icon: 'whatsapp' | 'doc'; label: string; selected: boolean; onPress: () => void }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.methodOption, selected && styles.methodOptionSelected]}>
      <Icon name={icon} color={selected ? palette.accentDark : palette.muted} size={17} />
      <Text style={[styles.methodLabel, { fontSize: type.small }, selected && styles.methodLabelSelected]}>{label}</Text>
      {selected ? <View style={styles.selectedDot}><Icon name="check" color={palette.white} size={10} /></View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  authBar: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9 },
  backButton: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  brandMark: { width: 29, height: 29, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  brandName: { flexShrink: 1, color: palette.ink, fontWeight: '800' },
  intro: { gap: 5, marginTop: 4, marginBottom: 2 },
  title: { color: palette.white, letterSpacing: -0.7, fontWeight: "800" },
  subtitle: { color: palette.mint, maxWidth: 360 },
  accountChoice: { gap: 6 },
  choiceLabel: { color: palette.muted, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 2 },
  form: { gap: 12, padding: 16, borderRadius: radius.lg, shadowOpacity: 0, elevation: 0 },
  methodOptions: { flexDirection: 'row', gap: 8 },
  methodOption: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  methodOptionSelected: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  methodLabel: { color: palette.inkSecondary, fontWeight: '700' },
  methodLabelSelected: { color: palette.accentDark },
  selectedDot: { width: 15, height: 15, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  otpField: { gap: 8 },
  otpInput: {
    width: "100%",
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    color: palette.ink,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 8,
    paddingHorizontal: 14,
  },
  whatsappLabel: { flexDirection: "row", alignItems: "center", gap: 7 },
  whatsappIconBadge: { width: 24, height: 24, borderRadius: radius.full, backgroundColor: "#E9F8EF", alignItems: "center", justifyContent: "center" },
  phoneField: { gap: 6 },
  fieldLabel: { color: palette.ink, fontWeight: "700" },
  required: { color: palette.danger, fontWeight: "800" },
  phoneRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  phoneInput: { flex: 1 },
  submit: { marginTop: 2 },
  resendRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    flexWrap: "wrap",
  },
  switchText: { color: palette.muted, textAlign: "center" },
  switchAction: { color: palette.accentDark, fontWeight: "800" },
  backLink: { alignSelf: "center", padding: 6 },
  legalLinks: { flexWrap: 'wrap', minHeight: 35, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  legalLink: { minHeight: 44, justifyContent: 'center' },
  legalPressed: { opacity: 0.65 },
  legalText: { color: palette.accent, textDecorationLine: 'underline', fontWeight: '700' },
  legalDot: { color: palette.mutedSoft },
});
