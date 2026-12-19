import { useRef, useState, type ChangeEvent } from "react";
import { FileText, ImageIcon, LoaderCircle, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatAud } from "@/lib/format";
import type { ExtractedMenu } from "@/lib/menu-ai";
import { extractMenuWithGemini, importExtractedMenu } from "@/lib/menu-ai.functions";

const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
type AllowedMime = (typeof ACCEPTED_TYPES)[number];
const MAX_BYTES = 5 * 1024 * 1024;

type UploadedFile = {
  name: string;
  mimeType: AllowedMime;
  size: number;
  dataUrl: string;
};

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function AiMenuImportDialog({
  open,
  onOpenChange,
  restaurantId,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  onImported: () => Promise<void> | void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<ExtractedMenu | null>(null);

  function reset() {
    setText("");
    setFile(null);
    setPreview(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    if (!(ACCEPTED_TYPES as readonly string[]).includes(picked.type)) {
      toast.error("Please upload a PDF, PNG, JPG, or WEBP file.");
      return;
    }
    if (picked.size > MAX_BYTES) {
      toast.error("File must be under 5 MB.");
      return;
    }
    try {
      const dataUrl = await readAsDataUrl(picked);
      setFile({
        name: picked.name,
        mimeType: picked.type as AllowedMime,
        size: picked.size,
        dataUrl,
      });
    } catch {
      toast.error("Could not read the selected file.");
    }
  }

  async function runExtract() {
    if (!text.trim() && !file) {
      toast.error("Upload a PDF/image or paste your menu text first.");
      return;
    }
    setExtracting(true);
    try {
      const result = await extractMenuWithGemini({
        data: {
          restaurantId,
          text: text.trim() || undefined,
          file: file
            ? { name: file.name, mimeType: file.mimeType, dataUrl: file.dataUrl }
            : undefined,
        },
      });
      setPreview(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not extract menu");
    } finally {
      setExtracting(false);
    }
  }

  async function confirmImport() {
    if (!preview) return;
    setImporting(true);
    try {
      const res = await importExtractedMenu({ data: { restaurantId, menu: preview } });
      await onImported();
      toast.success(`Added ${res.importedItems} menu items`);
      reset();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import menu");
    } finally {
      setImporting(false);
    }
  }

  const totalItems = preview?.sections.reduce((sum, s) => sum + s.items.length, 0) ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-primary" />
            Import your menu
          </DialogTitle>
          <DialogDescription>
            Upload a menu PDF or photo, or paste your menu text. We&apos;ll organise sections,
            dishes, prices and options automatically.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="space-y-5">
            <div>
              <Label className="mb-2 block">Upload menu PDF or image (optional)</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              {file ? (
                <div className="flex items-center justify-between rounded-2xl border bg-muted/40 p-3 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {file.mimeType === "application/pdf" ? (
                      <FileText className="size-5 shrink-0 text-primary" />
                    ) : (
                      <ImageIcon className="size-5 shrink-0 text-primary" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(file.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setFile(null)}
                    aria-label="Remove file"
                  >
                    <X />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 px-4 py-6 text-center transition-colors hover:bg-muted/40"
                >
                  <Upload className="size-6 text-primary" />
                  <span className="mt-2 text-sm font-medium">
                    Click to upload PDF or menu photo
                  </span>
                  <span className="mt-1 text-xs text-muted-foreground">
                    PDF, PNG, JPG, or WEBP up to 5 MB
                  </span>
                </button>
              )}
            </div>

            <div>
              <Label htmlFor="ai-menu-text" className="mb-2 block">
                Or paste plain menu text
              </Label>
              <Textarea
                id="ai-menu-text"
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  "Paste your menu here, e.g.\n\nPIZZA\nMargherita - $22 (Tomato, mozzarella, basil)\nPepperoni - Regular $22 / Large $28\n\nDRINKS\nSparkling Water - $5"
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={extracting || (!text.trim() && !file)}
                onClick={runExtract}
              >
                {extracting ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                {extracting ? "Reading menu…" : "Preview menu"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">
              Found <span className="font-semibold">{totalItems} items</span> across{" "}
              <span className="font-semibold">{preview.sections.length} sections</span>. Review
              below before importing.
            </div>

            <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
              {preview.sections.map((section, sIdx) => (
                <div key={`${section.name}-${sIdx}`} className="rounded-2xl border p-4">
                  <h4 className="font-semibold">{section.name}</h4>
                  <ul className="mt-2 divide-y text-sm">
                    {section.items.map((item, iIdx) => (
                      <li key={`${item.name}-${iIdx}`} className="py-2 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium">{item.name}</span>
                          <span className="shrink-0 font-semibold text-primary">
                            {formatAud(Math.round(item.price_aud * 100))}
                          </span>
                        </div>
                        {item.description && (
                          <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                        )}
                        {item.option_groups.length > 0 && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Options:{" "}
                            {item.option_groups
                              .map((g) => `${g.name} (${g.options.map((o) => o.name).join(", ")})`)
                              .join(" · ")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="flex justify-between gap-2">
              <Button type="button" variant="outline" onClick={() => setPreview(null)}>
                Back & edit input
              </Button>
              <Button type="button" disabled={importing} onClick={confirmImport}>
                {importing && <LoaderCircle className="animate-spin" />}
                Import {totalItems} items to menu
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
