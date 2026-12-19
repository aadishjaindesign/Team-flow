import { MAX_FILE_MB, MAX_FILE_BYTES } from "@shared/config/limits";
import axios from "axios";
import { toast } from "sonner";
import type { Attachment } from "@shared/types";
import { apiUrl, loadApiConfig, sendCredentials } from "@/lib/portal";

export const api = axios.create({
  timeout: 10000,
  headers: { "X-TeamFlow": "1" },
});
api.interceptors.request.use(async (config) => {
  await loadApiConfig();
  config.baseURL = apiUrl();
  config.withCredentials = sendCredentials();
  return config;
});
export function errorText(error: unknown) {
  return (
    (axios.isAxiosError(error) && error.response?.data?.error) || "Could not reach TeamFlow. Check your connection."
  );
}

export async function uploadFiles(files: FileList | null) {
  const uploaded: Attachment[] = [];
  for (const file of Array.from(files ?? [])) {
    if (file.size > MAX_FILE_BYTES) {
      toast.error(`Limit each file to ${MAX_FILE_MB} MB.`);
      continue;
    }
    const form = new FormData();
    form.set("file", file);
    try {
      const response = await api.post<Attachment>("/files", form, { timeout: 90000 });
      uploaded.push(response.data);
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  return uploaded;
}
