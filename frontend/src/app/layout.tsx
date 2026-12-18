import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { localizedMetadata } from "@/i18n/metadata";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { demoSwitchEnabled } from "@/features/auth/server/demo-switch";
import { DemoHistoryGuard } from "@/features/workspace/demo-history-guard";
import "./globals.css";

export const generateMetadata = () => localizedMetadata("root");

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await getMessages();
  const { Navigation, Appearance, Accessibility, Common, Enhancements, Marketplace } = messages;
  const clientMessages = { Navigation, Appearance, Accessibility, Common, Enhancements, Marketplace };
  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="antialiased">
        {demoSwitchEnabled() && <DemoHistoryGuard />}
        <NextIntlClientProvider messages={clientMessages}>
          <ThemeProvider>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
