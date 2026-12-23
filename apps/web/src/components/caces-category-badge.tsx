import { ReferenceBadge } from "@/components/reference-badge"

const categoryColors = new Map([
  ["1A", "#2563eb"],
  ["1B", "#0891b2"],
  ["2A", "#0d9488"],
  ["2B", "#16a34a"],
  ["3", "#ca8a04"],
  ["4", "#ea580c"],
  ["5", "#db2777"],
  ["6", "#9333ea"],
  ["7", "#4f46e5"],
])

export function CacesCategoryBadge({
  code,
  label,
}: {
  code?: string
  label: string
}) {
  return (
    <ReferenceBadge
      name={label}
      color={code ? categoryColors.get(code) : undefined}
      noWrap
    />
  )
}
