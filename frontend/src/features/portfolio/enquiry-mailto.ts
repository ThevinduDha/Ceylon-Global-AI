export function enquiryMailto(email: string, subject: string, body: string) {
  return "mailto:" + encodeURIComponent(email).replaceAll("%40", "@") +
    "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}
