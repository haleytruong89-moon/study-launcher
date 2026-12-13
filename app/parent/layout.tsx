/**
 * Room for the navigation on every parent page: the fixed tab bar at the bottom of a phone, the
 * side menu on the left of a desktop (lg, parent UI audit 13/12/2026).
 */
export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return <div className="pb-24 lg:pb-8 lg:pl-60">{children}</div>;
}
