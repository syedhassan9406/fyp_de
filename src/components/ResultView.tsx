import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { resolveFileUrl } from "../api";
import { formatTimer } from "../stages";
import { JobResponse, ToolType } from "../types";

interface ResultViewProps {
  type: ToolType;
  job: JobResponse;
  prompt: string;
  onRetry: () => void;
  onReset: () => void;
}

const PY_KEYWORDS = new Set([
  "from",
  "import",
  "class",
  "def",
  "return",
  "self",
  "lambda",
  "for",
  "in",
  "if",
  "else",
  "elif",
  "with",
  "as",
  "True",
  "False",
  "None",
]);

function highlightPythonLine(line: string): ReactNode[] {
  const commentIdx = line.indexOf("#");
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : "";

  const tokens = codePart.split(
    /(".*?"|'.*?'|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g
  );
  const nodes: ReactNode[] = tokens.map((tok, i) => {
    if (!tok) return null;
    if (
      (tok.startsWith('"') && tok.endsWith('"')) ||
      (tok.startsWith("'") && tok.endsWith("'"))
    ) {
      return (
        <span key={i} className="text-green">
          {tok}
        </span>
      );
    }
    if (PY_KEYWORDS.has(tok)) {
      return (
        <span key={i} className="font-semibold text-ink">
          {tok}
        </span>
      );
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return (
        <span key={i} className="text-muted">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });

  if (commentPart) {
    nodes.push(
      <span key="comment" className="text-muted italic">
        {commentPart}
      </span>
    );
  }
  return nodes;
}

export function ResultView({
  type,
  job,
  prompt,
  onRetry,
  onReset,
}: ResultViewProps) {
  const [activeTab, setActiveTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  if (job.status === "failed") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="border-t border-line pt-7 space-y-3"
      >
        <h2 className="font-serif text-xl font-semibold text-error">
          Generation failed
        </h2>
        <p className="text-base text-error">
          {job.error ||
            "The generation could not be completed. Please try again."}
        </p>

        {(job.detail || job.code) && (
          <div>
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="text-sm font-medium text-green underline"
            >
              {showDetails ? "Hide details" : "Details"}
            </button>
            {showDetails && (
              <pre className="mt-2 max-h-48 overflow-auto rounded-[4px] border border-line bg-white p-3 font-mono text-xs text-error whitespace-pre-wrap">
                {job.detail || job.error}
              </pre>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-[4px] border border-line bg-white px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:border-green"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={onReset}
            className="text-sm font-medium text-muted underline hover:text-ink"
          >
            Edit prompt
          </button>
        </div>
      </motion.div>
    );
  }

  const fileUrl = job.file_url ? resolveFileUrl(job.file_url) : "";

  const handleCopyCode = async () => {
    if (!job.code) return;
    try {
      await navigator.clipboard.writeText(job.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (type === "image") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="border-t border-line pt-7 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl font-semibold text-ink">Result</h2>
          <span className="text-sm text-muted">
            Completed in {formatTimer(job.elapsed_seconds)}
          </span>
        </div>

        <div className="overflow-hidden rounded-[4px] bg-result-frame p-4 sm:p-5">
          <img
            src={fileUrl}
            alt={prompt}
            className="mx-auto max-h-[520px] w-full object-contain"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <a
            href={fileUrl}
            download={`eduai-image-${job.job_id}.png`}
            className="rounded-[4px] border border-green bg-white px-4 py-1.5 text-sm font-semibold text-green transition-colors hover:bg-mist"
          >
            Download PNG
          </a>
          <button
            type="button"
            onClick={onRetry}
            className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink"
          >
            Generate again
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="border-t border-line pt-7 space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="font-serif text-xl font-semibold text-ink">Result</h2>
          {job.attempts && job.attempts > 1 && (
            <span className="text-sm text-muted">
              Fixed automatically after {job.attempts} attempt(s)
            </span>
          )}
        </div>
        <span className="text-sm text-muted">
          Completed in {formatTimer(job.elapsed_seconds)}
        </span>
      </div>

      {/* Video / Manim code toggle */}
      <div className="flex gap-6 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab("preview")}
          className={`-mb-px pb-2.5 text-sm font-medium transition-colors ${
            activeTab === "preview"
              ? "border-b-[3px] border-green text-ink"
              : "border-b-[3px] border-transparent text-muted hover:text-ink"
          }`}
        >
          Video
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("code")}
          className={`-mb-px pb-2.5 text-sm font-medium transition-colors ${
            activeTab === "code"
              ? "border-b-[3px] border-green text-ink"
              : "border-b-[3px] border-transparent text-muted hover:text-ink"
          }`}
        >
          Manim code
        </button>
      </div>

      {activeTab === "preview" ? (
        <div className="overflow-hidden rounded-[4px] bg-result-frame p-4 sm:p-5">
          <video
            src={fileUrl}
            controls
            autoPlay
            loop
            playsInline
            className="mx-auto max-h-[460px] w-full"
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-[4px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line bg-mist/60 px-4 py-2">
            <span className="font-mono text-xs text-muted">scene.py</span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="text-xs font-medium text-green underline"
            >
              {copied ? "Copied" : "Copy code"}
            </button>
          </div>
          <pre className="max-h-[400px] overflow-auto p-4 font-mono text-xs leading-relaxed text-ink">
            {(job.code || "# No Manim code returned")
              .split("\n")
              .map((line, i) => (
                <div key={i} className="table-row">
                  <span className="table-cell select-none pr-4 text-right text-muted">
                    {i + 1}
                  </span>
                  <span className="table-cell">{highlightPythonLine(line)}</span>
                </div>
              ))}
          </pre>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <a
          href={fileUrl}
          download={`eduai-animation-${job.job_id}.mp4`}
          className="rounded-[4px] border border-green bg-white px-4 py-1.5 text-sm font-semibold text-green transition-colors hover:bg-mist"
        >
          Download MP4
        </a>
        <button
          type="button"
          onClick={onRetry}
          className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink"
        >
          Generate again
        </button>
      </div>
    </motion.div>
  );
}
