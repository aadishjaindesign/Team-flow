"use client";

import { useState } from "react";
import { uploadFiles } from "@/api/client";

export function useUploads() {
  const [pending, setPending] = useState(0);
  const upload = async (files: FileList | null) => {
    setPending((n) => n + 1);
    try {
      return await uploadFiles(files);
    } finally {
      setPending((n) => n - 1);
    }
  };
  return { upload, uploading: pending > 0 };
}
