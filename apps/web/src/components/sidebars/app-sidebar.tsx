import { useTranslation } from "react-i18next"
import { Link, useMatch } from "@tanstack/react-router"
import {
  Archive,
  BellRing,
  FileText,
  Files,
  Forklift,
  GraduationCap,
  HeartPulse,
  Settings,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
} from "@electron-template/ui/components/sidebar"
import type { LucideIcon } from "lucide-react"

type NavItem = {
  to:
    | "/employees"
    | "/contracts"
    | "/caces"
    | "/medical-visits"
    | "/driving-authorizations"
    | "/online-trainings"
    | "/documents"
    | "/alerts"
    | "/archives"
    | "/reference-data/contract-types"
    | "/reference-data/positions"
    | "/reference-data/departments"
    | "/reference-data/work-locations"
    | "/reference-data/agencies"
    | "/reference-data/caces-categories"
    | "/settings"
  routeId:
    | "/_app/employees"
    | "/_app/contracts"
    | "/_app/caces"
    | "/_app/medical-visits"
    | "/_app/driving-authorizations"
    | "/_app/online-trainings"
    | "/_app/documents"
    | "/_app/alerts"
    | "/_app/archives"
    | "/_app/reference-data/contract-types"
    | "/_app/reference-data/positions"
    | "/_app/reference-data/departments"
    | "/_app/reference-data/work-locations"
    | "/_app/reference-data/agencies"
    | "/_app/reference-data/caces-categories"
    | "/_app/settings"
  icon: LucideIcon
  labelKey: string
  tooltipKey: string
  section: "people" | "records" | "reference" | "system"
}

export const navItems: Array<NavItem> = [
  {
    to: "/alerts",
    routeId: "/_app/alerts",
    icon: BellRing,
    labelKey: "nav.alerts",
    tooltipKey: "nav.alerts",
    section: "people",
  },
  {
    to: "/employees",
    routeId: "/_app/employees",
    icon: UserRound,
    labelKey: "nav.employees",
    tooltipKey: "nav.employees",
    section: "people",
  },
  {
    to: "/contracts",
    routeId: "/_app/contracts",
    icon: FileText,
    labelKey: "nav.contracts",
    tooltipKey: "nav.contracts",
    section: "people",
  },
  {
    to: "/medical-visits",
    routeId: "/_app/medical-visits",
    icon: HeartPulse,
    labelKey: "nav.medicalVisits",
    tooltipKey: "nav.medicalVisits",
    section: "records",
  },
  {
    to: "/caces",
    routeId: "/_app/caces",
    icon: Forklift,
    labelKey: "nav.caces",
    tooltipKey: "nav.caces",
    section: "records",
  },
  {
    to: "/driving-authorizations",
    routeId: "/_app/driving-authorizations",
    icon: ShieldCheck,
    labelKey: "nav.authorizations",
    tooltipKey: "nav.authorizations",
    section: "records",
  },
  {
    to: "/online-trainings",
    routeId: "/_app/online-trainings",
    icon: GraduationCap,
    labelKey: "nav.trainings",
    tooltipKey: "nav.trainings",
    section: "records",
  },
  {
    to: "/documents",
    routeId: "/_app/documents",
    icon: Files,
    labelKey: "nav.documents",
    tooltipKey: "nav.documents",
    section: "records",
  },
  {
    to: "/archives",
    routeId: "/_app/archives",
    icon: Archive,
    labelKey: "nav.archives",
    tooltipKey: "nav.archives",
    section: "system",
  },
  {
    to: "/settings",
    routeId: "/_app/settings",
    icon: Settings,
    labelKey: "nav.settings",
    tooltipKey: "nav.settings",
    section: "system",
  },
  {
    to: "/reference-data/contract-types",
    routeId: "/_app/reference-data/contract-types",
    icon: FileText,
    labelKey: "nav.reference.contractTypes",
    tooltipKey: "nav.reference.contractTypes",
    section: "reference",
  },
  {
    to: "/reference-data/positions",
    routeId: "/_app/reference-data/positions",
    icon: UserRound,
    labelKey: "nav.reference.positions",
    tooltipKey: "nav.reference.positions",
    section: "reference",
  },
  {
    to: "/reference-data/departments",
    routeId: "/_app/reference-data/departments",
    icon: Files,
    labelKey: "nav.reference.departments",
    tooltipKey: "nav.reference.departments",
    section: "reference",
  },
  {
    to: "/reference-data/work-locations",
    routeId: "/_app/reference-data/work-locations",
    icon: Files,
    labelKey: "nav.reference.locations",
    tooltipKey: "nav.reference.locations",
    section: "reference",
  },
  {
    to: "/reference-data/agencies",
    routeId: "/_app/reference-data/agencies",
    icon: Files,
    labelKey: "nav.reference.agencies",
    tooltipKey: "nav.reference.agencies",
    section: "reference",
  },
  {
    to: "/reference-data/caces-categories",
    routeId: "/_app/reference-data/caces-categories",
    icon: Forklift,
    labelKey: "ui.cacesCategories.title",
    tooltipKey: "ui.cacesCategories.title",
    section: "reference",
  },
]

function NavItem({ to, routeId, icon: Icon, labelKey, tooltipKey }: NavItem) {
  const { t } = useTranslation()
  const match = useMatch({ from: routeId, shouldThrow: false })
  const isActive = Boolean(match)

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={t(tooltipKey)}>
        <Link to={to} aria-current={isActive ? "page" : undefined}>
          <Icon />
          <span>{t(labelKey)}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const { t } = useTranslation()

  return (
    <Sidebar collapsible="icon" className="top-8! h-[calc(100vh-2rem)]!">
      <SidebarHeader className="h-12 border-b border-border">
        <div className="flex h-full items-center px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="text-sm font-semibold group-data-[collapsible=icon]:hidden">
            WEMS
          </span>
          <div className="hidden size-8 items-center justify-center rounded-sm border border-sidebar-border bg-sidebar-primary text-sidebar-primary-foreground group-data-[collapsible=icon]:flex">
            <Zap className="size-4" />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="group-data-[collapsible=icon]:overflow-auto">
        <SidebarGroup>
          <SidebarGroupLabel>{t("nav.sections.management")}</SidebarGroupLabel>
          <SidebarMenu>
            {navItems
              .filter((item) => item.section === "people")
              .map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{t("nav.sections.records")}</SidebarGroupLabel>
          <SidebarMenu>
            {navItems
              .filter((item) => item.section === "records")
              .map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>
            {t("nav.sections.referenceData")}
          </SidebarGroupLabel>
          <SidebarMenu>
            {navItems
              .filter((item) => item.section === "reference")
              .map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup className="mt-auto">
          <SidebarMenu>
            {navItems
              .filter((item) => item.section === "system")
              .map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="h-12 border-t border-border">
        <div className="flex h-full items-center justify-end px-2 group-data-[collapsible=icon]:justify-center">
          <SidebarTrigger />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
