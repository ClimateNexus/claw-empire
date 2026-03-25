export const DEFAULT_OFFICE_QA_BASE_URL = "http://127.0.0.1:8800";

export function resolveOfficeQaBaseUrl() {
  return process.env.QA_BASE_URL ?? DEFAULT_OFFICE_QA_BASE_URL;
}
