import { Box, Briefcase, Calendar, Category2, Home2, Icon, MessageQuestion, Setting2, Tag } from "iconsax-reactjs";
import { Globe, LucideIcon } from "lucide-react";

type SidebarLinkProps = {
  label: string;
  icon: Icon | LucideIcon;
  route: string;
  /** Extra paths for this link. A trailing "/*" matches everything below, e.g. "/admin/products/*". */
  matchingRoutes: string[]
};

export const matchesLink = (link: SidebarLinkProps, pathname: string) =>
  link.route === pathname ||
  link.matchingRoutes.some((route) =>
    route.endsWith("/*") ? pathname.startsWith(route.slice(0, -1)) : route === pathname,
  );

export const getLinkInfo = (pathname: string) => sidebarlinks.find((s) => matchesLink(s, pathname));

export const sidebarlinks: SidebarLinkProps[] = [
  { label: "Home", icon: Home2, route: "/admin", matchingRoutes: ['/admin'] },
  { label: "Orders", icon: Box, route: "/admin/orders", matchingRoutes: ['/admin/orders'] },
  { label: "Products", icon: Tag, route: "/admin/products", matchingRoutes: ['/admin/products/*'] },
  { label: "Collections", icon: Category2, route: "/admin/collections", matchingRoutes: ['/admin/collections/*'] },
  { label: "Services", icon: Briefcase, route: "/admin/services", matchingRoutes: ['/admin/services/*'] },
  { label: "Bookings", icon: Calendar, route: "/admin/bookings", matchingRoutes: ['/admin/bookings'] },
  { label: "Support", icon: MessageQuestion, route: "/admin/support", matchingRoutes: ['/admin/support/*'] },
  { label: "Settings", icon: Setting2, route: "/admin/settings", matchingRoutes: ['/admin/settings'] },
  { label: "Visit Site", icon: Globe, route: "/", matchingRoutes: ['/'] },
];
