import { APP_VERSION } from "./constants";
import { onlyDigits, whatsappLink } from "./utils";

/** Descreve aparelho/navegador de forma simples, para ajudar no suporte. */
export function deviceInfo(): string {
  if (typeof navigator === "undefined") return "";
  const ua = navigator.userAgent;
  const platform = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "outro";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : "outro";
  const installed =
    (typeof window !== "undefined" &&
      window.matchMedia?.("(display-mode: standalone)").matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return `${platform} · ${browser}${installed ? " · app instalado" : " · no navegador"}`;
}

export const DEFAULT_SUPPORT_WHATSAPP = "5544920005827";

/** Link do WhatsApp para o suporte, com mensagem já preenchida. */
export function supportLink(phone: string | null | undefined, page?: string, profileName?: string): string {
  const digits = onlyDigits(phone ?? "");
  const target = digits.length >= 10 ? digits : DEFAULT_SUPPORT_WHATSAPP;
  const message = [
    `Olá! Sou ${profileName || "um membro"} e preciso de ajuda com o aplicativo de reservas do Espaço CEREJA.`,
    "",
    "Problema:",
    "(descreva aqui o que aconteceu)",
    "",
    `Versão: ${APP_VERSION}`,
    `Aparelho: ${deviceInfo()}`,
    page ? `Tela: ${page}` : "",
    typeof window !== "undefined" ? `Endereço: ${window.location.origin}` : "",
  ]
    .filter((line) => line !== "")
    .join("\n");
  return whatsappLink(target, message);
}
