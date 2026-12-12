import { WorkplaceProvider } from "../../lib/workplace";
import { WorkplaceShell } from "../../components/WorkplaceShell";

export default function WorkplaceLayout({ children }) {
  return (
    <WorkplaceProvider>
      <WorkplaceShell>{children}</WorkplaceShell>
    </WorkplaceProvider>
  );
}
