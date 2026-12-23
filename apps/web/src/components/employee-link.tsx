import { Link } from "@tanstack/react-router"

export function EmployeeLink({
  employeeId,
  name,
}: {
  employeeId: number | null
  name: string
}) {
  if (employeeId === null) return <>{name}</>

  return (
    <Link
      to="/employees/$employeeId"
      params={{ employeeId: String(employeeId) }}
      className="font-medium underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:text-primary hover:decoration-primary focus-visible:text-primary focus-visible:decoration-primary"
    >
      {name}
    </Link>
  )
}
