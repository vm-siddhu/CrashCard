import type { CardPayload } from "@crashcard/core";
import { Check, Copy, ExternalLink, Loader2, Share2, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  createDebugCard,
  saveCardDeleteToken,
  type CreateCardApiResponse
} from "@/lib/api";
import { formatRedactionBadgeText } from "@/lib/markdown";

export interface ShareCardModalProps {
  isOpen: boolean;
  cardPayload: CardPayload;
  redactionSummary: Record<string, number>;
  onClose: () => void;
}

const EXPIRY_OPTIONS: readonly (1 | 7 | 30)[] = [1, 7, 30];

export function ShareCardModal({
  isOpen,
  cardPayload,
  redactionSummary,
  onClose
}: ShareCardModalProps) {
  const [expiresInDays, setExpiresInDays] = useState<1 | 7 | 30>(7);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdCard, setCreatedCard] = useState<CreateCardApiResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isOpen) return null;

  async function handleCreateLink(): Promise<void> {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await createDebugCard(cardPayload, redactionSummary, expiresInDays);
      saveCardDeleteToken(response.id, response.deleteToken);
      setCreatedCard(response);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to create debug card.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyUrl(): Promise<void> {
    if (!createdCard) return;
    const shareUrl = `${window.location.origin}/c/${createdCard.id}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  }

  const shareUrl = createdCard ? `${window.location.origin}/c/${createdCard.id}` : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-slate-800" />
            <h2 id="share-card-title" className="text-lg font-semibold text-slate-900">
              Share Expiring Debug Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Creates a read-only link containing only the scrubbed trigger, timeline, diagnosis, and
          redaction counts. The server re-runs the secret scrubber before saving.
        </p>

        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{formatRedactionBadgeText(redactionSummary)}</span>
        </div>

        {!createdCard ? (
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700">Expires after</div>
              <div className="grid grid-cols-3 gap-2">
                {EXPIRY_OPTIONS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setExpiresInDays(days)}
                    className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                      expiresInDays === days
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-[var(--border)] bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {days} {days === 1 ? "day" : "days"}
                  </button>
                ))}
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {errorMessage}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSubmitting}
                onClick={() => void handleCreateLink()}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Shareable Link"
                )}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-1 text-xs font-medium text-slate-700">Shareable Card URL</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl ?? createdCard.url}
                  className="h-9 flex-1 rounded-md border border-[var(--border)] bg-slate-50 px-2.5 font-mono text-xs text-slate-800"
                />
                <Button type="button" size="sm" onClick={() => void handleCopyUrl()}>
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Expires on {new Date(createdCard.expiresAt).toLocaleString()}. A delete token was
                saved in this browser so you can delete the card anytime.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Link to={`/c/${createdCard.id}`} onClick={onClose}>
                <Button type="button" variant="outline" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Card
                </Button>
              </Link>
              <Button type="button" size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
