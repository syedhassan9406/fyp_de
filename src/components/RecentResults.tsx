import { resolveFileUrl } from "../api";
import { formatTimer } from "../stages";
import { RecentResult } from "../types";

interface RecentResultsProps {
  items: RecentResult[];
  onSelect: (item: RecentResult) => void;
}

export function RecentResults({ items, onSelect }: RecentResultsProps) {
  if (items.length === 0) return null;

  return (
    <section className="mx-auto mt-10 max-w-5xl px-4 sm:px-6">
      <div className="max-w-[760px] border-t border-line pt-6">
        <h2 className="font-serif text-lg font-semibold text-ink">
          Recent results
        </h2>

        <ul className="mt-3 divide-y divide-line">
          {items.map((item) => {
            const fullUrl = resolveFileUrl(item.fileUrl);
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-sm font-medium text-green underline hover:text-ink">
                    {item.prompt}
                  </span>
                  <span className="block text-xs text-muted">
                    {item.type === "image" ? "Image" : "Animation"} (
                    {formatTimer(item.elapsedSeconds)})
                  </span>
                </button>

                <a
                  href={fullUrl}
                  download={`eduai-${item.type}-${item.id}.${
                    item.type === "image" ? "png" : "mp4"
                  }`}
                  className="text-sm font-medium text-green underline hover:text-ink"
                >
                  Download
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
