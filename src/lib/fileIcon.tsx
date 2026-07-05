import { File, FileArchive, FileImage, FileText, type LucideIcon } from "lucide-react";

export function fileIcon(filename: string): LucideIcon {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"].includes(ext)) return FileImage;
  if (["zip", "tar", "gz", "rar", "7z"].includes(ext)) return FileArchive;
  if (["txt", "md", "pdf", "doc", "docx"].includes(ext)) return FileText;
  return File;
}
