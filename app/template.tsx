/** Re-mounts on every navigation, so each page slides in. The animation is in globals.css. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
