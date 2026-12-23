import { Badge } from "@electron-template/ui/components/badge"

export function ReferenceBadge({
  name,
  color,
  archivedLabel,
}: {
  name: string | null
  color?: string
  archivedLabel?: string
}) {
  if (!name) return <span className="text-muted-foreground">—</span>

  return (
    <Badge
      variant="outline"
      className="h-auto min-h-5 rounded-sm whitespace-normal text-left"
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
