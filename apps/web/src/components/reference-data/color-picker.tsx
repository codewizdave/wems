const PRESET_COLORS = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#10b981",
  "#14b8a6",
  "#06b6d4",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#a855f7",
  "#d946ef",
  "#ec4899",
  "#f43f5e",
] as const

export function ColorPicker({
  value,
  onChange,
  colorLabel,
  customLabel,
}: {
  value: string
  onChange: (value: string) => void
  colorLabel: (index: number) => string
  customLabel: string
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((color, index) => (
          <button
            key={color}
            type="button"
            aria-label={colorLabel(index)}
            aria-pressed={value.toLowerCase() === color}
            title={colorLabel(index)}
            onClick={() => onChange(color)}
            className={`size-8 rounded-md transition-transform hover:scale-110 ${value.toLowerCase() === color ? "ring-2 ring-foreground ring-offset-2" : ""}`}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="color"
          aria-label={customLabel}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : PRESET_COLORS[0]}
          onChange={(event) => onChange(event.target.value.toLowerCase())}
          className="size-9 cursor-pointer rounded border border-input bg-background p-1"
        />
        {customLabel}
      </label>
    </div>
  )
}
