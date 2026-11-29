import { Building2, ImageOff } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MediaFrameProps {
  src?: string | null;
  alt: string;
  subtitle?: string;
  badge?: string;
  className?: string;
  imgClassName?: string;
  loading?: "lazy" | "eager";
}

export function MediaFrame({
  src,
  alt,
  subtitle,
  badge,
  className,
  imgClassName,
  loading = "lazy",
}: MediaFrameProps) {
  const [failed, setFailed] = useState(false);
  const hasValidSrc = Boolean(src && src.trim() && !failed);

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {hasValidSrc ? (
        <img
          src={src!}
          alt={alt}
          loading={loading}
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <div className="relative flex h-full w-full flex-col items-center justify-center bg-muted/60 p-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
              {src ? <ImageOff className="size-5" /> : <Building2 className="size-5" />}
            </div>
            <p className="line-clamp-1 max-w-[220px] text-xs font-medium text-foreground">
              {alt}
            </p>
            {subtitle && (
              <p className="line-clamp-1 text-[11px] text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          {badge && (
            <Badge variant="secondary" className="absolute right-3 bottom-3">
              {badge}
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
