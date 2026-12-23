import { useState } from "react";
import Icon from "./Icons";
import { useToast } from "../context/ToastContext";

interface Props {
  value: number | null | undefined;
  label?: string;
}

export default function CopyGpButton({ value, label }: Props) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  if (value == null || !isFinite(value) || value <= 0) return null;

  const exact = Math.round(value);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = String(exact);
    const done = () => {
      setCopied(true);
      toast.info(`Copied ${exact.toLocaleString()} gp`);
      window.setTimeout(() => setCopied(false), 1200);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  };

  return (
    <button
      type="button"
      className="copy-gp-btn"
      onClick={handleCopy}
      title={label ? `Copy ${label} (${exact.toLocaleString()} gp)` : `Copy ${exact.toLocaleString()} gp`}
      aria-label={`Copy ${exact.toLocaleString()} gp`}
    >
      <Icon name={copied ? "check" : "copy"} size={11} />
    </button>
  );
}

function fallbackCopy(text: string) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
  } catch {}
  document.body.removeChild(ta);
}
