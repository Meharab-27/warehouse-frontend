import { Languages } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  type Language,
  rememberLanguage,
  savedLanguage,
  setWords,
} from "@/lib/i18n";
import { Button } from "./ui/button";

const LanguageContext = createContext<{
  code: Language;
  change: (code: Language) => void;
}>({ code: "en", change: () => {} });
async function loadLanguage(code: Language) {
  setWords(code === "bn" ? (await import("@/lib/bn")).bn : undefined);
  document.documentElement.lang = code;
}
export const useLanguage = () => useContext(LanguageContext);

/** Loads the chosen language, then draws the app again whenever it changes. */
export function LanguageProvider({
  children,
  waiting,
}: {
  children: (code: Language) => ReactNode;
  waiting: ReactNode;
}) {
  const [code, setCode] = useState<Language>();
  const change = useCallback((next: Language) => {
    loadLanguage(next)
      .then(() => {
        rememberLanguage(next);
        setCode(next);
      })
      // The dictionary couldn't load, so stay with what is on screen.
      .catch(() => setCode((now) => now ?? "en"));
  }, []);
  useEffect(() => change(savedLanguage()), [change]);
  if (!code) return waiting;
  return (
    <LanguageContext value={{ code, change }}>{children(code)}</LanguageContext>
  );
}
/** Named in the language it switches to, for people who can't read this one. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { code, change } = useLanguage();
  const next = code === "bn" ? "en" : "bn";
  return (
    <Button
      variant="ghost"
      type="button"
      lang={next}
      className={className}
      onClick={() => change(next)}
    >
      <Languages />
      {next === "bn" ? "বাংলা" : "English"}
    </Button>
  );
}
