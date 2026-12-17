import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

import type { ResultMessages } from "./result";

function responseCopy({ ExportConsultant: { result, clarifications } }: ResultMessages["en"]) {
  return { ExportConsultant: { result, clarifications } };
}

export const resultMessages: ResultMessages = { en: responseCopy(en), si: responseCopy(si), ta: responseCopy(ta) };
