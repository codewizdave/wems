import { Badge } from "@electron-template/ui/components/badge"

export function ReferenceBadge({
  name,
  color,
  archivedLabel,
  noWrap = false,
}: {
  name: string | null
  color?: string
  archivedLabel?: string
  noWrap?: boolean
}) {
  if (!name) return <span className="text-muted-foreground">—</span>

  return (
    <Badge
      variant="outline"
      className={
        noWrap
          ? "h-auto min-h-5 rounded-sm whitespace-nowrap text-left"
          : "h-auto min-h-5 rounded-sm whitespace-normal text-left"
      }
      style={
        color
          ? {
              backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
              borderColor: `color-mix(in srgb, ${color} 40%, transparent)`,
            }
          : undefined
      }
    >
      {color && (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      <span>
        {name}
        {archivedLabel && (
          <span className="text-muted-foreground"> · {archivedLabel}</span>
        )}
      </span>
    </Badge>
  )
}
