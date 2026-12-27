import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";
import { api, endSession, sessionReady } from "@/lib/apiClient";
import { t } from "@/lib/i18n";
import { LanguageSwitch } from "./language";
import { Scene } from "./scene";
import { Brand, Problem } from "./shared";
import { Button } from "./ui/button";
import { Input as TextInput } from "./ui/input";

const copy: Record<string, [string, string, string]> = {
  login: ["Welcome back", "Sign in to your StockFlow workspace.", "Sign in"],
  "forgot-password": [
    "Forgot password?",
    "Enter your work email to receive a reset code.",
    "Send reset code",
  ],
  "reset-password": [
    "Reset password",
    "Enter the code sent to your email and a new password.",
    "Reset password",
  ],
  "change-password": [
    "Change password",
    "You’ll need to sign in again after changing your password.",
    "Change password",
  ],
  "set-password": [
    "Activate your account",
    "Set a password to accept your StockFlow invitation.",
    "Activate account",
  ],
};
export const authRoutes = Object.keys(copy).filter(
  (k) => k !== "change-password",
);
function Password({
  name,
  label,
  newPassword = false,
}: {
  name: string;
  label: string;
  newPassword?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field">
      {label}
      <span className="inputIcon">
        <LockKeyhole />
        <TextInput
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          required
          minLength={newPassword ? 8 : 1}
          maxLength={newPassword ? 128 : undefined}
          placeholder={
            newPassword ? t("8 to 128 characters") : t("Enter your password")
          }
        />
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={t(visible ? "Hide {name}" : "Show {name}", {
            name: t(label),
          })}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </span>
    </label>
  );
}
export default function Auth({
  mode,
  onLogin,
}: {
  mode: string;
  onLogin?: () => Promise<void>;
}) {
  const router = useRouter(),
    params = useSearchParams();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<Error>(),
    [done, setDone] = useState(false),
    [email, setEmail] = useState("");
  const page = done
    ? mode === "forgot-password"
      ? "reset-password"
      : "login"
    : mode;
  const [name, description, submit] = copy[page];
  useEffect(() => {
    document.title = `${t(name)} | StockFlow`;
  }, [name]);
  const login = page === "login",
    change = page === "change-password",
    forgot = page === "forgot-password",
    reset = page === "reset-password",
    invite = page === "set-password";
  const token = invite ? params.get("token") : null;
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formElement = e.currentTarget;
    const data = new FormData(formElement);
    const val = (k: string) => String(data.get(k) || "");
    const address = val("email").trim();
    const password = val("password");
    setBusy(true);
    setError(undefined);
    try {
      if (!invite && !change && !z.email().safeParse(address).success)
        throw Error("Enter a valid email address.");
      if (!login && !forgot && password !== val("confirm"))
        throw Error("The passwords do not match.");
      if (change && password === val("currentPassword"))
        throw Error("Choose a different password.");
      const body = login
        ? { email: address, password }
        : forgot
          ? { email: address }
          : invite
            ? { password, token }
            : reset
              ? {
                  email: address,
                  newPassword: password,
                  code: val("code").trim(),
                }
              : {
                  currentPassword: val("currentPassword"),
                  newPassword: password,
                };
      await api(`/auth/${page}`, {
        method: change ? "PATCH" : "POST",
        body,
        public: !change,
      });
      formElement.reset();
      if (login) {
        sessionReady();
        await onLogin?.();
        router.replace("/dashboard");
      } else if (change) {
        endSession();
      } else if (forgot) {
        setEmail(address);
        setDone(true);
      } else {
        router.replace("/login?updated=1");
      }
    } catch (err) {
      setError(err instanceof Error ? err : Error("Please try again."));
    } finally {
      setBusy(false);
    }
  }
  const form = (
    <div className="authBox">
      <h1>{t(name)}</h1>
      <p>{t(description)}</p>
      {login && params.has("updated") && (
        <div className="success">
          {t("Password saved. Sign in with your new password.")}
        </div>
      )}
      {invite && !token ? (
        <div className="problem">
          {t(
            "Open the invitation link in your email to activate your account.",
          )}
        </div>
      ) : (
        <form key={page} className="authForm" onSubmit={send}>
          {!invite && !change && (
            <label className="field">
              {t("Work email")}
              <span className="inputIcon">
                <Mail />
                <TextInput
                  type="email"
                  name="email"
                  defaultValue={email}
                  autoComplete="username"
                  placeholder={t("name@company.com")}
                  maxLength={255}
                  required
                />
              </span>
            </label>
          )}
          {change && (
            <Password name="currentPassword" label={t("Current password")} />
          )}
          {reset && (
            <label className="field">
              {t("Reset code")}
              <TextInput
                required
                name="code"
                autoComplete="one-time-code"
                minLength={4}
                maxLength={12}
              />
            </label>
          )}
          {!forgot && (
            <div className="passwordField">
              <Password
                name="password"
                label={login ? t("Password") : t("New password")}
                newPassword={!login}
              />
              {login && (
                <Link className="textLink" href="/forgot-password">
                  {t("Forgot password?")}
                </Link>
              )}
            </div>
          )}
          {!login && !forgot && (
            <Password
              name="confirm"
              label={t("Confirm password")}
              newPassword
            />
          )}
          {error && <Problem error={error} />}
          <Button size="lg" type="submit" disabled={busy}>
            {busy ? t("Please wait…") : t(submit)}
            <ArrowRight />
          </Button>
        </form>
      )}
      {login ? (
        <div className="accountHint">
          <ShieldCheck />
          {t("Access is by invitation only")}
        </div>
      ) : (
        <Link className="back" href={change ? "/profile" : "/login"}>
          <ArrowLeft />
          {change ? t("Back to profile") : t("Back to sign in")}
        </Link>
      )}
      {forgot && (
        <Link className="back" href="/reset-password">
          {t("I already have a code")}
        </Link>
      )}
    </div>
  );
  if (change) return <section className="panel pad">{form}</section>;
  return (
    <main className="auth">
      <section className="cover">
        <Scene />
        <Brand />
        <div className="heroText">
          <h2>{t("Every carton accounted for")}</h2>
          <p>
            {t(
              "Receiving, inventory, purchasing and delivery for all your warehouses, in one place.",
            )}
          </p>
        </div>
      </section>
      <section className="signIn">
        {form}
        <LanguageSwitch className="mt-6" />
      </section>
    </main>
  );
}
