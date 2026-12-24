import { useEffect, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { ArrowLeft, ArrowRight, Download, Pencil } from "lucide-react"
import { Badge } from "@electron-template/ui/components/badge"
import { Button } from "@electron-template/ui/components/button"
import {
  Card,
  CardContent,
  CardHeader,
} from "@electron-template/ui/components/card"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@electron-template/ui/components/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@electron-template/ui/components/tooltip"
import { DataTable } from "@/components/data-table"
import type { DataTableFeatures } from "@/components/data-table.types"
import { CacesCategoryBadge } from "@/components/caces-category-badge"
import { ContractStatusIcon } from "@/components/contract-status-icon"
import { EmployeeStatusIcon } from "@/components/employee-status-icon"
import { EmployeeFormDialog } from "@/components/employee-form-dialog"
import { ReferenceBadge } from "@/components/reference-badge"
import { isCurrentAssignment, readReferenceId } from "@/lib/agency-assignments"
import {
  downloadEmployeeDocument,
  exportEmployeeProfile,
  getEmployeeQualifications,
  loadEmployeeProfile,
} from "@/lib/employee-profile"
import type {
  EmployeeProfile,
  EmployeeQualification,
} from "@/lib/employee-profile"

export const Route = createFileRoute("/_app/employees/$employeeId")({
  component: EmployeeDetailPage,
})

const tabs = [
  "overview",
  "contracts",
  "qualifications",
  "documents",
  "history",
] as const

function EmployeeDetailPage() {
  const { t } = useTranslation()
  const { employeeId } = Route.useParams()
  const id = readReferenceId(employeeId)

  return (
    <main className="@container mx-auto grid w-full min-w-0 max-w-7xl gap-5 p-6 lg:p-8">
      <Link
        to="/employees"
        className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("employees.title")}
      </Link>
      {id === undefined ? (
        <p role="alert">{t("ui.employee.notFound")}</p>
      ) : (
        <EmployeeProfileContent key={id} id={id} />
      )}
    </main>
  )
}

function EmployeeProfileContent({ id }: { id: number }) {
  const { t, i18n } = useTranslation()
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [loadError, setLoadError] = useState<"notFound" | "loadFailed" | null>(
    null
  )
  const [actionError, setActionError] = useState<
    "exportFailed" | "downloadFailed" | null
  >(null)
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [tab, setTab] = useState<string>("overview")

  useEffect(() => {
    const request = new AbortController()
    void loadEmployeeProfile(id, request.signal)
      .then((value) => {
        if (request.signal.aborted) return
        setProfile(value)
        setLoadError(value ? null : "notFound")
      })
      .catch(() => {
        if (!request.signal.aborted) setLoadError("loadFailed")
      })
    return () => request.abort()
  }, [id, revision])

  if (!profile) {
    return loadError ? (
      <p role="alert" className="text-destructive">
        {t(`ui.employee.${loadError}`)}
      </p>
    ) : (
      <p role="status" className="text-muted-foreground">
        {t("ui.employee.loading")}
      </p>
    )
  }

  const { employee, contracts, documents, history, references } = profile
  const { categories, medicalExpiry } = getEmployeeQualifications(profile)
  const currentContracts = contracts
    .filter(isCurrentAssignment)
    .sort((a, b) => b.startsOn.getTime() - a.startsOn.getTime())
  const current = currentContracts.at(0)
  const nextContract = contracts
    .filter((contract) => contract.status === "scheduled")
    .sort((a, b) => a.startsOn.getTime() - b.startsOn.getTime())
    .at(0)
  const contractGroups = [
    { label: "ui.employee.currentContract", items: currentContracts },
    ...(nextContract
      ? [{ label: "ui.employee.nextContract", items: [nextContract] }]
      : []),
  ]
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const dateFormatter = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  })
  const formatDate = (date: Date | null) =>
    date ? dateFormatter.format(date) : "—"
  const statusLabel = t(`employees.statuses.${employee.status}`)
  const assignment =
    current?.agencyName ??
    (current ? t("agencyWork.internal") : t("agencyWork.unassigned"))
  const findColor = (
    items: Array<{ id: number; color: string }>,
    referenceId: number | null
  ) => items.find((item) => item.id === referenceId)?.color

  const requirements = [
    {
      key: "certificate",
      expiry: (row: EmployeeQualification) => row.cacesExpiry,
    },
    {
      key: "training",
      expiry: (row: EmployeeQualification) => row.trainingExpiry,
    },
    {
      key: "authorization",
      expiry: (row: EmployeeQualification) => row.authorizationExpiry,
    },
  ] as const
  const expiryLabel = (label: string, expiry: Date | null) => {
    if (!expiry) return t("ui.employee.requirementMissing", { label })
    if (expiry < today)
      return t("ui.employee.requirementExpired", {
        label,
        date: formatDate(expiry),
      })
    return t("ui.employee.requirementValid", {
      label,
      date: formatDate(expiry),
    })
  }
  const drivingStatus = (row: EmployeeQualification) => {
    if (row.suspensionReasons.length > 0)
      return t("ui.employee.drivingSuspended")
    if (!row.assessed) return t("ui.employee.notAssessed")
    return t(row.eligible ? "ui.employee.eligible" : "ui.employee.notEligible")
  }
  const categoryRequirements = (row: EmployeeQualification) =>
    requirements.map(({ key, expiry }) =>
      expiryLabel(t(`ui.employee.requirements.${key}`), expiry(row))
    )
  const expiryCandidates = [
    ...categories
      .filter((row) => row.assessed)
      .flatMap((row) =>
        requirements.map(({ key, expiry }) => ({
          label: `${row.label} · ${t(`ui.employee.requirements.${key}`)}`,
          date: expiry(row),
        }))
      ),
    { label: t("ui.records.titles.medical"), date: medicalExpiry },
    ...currentContracts.map((contract) => ({
      label: contract.contractTypeName,
      date: contract.endsOn,
    })),
  ]
  const nextExpiry = expiryCandidates
    .flatMap((item) =>
      item.date && item.date >= today ? [{ ...item, date: item.date }] : []
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .at(0)
  const allCategorySuspensions = profile.restrictions.filter(
    (item) => item.categoryId === null
  )
  const requirementStatus = (date: Date | null) => {
    if (!date) return t("ui.employee.missing")
    return date < today
      ? t("ui.employee.expiredOn", { date: formatDate(date) })
      : formatDate(date)
  }

  const handleExport = async () => {
    setExporting(true)
    setActionError(null)
    try {
      await exportEmployeeProfile(profile, [
        `${t("employees.employeeNumber")}: ${employee.employeeNumber ?? "—"}`,
        `${t("employees.status")}: ${statusLabel}`,
        `${t("employees.position")}: ${employee.position ?? "—"}`,
        `${t("employees.department")}: ${employee.department ?? "—"}`,
        `${t("employees.workLocation")}: ${employee.workLocation ?? "—"}`,
        t("ui.employee.contracts"),
        ...contracts.map(
          (item) =>
            `${item.contractTypeName} · ${t(`contracts.statuses.${item.status}`)} · ${formatDate(item.startsOn)} – ${formatDate(item.terminatedOn ?? item.endsOn)}`
        ),
        t("ui.employee.tabs.qualifications"),
        ...allCategorySuspensions.map(
          (item) => `${t("ui.employee.drivingSuspended")} · ${item.reason}`
        ),
        expiryLabel(t("ui.records.titles.medical"), medicalExpiry),
        ...categories.flatMap((item) => [
          `${item.label} · ${drivingStatus(item)}`,
          ...categoryRequirements(item),
          ...item.suspensionReasons,
        ]),
        ...profile.caces.map((item) =>
          expiryLabel(
            `${item.category} · ${t("ui.employee.requirements.certificate")}`,
            item.validUntil
          )
        ),
        ...profile.medical.map((item) =>
          expiryLabel(item.visitType, item.validUntil)
        ),
        ...profile.training.map((item) =>
          expiryLabel(
            `${item.category} · ${t("ui.employee.requirements.training")}`,
            item.validUntil
          )
        ),
        ...profile.authorizations.map((item) =>
          expiryLabel(
            `${item.category} · ${t("ui.employee.requirements.authorization")}`,
            item.validUntil
          )
        ),
        t("ui.employee.tabs.documents"),
        ...documents.map((item) => item.originalName),
      ])
    } catch {
      setActionError("exportFailed")
    } finally {
      setExporting(false)
    }
  }

  const contractColumns: Array<
    ColumnDef<DataTableFeatures, EmployeeProfile["contracts"][number]>
  > = [
    {
      id: "status",
      accessorFn: (row) => t(`contracts.statuses.${row.status}`),
      header: t("contracts.status"),
      cell: ({ row }) => <ContractStatusIcon status={row.original.status} />,
    },
    {
      accessorKey: "contractTypeName",
      header: t("contracts.contractType"),
      cell: ({ row }) => (
        <ReferenceBadge
          name={row.original.contractTypeName}
          color={findColor(
            references.contractTypes,
            row.original.contractTypeId
          )}
          noWrap
        />
      ),
    },
    {
      accessorKey: "agencyName",
      header: t("ui.employee.assignment"),
      cell: ({ row }) => (
        <ReferenceBadge
          name={row.original.agencyName ?? t("agencyWork.internal")}
          color={findColor(references.agencies, row.original.agencyId)}
          archivedLabel={
            row.original.agencyArchivedAt ? t("ui.records.archived") : undefined
          }
          noWrap
        />
      ),
    },
    {
      accessorKey: "startsOn",
      header: t("contracts.startsOn"),
      cell: ({ row }) => formatDate(row.original.startsOn),
    },
    {
      accessorFn: (row) => row.terminatedOn ?? row.endsOn,
      id: "endsOn",
      header: t("contracts.endsOn"),
      cell: ({ row }) =>
        row.original.terminatedOn || row.original.endsOn
          ? formatDate(row.original.terminatedOn ?? row.original.endsOn)
          : t("ui.employee.openEnded"),
    },
  ]
  const qualificationColumns: Array<
    ColumnDef<DataTableFeatures, EmployeeQualification>
  > = [
    {
      accessorKey: "label",
      header: t("ui.records.columns.category"),
      cell: ({ row }) => (
        <CacesCategoryBadge
          code={row.original.code}
          label={row.original.label}
        />
      ),
    },
    {
      accessorFn: drivingStatus,
      id: "drivingStatus",
      header: t("ui.records.drivingEligibility"),
      cell: ({ row }) => (
        <div>
          <span
            className={
              row.original.eligible
                ? "font-medium text-emerald-700 dark:text-emerald-400"
                : "font-medium"
            }
          >
            {drivingStatus(row.original)}
          </span>
          {row.original.suspensionReasons.length > 0 && (
            <p className="text-muted-foreground">
              {row.original.suspensionReasons.join(" · ")}
            </p>
          )}
        </div>
      ),
    },
    ...requirements.map(({ key, expiry }) => ({
      accessorFn: expiry,
      id: key,
      header: t(`ui.employee.requirements.${key}`),
      cell: ({ row }: { row: { original: EmployeeQualification } }) => {
        const date = expiry(row.original)
        if (!date)
          return (
            <span className="text-destructive">{t("ui.employee.missing")}</span>
          )
        return (
          <span className={date < today ? "text-destructive" : undefined}>
            {date < today
              ? t("ui.employee.expiredOn", { date: formatDate(date) })
              : formatDate(date)}
          </span>
        )
      },
    })),
  ]
  const documentColumns: Array<
    ColumnDef<DataTableFeatures, EmployeeProfile["documents"][number]>
  > = [
    { accessorKey: "originalName", header: t("ui.records.documentName") },
    {
      accessorKey: "uploadedAt",
      header: t("ui.records.uploadedAt"),
      cell: ({ row }) => formatDate(row.original.uploadedAt),
    },
    {
      id: "actions",
      header: t("ui.records.columns.actions"),
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setActionError(null)
            void downloadEmployeeDocument(row.original.id).catch(() =>
              setActionError("downloadFailed")
            )
          }}
        >
          <Download aria-hidden="true" />
          {t("ui.records.download")}
        </Button>
      ),
    },
  ]

  return (
    <div className="grid min-w-0 items-start gap-x-6 gap-y-5 @5xl:grid-cols-[minmax(0,3fr)_minmax(16rem,1fr)]">
      <header className="min-w-0 @5xl:col-start-1 @5xl:row-start-1">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold tracking-tight">
            {employee.firstName} {employee.lastName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  role="img"
                  tabIndex={0}
                  aria-label={statusLabel}
                  className="inline-flex rounded-sm"
                >
                  <EmployeeStatusIcon status={employee.status} />
                </span>
              </TooltipTrigger>
              <TooltipContent>{statusLabel}</TooltipContent>
            </Tooltip>
            <ReferenceBadge
              name={assignment}
              color={findColor(references.agencies, current?.agencyId ?? null)}
              archivedLabel={
                current?.agencyArchivedAt ? t("ui.records.archived") : undefined
              }
              noWrap
            />
            {employee.employeeNumber && (
              <span className="text-muted-foreground">
                {employee.employeeNumber}
              </span>
            )}
            {employee.archivedAt && (
              <span className="font-medium text-muted-foreground">
                {t("ui.records.archived")}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="grid min-w-0 gap-2 @5xl:col-start-2 @5xl:row-start-1 @5xl:self-end">
        <div className="flex flex-wrap gap-2 @5xl:justify-end">
          <Button
            variant="outline"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            <Download aria-hidden="true" />
            {exporting ? t("common.loading") : t("ui.employee.export")}
          </Button>
          {!employee.archivedAt && (
            <Button onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              {t("common.edit")}
            </Button>
          )}
        </div>
        {(loadError || actionError) && (
          <p role="alert" className="text-sm text-destructive @5xl:text-right">
            {t(`ui.employee.${actionError ?? loadError}`)}
          </p>
        )}
      </div>

      <EmployeeFormDialog
        open={editing}
        editingEmployee={employee}
        referenceData={references}
        onOpenChange={setEditing}
        onSaved={() => {
          setLoadError(null)
          setRevision((value) => value + 1)
        }}
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        className="flex w-full min-w-0 flex-col gap-5 @5xl:col-start-1 @5xl:row-start-2"
      >
        <div className="overflow-x-auto border-b pb-1">
          <TabsList variant="line" aria-label={t("ui.employee.record")}>
            {tabs.map((name) => (
              <TabsTrigger
                key={name}
                value={name}
                className="data-[state=active]:text-foreground data-[state=active]:after:inset-x-0 data-[state=active]:after:-bottom-1 data-[state=active]:after:h-0.5 data-[state=active]:after:opacity-100"
              >
                {t(`ui.employee.tabs.${name}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent
          value="overview"
          className="grid gap-4 data-[state=inactive]:hidden"
        >
          <Card className="gap-4">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                {t("ui.employee.contracts")}
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTab("contracts")}
              >
                {t("ui.employee.manageContracts")}
                <ArrowRight aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="@container">
              <div
                className={
                  nextContract ? "grid gap-4 @lg:grid-cols-2" : "grid gap-4"
                }
              >
                {contractGroups.map(({ label, items }) => (
                  <section key={label} className="grid content-start gap-2">
                    <h3 className="text-sm font-medium">{t(label)}</h3>
                    {items.length > 0 ? (
                      <ul className="grid gap-2">
                        {items.map((contract) => (
                          <li key={contract.id} className="grid gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <ReferenceBadge
                                name={contract.contractTypeName}
                                color={findColor(
                                  references.contractTypes,
                                  contract.contractTypeId
                                )}
                                noWrap
                              />
                              <ReferenceBadge
                                name={
                                  contract.agencyName ??
                                  t("agencyWork.internal")
                                }
                                color={findColor(
                                  references.agencies,
                                  contract.agencyId
                                )}
                                archivedLabel={
                                  contract.agencyArchivedAt
                                    ? t("ui.records.archived")
                                    : undefined
                                }
                              />
                            </div>
                            <p className="text-muted-foreground">
                              {formatDate(contract.startsOn)} –{" "}
                              {contract.endsOn
                                ? formatDate(contract.endsOn)
                                : t("ui.employee.openEnded")}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">
                        {t("ui.employee.noContracts")}
                      </p>
                    )}
                  </section>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                {t("ui.records.drivingEligibility")}
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTab("qualifications")}
              >
                {t("ui.employee.tabs.qualifications")}
                <ArrowRight aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="@container grid gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-md border px-3 py-2.5">
                <h3 className="font-medium">
                  {t("ui.records.titles.medical")}
                </h3>
                <span
                  className={
                    medicalExpiry && medicalExpiry >= today
                      ? "text-muted-foreground"
                      : "text-destructive"
                  }
                >
                  {requirementStatus(medicalExpiry)}
                </span>
              </div>
              {allCategorySuspensions.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-1 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2.5"
                >
                  <p className="font-medium text-destructive">
                    {t("ui.employee.drivingSuspended")} ·{" "}
                    {t("ui.records.allCategories")}
                  </p>
                  <p>{item.reason}</p>
                </div>
              ))}
              {categories.length > 0 ? (
                <ul className="grid gap-3 @lg:grid-cols-2">
                  {categories.map((row) => {
                    const suspensions = profile.restrictions.filter(
                      (item) => item.categoryId === row.id
                    )
                    const statusBlocksDriving =
                      row.assessed && employee.status !== "active"
                    return (
                      <li key={row.id} className="min-w-0 rounded-md border">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5">
                          <CacesCategoryBadge
                            code={row.code}
                            label={row.label}
                          />
                          <Badge
                            variant={
                              row.suspensionReasons.length > 0 ||
                              (row.assessed && !row.eligible)
                                ? "destructive"
                                : "outline"
                            }
                            className={
                              row.eligible
                                ? "rounded-sm border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "rounded-sm"
                            }
                          >
                            {drivingStatus(row)}
                          </Badge>
                        </div>
                        <dl className="grid gap-2 px-3 py-3">
                          {requirements.map(({ key, expiry }) => {
                            const date = expiry(row)
                            return (
                              <div
                                key={key}
                                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                              >
                                <dt>{t(`ui.employee.requirements.${key}`)}</dt>
                                <dd
                                  className={
                                    date && date >= today
                                      ? "text-muted-foreground"
                                      : "text-destructive"
                                  }
                                >
                                  {requirementStatus(date)}
                                </dd>
                              </div>
                            )
                          })}
                        </dl>
                        {(statusBlocksDriving || suspensions.length > 0) && (
                          <ul className="grid gap-1 border-t px-3 py-2.5 text-sm text-muted-foreground">
                            {statusBlocksDriving && (
                              <li>
                                {t("employees.status")} · {statusLabel}
                              </li>
                            )}
                            {suspensions.map((item) => (
                              <li key={item.id}>{item.reason}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-muted-foreground">
                  {t("ui.employee.noQualifications")}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="contracts"
          className="grid min-w-0 gap-3 data-[state=inactive]:hidden"
        >
          <Button asChild size="sm" variant="outline" className="w-fit">
            <Link to="/contracts" search={{ employeeId: id }}>
              {t("ui.employee.manageContracts")}
            </Link>
          </Button>
          <DataTable
            columns={contractColumns}
            data={contracts}
            emptyMessage={t("ui.employee.noContractHistory")}
          />
        </TabsContent>

        <TabsContent
          value="qualifications"
          className="grid min-w-0 gap-4 data-[state=inactive]:hidden"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                {t("ui.records.titles.medical")}
              </h2>
              <p
                className={
                  medicalExpiry && medicalExpiry >= today
                    ? "text-muted-foreground"
                    : "text-destructive"
                }
              >
                {expiryLabel(
                  t("ui.employee.requirements.medical"),
                  medicalExpiry
                )}
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link to="/medical-visits" search={{ employeeId: id }}>
                {t("ui.records.titles.medical")}
              </Link>
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/caces" search={{ employeeId: id }}>
                {t("ui.records.titles.caces")}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/online-trainings" search={{ employeeId: id }}>
                {t("ui.records.titles.trainings")}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/driving-authorizations" search={{ employeeId: id }}>
                {t("ui.records.titles.authorizations")}
              </Link>
            </Button>
          </div>
          <DataTable
            columns={qualificationColumns}
            data={categories}
            emptyMessage={t("ui.employee.noQualifications")}
          />
        </TabsContent>

        <TabsContent
          value="documents"
          className="grid min-w-0 gap-3 data-[state=inactive]:hidden"
        >
          <Button asChild size="sm" variant="outline" className="w-fit">
            <Link to="/documents" search={{ employeeId: id }}>
              {t("ui.employee.manageDocuments")}
            </Link>
          </Button>
          <DataTable
            columns={documentColumns}
            data={documents}
            emptyMessage={t("ui.records.empty")}
          />
        </TabsContent>

        <TabsContent value="history">
          {history.length ? (
            <ol className="ml-2 grid gap-5 border-l pl-5">
              {[...history].reverse().map((entry) => (
                <li
                  key={entry.id}
                  className="relative grid gap-1 before:absolute before:-left-[25px] before:top-1.5 before:size-2 before:rounded-full before:bg-muted-foreground"
                >
                  <time
                    className="text-muted-foreground"
                    dateTime={entry.occurredAt.toISOString()}
                  >
                    {new Intl.DateTimeFormat(i18n.language, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(entry.occurredAt)}
                  </time>
                  <p className="font-medium">
                    {entry.eventType === "archived"
                      ? t("ui.employee.historyArchived")
                      : entry.eventType === "restored"
                        ? t("ui.employee.historyRestored")
                        : entry.previousStatus && entry.newStatus
                          ? `${t(`employees.statuses.${entry.previousStatus}`)} → ${t(`employees.statuses.${entry.newStatus}`)}`
                          : t("ui.employee.createdStatus")}
                  </p>
                  {entry.details && entry.eventType === "status_changed" && (
                    <p className="text-muted-foreground">{entry.details}</p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-muted-foreground">
              {t("ui.employee.noHistory")}
            </p>
          )}
        </TabsContent>
      </Tabs>

      <aside className="grid min-w-0 gap-4 @5xl:col-start-2 @5xl:row-start-2">
        <Card size="sm">
          <CardHeader>
            <h2 className="font-semibold">{t("ui.employee.record")}</h2>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-2 @5xl:grid-cols-1">
              {(
                [
                  [
                    "position",
                    employee.position,
                    findColor(references.positions, employee.positionId),
                  ],
                  [
                    "department",
                    employee.department,
                    findColor(references.departments, employee.departmentId),
                  ],
                  [
                    "location",
                    employee.workLocation,
                    findColor(
                      references.workLocations,
                      employee.workLocationId
                    ),
                  ],
                ] as const
              ).map(([label, name, color]) => (
                <div key={label}>
                  <dt className="mb-1.5 text-muted-foreground">
                    {t(`ui.employee.${label}`)}
                  </dt>
                  <dd>
                    <ReferenceBadge name={name} color={color} />
                  </dd>
                </div>
              ))}
              <div className="min-w-0">
                <dt className="mb-1 text-muted-foreground">
                  {t("employees.email")}
                </dt>
                <dd className="break-words">{employee.email ?? "—"}</dd>
              </div>
              <div>
                <dt className="mb-1 text-muted-foreground">
                  {t("employees.phone")}
                </dt>
                <dd>{employee.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="mb-1 text-muted-foreground">
                  {t("employees.hiredOn")}
                </dt>
                <dd>{formatDate(employee.hiredOn)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <h2 className="font-semibold">{t("ui.employee.nextExpiry")}</h2>
          </CardHeader>
          <CardContent>
            {nextExpiry ? (
              <div className="grid gap-1">
                <time
                  dateTime={nextExpiry.date.toISOString().slice(0, 10)}
                  className="font-medium"
                >
                  {formatDate(nextExpiry.date)}
                </time>
                <p className="text-muted-foreground">{nextExpiry.label}</p>
              </div>
            ) : (
              <p className="text-muted-foreground">
                {t("ui.employee.noUpcomingExpiry")}
              </p>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  )
}
